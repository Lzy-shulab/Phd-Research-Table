import { eq } from 'drizzle-orm'
import type { DatabaseConnection } from '../database/db'
import { projects, tasks, appSettings, papers, submissions } from '../database/schema'
import { TaskRepository } from '../database/repositories/tasks'
import { ProjectRepository } from '../database/repositories/projects'
import { ReportsRepository } from '../database/repositories/reports'
import { SubmissionRepository } from '../database/repositories/submissions'
import { EnglishRepository } from '../database/repositories/english'
import {
  recordKey,
  type CloudRecord,
  type SyncKind,
  type SyncPayload,
  type SyncPayloads
} from '../../shared/cloud-sync'
import { equal, mergeRecord, type SyncStore } from '../../sync/engine'
import { stipendListSchema } from '../../domain/reports'
import { parsePayload, validateCheckinCollection, validateAbsences } from '../../sync/validation'

export class DesktopSyncStore implements SyncStore {
  constructor(
    private connection: DatabaseConnection,
    private userId: string,
    private snapshots: () => Partial<Pick<SyncPayloads, 'gpu' | 'codex'>>,
    private onSubmissionApplied?: () => void
  ) {
    connection.sqlite.exec(
      'CREATE TABLE IF NOT EXISTS cloud_sync_state (user_id TEXT NOT NULL, record_key TEXT NOT NULL, record_json TEXT NOT NULL, PRIMARY KEY (user_id, record_key))'
    )
  }
  canWrite() {
    return true
  }
  authoritative(kind: SyncKind) {
    return kind === 'gpu' || kind === 'codex'
  }
  researchRecords(
    stipends = new ReportsRepository(this.connection.db).snapshot().stipends
  ): Record<string, SyncPayload> {
    const result: Record<string, SyncPayload> = {}
    const db = this.connection.db
    for (const item of stipends) result[recordKey('stipend', item.id)] = item
    for (const item of new SubmissionRepository(db).list()) {
      const {
        id,
        title,
        journal,
        manuscriptId,
        revisionDueDate,
        revisionCompleted,
        ended,
        createdAt
      } = item
      result[recordKey('submission', id)] = {
        id,
        title,
        journal,
        manuscriptId,
        revisionDueDate,
        revisionCompleted,
        ended,
        createdAt,
        stages: item.stages.map(({ id, name, occurredOn }) => ({ id, name, occurredOn }))
      }
    }
    return result
  }
  records(): Record<string, SyncPayload> {
    const db = this.connection.db,
      reports = new ReportsRepository(db).snapshot()
    const result = this.researchRecords(reports.stipends)
    const study = new EnglishRepository(db).read()
    if (study) result[recordKey('english', study.id)] = study
    const put = (kind: SyncKind, rows: { id: string }[]) => {
      for (const row of rows) result[recordKey(kind, row.id)] = row as SyncPayload
    }
    put('project', new ProjectRepository(db).list())
    put('task', new TaskRepository(db).list())
    put('checkin', reports.checkins)
    put('absence', reports.absences)
    for (const [kind, value] of Object.entries(this.snapshots()))
      if (value) result[recordKey(kind as SyncKind, 'latest')] = value
    return result
  }
  baseline() {
    const rows = this.connection.sqlite
      .prepare('SELECT record_key, record_json FROM cloud_sync_state WHERE user_id = ?')
      .all(this.userId) as { record_key: string; record_json: string }[]
    return Object.fromEntries(
      rows.map((row) => [row.record_key, JSON.parse(row.record_json) as CloudRecord])
    )
  }
  private writeBaseline(record: CloudRecord) {
    this.connection.sqlite
      .prepare(
        'INSERT INTO cloud_sync_state(user_id,record_key,record_json) VALUES(?,?,?) ON CONFLICT(user_id,record_key) DO UPDATE SET record_json=excluded.record_json'
      )
      .run(this.userId, recordKey(record.kind, record.record_id), JSON.stringify(record))
  }
  async remember(record: CloudRecord) {
    this.writeBaseline(record)
  }
  async apply(record: CloudRecord, expectedLocal?: SyncPayload | null) {
    let payload = record.payload
    if (expectedLocal !== undefined) {
      const current = this.records()[recordKey(record.kind, record.record_id)] ?? null
      if (!equal(current, expectedLocal)) {
        const merged = mergeRecord(expectedLocal, current, payload)
        if (merged.conflict) throw new Error('同步期间这条记录又有修改，请选择保留的内容。')
        payload = merged.value
      }
    }
    const parsed = payload === null ? null : parsePayload(record.kind, record.record_id, payload)
    const db = this.connection.db
    db.transaction(() => {
      const id = record.record_id
      if (record.kind === 'project') {
        if (parsed) {
          const value = parsed as SyncPayloads['project']
          db.insert(projects)
            .values(value)
            .onConflictDoUpdate({ target: projects.id, set: value })
            .run()
        } else if (db.select().from(projects).where(eq(projects.id, id)).get())
          new ProjectRepository(db).delete(id, undefined, 'retain')
      } else if (record.kind === 'task') {
        if (parsed) {
          const value = { ...parsed } as SyncPayloads['task']
          if (
            value.projectId &&
            !db.select().from(projects).where(eq(projects.id, value.projectId)).get()
          )
            throw new Error('任务所属项目尚未同步，请稍后重试。')
          if (
            value.linkedPaperId &&
            !db.select().from(papers).where(eq(papers.id, value.linkedPaperId)).get()
          )
            value.linkedPaperId = null
          if (
            value.linkedSubmissionId &&
            !db.select().from(submissions).where(eq(submissions.id, value.linkedSubmissionId)).get()
          )
            value.linkedSubmissionId = null
          db.insert(tasks).values(value).onConflictDoUpdate({ target: tasks.id, set: value }).run()
          if (value.linkedSubmissionId)
            new SubmissionRepository(db).syncLinkedTask(value.id, value.status === 'completed')
        } else db.delete(tasks).where(eq(tasks.id, id)).run()
      } else if (record.kind === 'english') {
        if (!parsed) throw new Error('请保留本机的英语学习记录。')
        new EnglishRepository(db).save(parsed as SyncPayloads['english'])
      } else if (record.kind === 'submission') {
        const repository = new SubmissionRepository(db)
        if (parsed) repository.applySyncedProgress(parsed as SyncPayloads['submission'])
        else if (db.select().from(submissions).where(eq(submissions.id, id)).get())
          repository.delete(id)
      } else if (
        record.kind === 'checkin' ||
        record.kind === 'absence' ||
        record.kind === 'stipend'
      ) {
        const reports = new ReportsRepository(db).snapshot()
        const rows = {
          checkin: reports.checkins,
          absence: reports.absences,
          stipend: reports.stipends
        }[record.kind]
        const next = [...rows.filter((row) => row.id !== id), ...(parsed ? [parsed] : [])]
        if (record.kind === 'checkin') validateCheckinCollection(next as SyncPayloads['checkin'][])
        if (record.kind === 'absence') validateAbsences(next)
        if (record.kind === 'stipend') stipendListSchema.parse(next)
        const key = {
          checkin: 'research.checkins.v1',
          absence: 'research.checkin-absences.v1',
          stipend: 'research.stipends.v1'
        }[record.kind]
        const value = JSON.stringify(next)
        db.insert(appSettings)
          .values({ key, value })
          .onConflictDoUpdate({ target: appSettings.key, set: { value } })
          .run()
      }
      this.writeBaseline(record)
    })
    if (
      record.kind === 'submission' ||
      (record.kind === 'task' && (parsed as SyncPayloads['task'] | null)?.linkedSubmissionId)
    )
      this.onSubmissionApplied?.()
  }
}
