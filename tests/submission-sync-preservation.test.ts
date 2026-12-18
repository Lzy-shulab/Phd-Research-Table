import { describe, expect, it } from 'vitest'
import { resolve } from 'node:path'
import { openDatabase } from '../src/main/database/db'
import { SubmissionRepository } from '../src/main/database/repositories/submissions'
import { editorialSubmissionUrl, editorialManagerPrUrl } from '../src/domain/submission-sync'
import { fromWebsite, mergeSubmissionHistory } from '../src/domain/submission-history'
import { editorialDate, parseEditorialStatus } from '../src/main/submissions/editorial-manager'

describe('preserving manual submission history', () => {
  const incoming = { status: 'With editor', statusDate: '2026-11-13' }
  const manual = [{ name: '编辑处理中（手动确认）', occurredOn: '2026-11-13' }]
  it('backfills the first website snapshot, even with a later manual event', () => {
    const local = [{ id: 'local', name: '已返修', occurredOn: '2026-11-17' }]
    const first = mergeSubmissionHistory(local, fromWebsite(incoming))
    expect(first.added).toBe(1)
    expect(first.stages.map((e) => e.name)).toEqual(['With editor', '已返修'])
    expect(first.stages[1]).toEqual(local[0])
  })
  it('keeps edited text and date when the website has not changed', () => {
    const result = mergeSubmissionHistory([], fromWebsite(incoming))
    const edit = { ...result.stages[0]!, name: '编辑处理中（手动）', occurredOn: '2026-11-12' }
    const second = mergeSubmissionHistory([edit], fromWebsite(incoming), result.links)
    expect(second.added).toBe(0)
    expect(second.stages).toEqual([edit])
  })
  it('recognizes both a new website date and a new step on the same date', () => {
    const first = mergeSubmissionHistory([], fromWebsite(incoming))
    const history = [
      { name: 'With editor', occurredOn: '2026-11-13' },
      { name: 'Under Review', occurredOn: '2026-11-13' }
    ]
    const second = mergeSubmissionHistory(
      first.stages,
      fromWebsite({ ...incoming, statusDate: '2026-11-14', history }),
      first.links
    )
    expect(second.added).toBe(2)
    expect(second.stages.map((e) => e.name)).toEqual(['With editor', 'Under Review', 'With editor'])
  })
  it('inserts a new stage without rewriting any old stage fields', () => {
    const connection = openDatabase(':memory:', resolve('src/main/database/migrations'))
    try {
      const repo = new SubmissionRepository(connection.db)
      const item = repo.create({
        title: 'Author controlled record',
        journal: 'Pattern Recognition',
        manuscriptId: 'PR-D-26-00001',
        stages: manual,
        revisionDueDate: null,
        reminderEnabled: false,
        reminderDays: 3,
        notes: 'My notes',
        ended: false
      })
      const before = repo.get(item.id)
      const next = repo.appendWebsiteStage(item.id, {
        name: 'Under Review',
        occurredOn: '2026-11-14'
      })
      expect(next.stages.slice(0, before.stages.length)).toEqual(before.stages)
      expect(next.notes).toBe(before.notes)
      expect(next.submittedDate).toBe(before.submittedDate)
      expect(next.stages.at(-1)).toMatchObject({ name: 'Under Review', occurredOn: '2026-11-14' })
    } finally {
      connection.close()
    }
  })
})

describe('Editorial Manager manuscript matching', () => {
  it('normalizes the PR journal URL without accepting other journals', () => {
    expect(editorialSubmissionUrl('https://www.editorialmanager.com/pr/Default.aspx')).toBe(
      editorialManagerPrUrl
    )
    expect(editorialSubmissionUrl('https://www.editorialmanager.com/other/Default.aspx')).toBeNull()
  })
  it('selects the exact manuscript and its status date rather than the submission date', () => {
    const html =
      '<table><tr><th>Manuscript Number</th><th>Initial Date Submitted</th><th>Status Date</th><th>Current Status</th></tr><tr><td>PR-D-26-00001</td><td>01 Nov 2026</td><td>13 Nov 2026</td><td>Under Review</td></tr><tr><td>PR-D-26-00002</td><td>02 Nov 2026</td><td>14 Nov 2026</td><td>With Editor</td></tr></table>'
    expect(parseEditorialStatus(html, 'PR-D-26-00002')).toEqual({
      status: 'With Editor',
      statusDate: '2026-11-14',
      history: [{ name: 'Submitted', occurredOn: '2026-11-02' }]
    })
    expect(parseEditorialStatus(html, 'PR-D-26-0000')).toBeNull()
    expect(editorialDate('31 Feb 2026')).toBeNull()
    expect(editorialDate('Sep 10, 2026')).toBe('2026-09-10')
  })
})
