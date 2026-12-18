import { randomUUID } from 'node:crypto'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  groupSubmissions,
  submissionTiming,
  sortSubmissions,
  matchesSubmissionQuery
} from '../src/shared/submission-tracker'
import { splitReviews, responseLetter } from '../src/domain/submission-reviews'
import type { SubmissionProgress } from '../src/shared/cloud-sync'
import { openDatabase } from '../src/main/database/db'
import { ProjectRepository } from '../src/main/database/repositories/projects'
import { SubmissionRepository } from '../src/main/database/repositories/submissions'
import { TaskRepository } from '../src/main/database/repositories/tasks'
import { DesktopSyncStore } from '../src/main/sync/store'

function progress(name: string, fields: Partial<SubmissionProgress> = {}): SubmissionProgress {
  return {
    id: randomUUID(),
    title: 'Retrieval',
    journal: 'Information Fusion',
    manuscriptId: 'IF-782',
    stages: [{ id: randomUUID(), name, occurredOn: '2026-12-10' }],
    revisionDueDate: null,
    revisionCompleted: false,
    ended: false,
    createdAt: '2026-12-10T04:00:00.000Z',
    ...fields
  }
}

describe('submission list and detail', () => {
  it('groups and orders real deadlines without counting obsolete ones', () => {
    const closed = progress('Accepted', { ended: true, revisionDueDate: '2026-12-11' })
    const complete = progress('Minor revision', {
      revisionCompleted: true,
      revisionDueDate: '2026-12-12'
    })
    const due = progress('修改后再审', { revisionDueDate: '2026-12-17' })
    const late = progress('Major revision', { revisionDueDate: '2026-12-14' })
    const review = progress('Peer review')
    const records = [complete, closed, review, due, late]
    const grouped = groupSubmissions(records, 'group')
    expect(grouped.map((group) => group.label)).toEqual(['待返修', '审稿中', '跟进中', '已结束'])
    expect(grouped[0]?.records).toEqual([late, due])
    expect(sortSubmissions(records, 'deadline').slice(0, 2)).toEqual([late, due])
    expect(submissionTiming(late, '2026-12-15').dueText).toBe('已逾期 1 天')
    expect(submissionTiming(due, '2026-12-17').dueText).toBe('今天截止')
    expect(submissionTiming(complete, '2026-12-16').deadline).toBeNull()
    expect(matchesSubmissionQuery(due, 'if-782')).toBe(true)
  })
  it('distinguishes the current wait from elapsed time and an incomplete history', () => {
    const paper = progress('Under review')
    expect(submissionTiming(paper, '2026-12-15')).toMatchObject({
      startLabel: '首条记录',
      totalText: '已记录 5 天'
    })
    paper.stages.unshift({ id: randomUUID(), name: 'Submitted', occurredOn: '2026-12-01' })
    expect(submissionTiming(paper, '2026-12-15')).toMatchObject({
      startLabel: '首次投稿',
      totalText: '已投 14 天',
      age: 5
    })
    expect(submissionTiming({ ...paper, ended: true }, '2026-12-15')).toMatchObject({
      totalText: '历时 9 天',
      age: null
    })
    expect(submissionTiming(progress('With editor'), '2026-12-06').ageText).toBe('4 天后')
    expect(submissionTiming(progress('', { stages: [] }), '2026-12-15').totalText).toBe('')
  })
  it('keeps continuations together, groups reviewers and exports only comments and responses', () => {
    const lines = splitReviews(
      'Reviewer #1:\n1. A question\ncontinued here\n2. Another.\n\n审稿人 2：\n（1）请补充实验。\n- 图表需修订。'
    )
    expect(lines.map((line) => line.reviewer)).toEqual([
      'Reviewer #1',
      'Reviewer #1',
      '审稿人 2',
      '审稿人 2'
    ])
    expect(lines[0]?.content).toBe('A question\ncontinued here')
    const reviewItems = lines.map((line, i) => ({
      ...line,
      id: randomUUID(),
      completed: false,
      materialLink: 'private-path',
      taskId: null,
      response: i ? '' : 'See Table 2.'
    }))
    const letter = responseLetter({ ...progress('大修'), reviewItems })
    expect(letter).toContain('See Table 2.')
    expect(letter).toContain('[Response pending]')
    expect(letter).not.toContain('private-path')
  })
  it('round-trips a mobile task check without sharing local review details or changing stages', async () => {
    const connection = openDatabase(':memory:', resolve('src/main/database/migrations'))
    try {
      const repo = new SubmissionRepository(connection.db)
      const tasks = new TaskRepository(connection.db)
      const project = new ProjectRepository(connection.db).create({
        name: 'Test',
        colorKey: 'blue',
        description: ''
      })
      const input = {
        title: 'A paper',
        journal: 'Test',
        manuscriptId: '001',
        stages: [{ name: 'Submitted', occurredOn: '2026-12-10' }],
        revisionDueDate: null,
        notes: 'Notes',
        reminderEnabled: true,
        reminderDays: 3
      }
      const paper = repo.create(input)
      const task = tasks.create({
        title: 'Review 1',
        projectId: project.id,
        sourceType: 'submission',
        sourceId: paper.id,
        linkedSubmissionId: paper.id
      })
      const review = {
        id: randomUUID(),
        reviewer: 'Editor',
        content: 'Sample',
        response: 'Draft',
        materialLink: 'private',
        taskId: task.id,
        completed: false
      }
      repo.update(paper.id, {
        ...input,
        stages: paper.stages.map(({ id, name, occurredOn }) => ({ id, name, occurredOn })),
        reviewItems: [review]
      })
      const store = new DesktopSyncStore(connection, randomUUID(), () => ({}))
      const now = new Date().toISOString()
      await store.apply({
        kind: 'task',
        record_id: task.id,
        revision: 2,
        updated_at: now,
        payload: { ...task, status: 'completed', completedAt: now, updatedAt: now }
      })
      expect(repo.get(paper.id).reviewItems).toEqual([{ ...review, completed: true }])
      repo.setReviewCompleted(paper.id, review.id, false)
      expect(tasks.get(task.id).status).toEqual('inbox')
      expect(repo.get(paper.id).stages).toEqual(paper.stages)
      expect(store.researchRecords()['submission:' + paper.id]).not.toHaveProperty('reviewItems')
    } finally {
      connection.close()
    }
  })
})
