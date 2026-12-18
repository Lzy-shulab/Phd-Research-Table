import { randomUUID } from 'node:crypto'
import { asc, desc, eq, sql } from 'drizzle-orm'
import { submissions, submissionStages, tasks } from '../schema'
import { TaskRepository } from './tasks'
import type { WorkbenchDatabase } from '../db'
import type {
  Submission,
  SubmissionInput,
  SubmissionProgressPatch,
  RevisionItem,
  SubmissionStage
} from '../../../shared/types'
import type { SubmissionProgress } from '../../../shared/cloud-sync'
import type { JournalPaper } from '../../../shared/journal-reader'
import { DomainError } from '../../../domain/errors'
import { submissionSchema } from '../../../domain/submissions'
import {
  mergeSubmissionHistory,
  type IdentifiedStage,
  type HistoryStage
} from '../../../domain/submission-history'

export class SubmissionRepository {
  constructor(private readonly db: WorkbenchDatabase) {}
  private stages(id?: string): SubmissionStage[] {
    const query = this.db.select().from(submissionStages)
    return (id ? query.where(eq(submissionStages.submissionId, id)) : query)
      .orderBy(asc(submissionStages.position), asc(submissionStages.occurredOn))
      .all()
  }
  private hydrate(row: typeof submissions.$inferSelect, stages: SubmissionStage[]): Submission {
    const own = stages.filter((stage) => stage.submissionId === row.id)
    return {
      id: row.id,
      title: row.title,
      journal: row.journal,
      manuscriptId: row.manuscriptId,
      stages: own,
      submittedDate: own[0]?.occurredOn ?? null,
      currentStage: own.at(-1)?.name ?? '',
      revisionDueDate: row.revisionDueDate,
      reminderEnabled: row.reminderEnabled,
      reminderDays: row.reminderDays,
      notes: row.notes,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      revisionCompleted: row.revisionCompleted,
      ended: row.ended,
      projectId: row.projectId,
      manuscriptPaperId: row.manuscriptPaperId,
      manuscriptGroupId: row.manuscriptGroupId || row.id,
      sourceSubmissionId: row.sourceSubmissionId,
      reviewItems: row.reviewItems
    }
  }
  list() {
    const stages = this.stages()
    return this.db
      .select()
      .from(submissions)
      .orderBy(desc(submissions.updatedAt))
      .all()
      .map((row) => this.hydrate(row, stages))
  }
  get(id: string) {
    const row = this.db.select().from(submissions).where(eq(submissions.id, id)).get()
    if (!row) throw new DomainError('NOT_FOUND', '此投稿记录已不存在。')
    return this.hydrate(row, this.stages(id))
  }
  create(input: SubmissionInput): Submission {
    return this.insert(input, randomUUID(), new Date().toISOString())
  }
  private insert(input: SubmissionInput, id: string, now: string): Submission {
    const parsed = submissionSchema.parse(input)
    const { stages, ...details } = parsed
    const submission = {
      ...details,
      id,
      submittedDate: stages[0]?.occurredOn ?? null,
      revisionCompleted: details.revisionCompleted ?? false,
      ended: details.ended ?? false,
      projectId: details.projectId ?? null,
      manuscriptPaperId: details.manuscriptPaperId ?? null,
      manuscriptGroupId: details.manuscriptGroupId ?? id,
      sourceSubmissionId: details.sourceSubmissionId ?? null,
      reviewItems: details.reviewItems ?? [],
      status: stages.length ? ('submitted' as const) : ('draft' as const),
      createdAt: now,
      updatedAt: now
    }
    this.db.transaction((tx) => {
      tx.insert(submissions).values(submission).run()
      if (stages.length)
        tx.insert(submissionStages)
          .values(
            stages.map((stage, position) => ({
              ...stage,
              id: stage.id ?? randomUUID(),
              submissionId: id,
              position,
              createdAt: now,
              updatedAt: now
            }))
          )
          .run()
    })
    return this.get(id)
  }
  update(id: string, input: SubmissionInput) {
    return this.save(id, input, false)
  }
  // A task and its link belong to the same save as the editor changes.
  saveEditor(id: string | null, input: SubmissionInput, taskReviews: string[] = []) {
    const commit = () => (id ? this.update(id, input) : this.create(input))
    if (!taskReviews.length) return commit()
    const taskRepo = new TaskRepository(this.db)
    return this.db.transaction((tx) => {
      const item = commit()
      for (const review of item.reviewItems) {
        if (!taskReviews.includes(review.id)) continue
        if (review.taskId && tx.select().from(tasks).where(eq(tasks.id, review.taskId)).get())
          continue
        const task = taskRepo.create({
          title: review.content.slice(0, 500),
          description: [
            '来源：' + item.title + (review.reviewer ? ' · ' + review.reviewer : ''),
            review.content.length > 500 ? review.content : ''
          ]
            .filter(Boolean)
            .join('\n'),
          projectId: item.projectId,
          linkedSubmissionId: item.id,
          sourceId: item.id,
          sourceType: 'submission'
        })
        if (review.completed) taskRepo.complete(task.id, true)
        review.taskId = task.id
      }
      tx.update(submissions)
        .set({ reviewItems: item.reviewItems })
        .where(eq(submissions.id, item.id))
        .run()
      return item
    })
  }
  private save(id: string, input: SubmissionInput, fromSync: boolean) {
    const row = this.db.select().from(submissions).where(eq(submissions.id, id)).get()
    if (!row) throw new DomainError('NOT_FOUND', '此投稿记录已不存在。')
    const currentStages = this.stages(id),
      parsed = submissionSchema.parse(input)
    const known = new Map(currentStages.map((stage) => [stage.id, stage]))
    const foreignId = parsed.stages.find((stage) => stage.id && !known.has(stage.id))?.id
    if (foreignId && !fromSync) throw new DomainError('VALIDATION', '投稿状态记录不属于当前投稿。')
    const now = new Date(Math.max(Date.now(), Date.parse(row.updatedAt) + 1)).toISOString()
    const { stages, ...details } = parsed
    const sameStages =
      stages.length === currentStages.length &&
      stages.every((stage, index) => {
        const current = currentStages[index]!
        return (
          stage.id === current.id &&
          stage.name === current.name &&
          stage.occurredOn === current.occurredOn
        )
      })
    const retained = new Set(stages.flatMap((stage) => (stage.id ? [stage.id] : [])))
    this.db.transaction((tx) => {
      tx.update(submissions)
        .set({ ...details, submittedDate: stages[0]?.occurredOn ?? null, updatedAt: now })
        .where(eq(submissions.id, id))
        .run()
      if (details.reviewItems) {
        for (const review of details.reviewItems) {
          const previous = row.reviewItems.find((item) => item.id === review.id)
          if (
            review.taskId &&
            (review.taskId !== previous?.taskId || review.completed !== previous.completed)
          )
            this.syncReviewTask(id, review)
        }
      }
      if (sameStages) return
      // Move existing positions out of the target range before applying a reorder.
      tx.update(submissionStages)
        .set({
          position: sql`${submissionStages.position} + ${Math.max(currentStages.length, stages.length) + 1}`
        })
        .where(eq(submissionStages.submissionId, id))
        .run()
      for (const stage of currentStages)
        if (!retained.has(stage.id))
          tx.delete(submissionStages).where(eq(submissionStages.id, stage.id)).run()
      for (const [position, stage] of stages.entries()) {
        const previous = stage.id ? known.get(stage.id) : undefined
        if (stage.id && previous)
          tx.update(submissionStages)
            .set(
              previous.name === stage.name && previous.occurredOn === stage.occurredOn
                ? { position }
                : { name: stage.name, occurredOn: stage.occurredOn, position, updatedAt: now }
            )
            .where(eq(submissionStages.id, stage.id))
            .run()
        else
          tx.insert(submissionStages)
            .values({
              id: stage.id ?? randomUUID(),
              submissionId: id,
              name: stage.name,
              occurredOn: stage.occurredOn,
              position,
              createdAt: now,
              updatedAt: now
            })
            .run()
      }
    })
    return this.get(id)
  }
  applySyncedProgress(progress: SubmissionProgress) {
    const {
      id,
      createdAt,
      title,
      journal,
      manuscriptId,
      stages,
      revisionDueDate,
      revisionCompleted,
      ended
    } = progress
    const row = this.db.select().from(submissions).where(eq(submissions.id, id)).get()
    const input: SubmissionInput = {
      title,
      journal,
      manuscriptId,
      stages,
      revisionDueDate,
      revisionCompleted,
      ended,
      reminderEnabled: row?.reminderEnabled ?? true,
      reminderDays: row?.reminderDays ?? 3,
      notes: row?.notes ?? ''
    }
    // Preserve the mobile UUID of a new stage. An ID belonging to another
    // manuscript can only fail the insert, never update that other manuscript.
    return row ? this.save(id, input, true) : this.insert(input, id, createdAt)
  }
  updateProgress(id: string, patch: SubmissionProgressPatch) {
    const {
      title,
      journal,
      manuscriptId,
      stages,
      revisionDueDate,
      reminderEnabled,
      reminderDays,
      notes
    } = this.get(id)
    return this.update(id, {
      title,
      journal,
      manuscriptId,
      stages: stages.map(({ id, name, occurredOn }) => ({ id, name, occurredOn })),
      revisionDueDate,
      reminderEnabled,
      reminderDays,
      notes,
      ...patch
    })
  }
  mergeWebsiteHistory(id: string, events: HistoryStage[], prior: IdentifiedStage[] = []) {
    const current = this.get(id)
    const { title, journal, manuscriptId, revisionDueDate, reminderEnabled, reminderDays, notes } =
      current
    const { stages, links, added } = mergeSubmissionHistory(
      current.stages,
      events,
      prior,
      randomUUID
    )
    const submission = added
      ? this.save(
          id,
          {
            title,
            journal,
            manuscriptId,
            stages,
            revisionDueDate,
            reminderEnabled,
            reminderDays,
            notes
          },
          true
        )
      : current
    return { submission, links, added }
  }
  appendWebsiteStage(id: string, stage: HistoryStage) {
    return this.mergeWebsiteHistory(id, [stage]).submission
  }
  importReading(
    id: string,
    existing: boolean,
    paper: JournalPaper,
    original: JournalPaper,
    prior: IdentifiedStage[]
  ) {
    const current = existing ? this.get(id) : null
    const merged = mergeSubmissionHistory(
      current?.stages ?? [],
      paper.stages,
      prior,
      randomUUID,
      original.stages
    )
    const fields: SubmissionInput = {
      title: paper.title,
      journal: paper.journal,
      manuscriptId: paper.manuscriptId,
      stages: merged.stages,
      revisionDueDate: paper.revisionDueDate,
      revisionCompleted:
        current && current.revisionDueDate === paper.revisionDueDate
          ? current.revisionCompleted
          : false,
      notes: current?.notes ?? '',
      reminderEnabled: current?.reminderEnabled ?? true,
      reminderDays: current?.reminderDays ?? 3
    }
    const submission = current
      ? this.save(id, fields, true)
      : this.insert(fields, id, new Date().toISOString())
    return { submission, links: merged.links, added: merged.added }
  }
  setRevisionCompleted(id: string, completed: boolean) {
    this.get(id)
    this.db
      .update(submissions)
      .set({ revisionCompleted: completed, updatedAt: new Date().toISOString() })
      .where(eq(submissions.id, id))
      .run()
    return this.get(id)
  }
  private syncReviewTask(id: string, review: RevisionItem) {
    if (!review.taskId) return
    const task = this.db.select().from(tasks).where(eq(tasks.id, review.taskId)).get()
    if (task?.linkedSubmissionId === id && (task.status === 'completed') !== review.completed)
      new TaskRepository(this.db).complete(task.id, review.completed)
  }
  setReviewCompleted(id: string, reviewId: string, completed: boolean) {
    const { reviewItems } = this.get(id)
    const item = reviewItems.find((review) => review.id === reviewId)
    if (!item) throw new DomainError('NOT_FOUND', '这条返修事项已不存在。')
    item.completed = completed
    this.db.transaction((tx) => {
      tx.update(submissions)
        .set({ reviewItems, updatedAt: new Date().toISOString() })
        .where(eq(submissions.id, id))
        .run()
      this.syncReviewTask(id, item)
    })
    return this.get(id)
  }
  syncLinkedTask(taskId: string, completed: boolean) {
    const now = new Date().toISOString()
    for (const item of this.list()) {
      if (
        !item.reviewItems.some(
          (review) => review.taskId === taskId && review.completed !== completed
        )
      )
        continue
      const reviewItems = item.reviewItems.map((review) =>
        review.taskId === taskId ? { ...review, completed } : review
      )
      this.db
        .update(submissions)
        .set({ reviewItems, updatedAt: now })
        .where(eq(submissions.id, item.id))
        .run()
    }
  }
  delete(id: string) {
    this.get(id)
    this.db.delete(submissions).where(eq(submissions.id, id)).run()
  }
}
