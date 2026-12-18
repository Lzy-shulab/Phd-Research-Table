import { describe, it, expect } from 'vitest'
import { resolve } from 'node:path'
import {
  fromWebsite,
  mergeSubmissionHistory,
  publisherDay,
  datedHistory
} from '../src/domain/submission-history'
import { parseSpringerStatus } from '../src/main/submissions/springer'
import { parseHTML } from 'linkedom'
import { springerHistory } from '../src/main/submissions/history'
import { parseEditorialStatus } from '../src/main/submissions/editorial-manager'
import { matchTaylorStatus } from '../src/main/submissions/taylor'
import { SubmissionRepository } from '../src/main/database/repositories/submissions'
import { openDatabase } from '../src/main/database/db'
import { syncedSubmissionSchema } from '../src/domain/submissions'
import { journalRow, pendingJournal } from '../src/sync/journal'
import { mergeRecord } from '../src/sync/engine'
import type { SubmissionProgress } from '../src/shared/cloud-sync'

const id = '11111111-2222-4333-8444-555555555555'
const start = { name: 'Submitted', occurredOn: '2026-10-01' }
const review = { name: 'Under review', occurredOn: '2026-10-26' }
const editor = { name: 'Editor assigned', occurredOn: '2026-10-26' }
function springer(history: string) {
  return parseSpringerStatus(
    `<html><body><dl><dt>Submission ID</dt><dd>${id}</dd></dl>
    <div data-test="current-status-headline">Current status</div>
    <time data-test="current-status-last-update-date" datetime="2026-10-26">26 October</time>
    <li aria-current="step" data-test="progress-bar-item">Under review</li>
    <div>Deadline <time datetime="2026-11-02"></time></div>
    <dialog><h2>Submission history</h2>${history}</dialog></body></html>`,
    id
  )
}
describe('manuscript history', () => {
  it('keeps separately dated milestones on one day without importing the future placeholders', () => {
    const { document } = parseHTML(`<ol>
    <li data-test="progress-bar-item">Submitted<time datetime="2026-10-01"></time></li>
    <li data-test="progress-bar-item">Editor assigned<time datetime="2026-10-26"></time></li>
    <li data-test="progress-bar-item">Under review<time datetime="2026-10-26"></time></li>
    <li data-test="progress-bar-item" data-status="pending">Decision<time datetime="2026-12-25"></time></li></ol>`)
    expect(springerHistory(document)).toEqual([start, editor, review])
  })
  it('uses calendar dates, including a displayed ISO day independent of time zone', () => {
    expect(publisherDay('2026-03-12T23:23:00-08:00')).toBe('2026-03-12')
    expect(publisherDay('March 12, 2026')).toBe('2026-03-12')
    expect(publisherDay('1-Sep-2026')).toBe('2026-09-01')
    expect(publisherDay('29/09/2026')).toBe('2026-09-29')
    expect(publisherDay('09/29/2026')).toBe('2026-09-29')
    expect(publisherDay('09/10/2026')).toBeNull()
    expect(publisherDay('31 Apr 2026')).toBeNull()
  })
  it('reads grouped Springer rows and ignores headings, text without a date and unrelated dates', () => {
    const page = springer(`<table>
      <thead><tr><th>Submission status</th><th>Date</th></tr></thead>
      <tbody><tr><th>Initial submission</th></tr>
      <tr><td>Submitted</td><td>1 Oct 2026</td></tr>
      <tr><td>Checking files</td><td><time datetime="2026-10-01"></time></td></tr>
      <tr><td>Reviewer invited</td><td>Invalid date</td></tr></tbody>
      </table><dl><dt>Editor assigned</dt><dd>26 October 2026</dd></dl>
      <ol><li><span>Under review</span><time datetime="2026-10-26"></time></li></ol>
      <p>Accepted</p>`)
    expect(fromWebsite(page)).toEqual([
      start,
      { name: 'Checking files', occurredOn: start.occurredOn },
      editor,
      review
    ])
  })
  it('recognizes separately dated lists newest first and preserves a second review cycle', () => {
    const page = springer(`<ul>
      <li><p>Under review</p><span class="date">26 Oct 2026</span></li>
      <li><p>Revision received</p><span>22 Oct 2026</span></li>
      <li><p>Under review</p><span>02 Oct 2026</span></li>
      <li><p>Submitted</p><span>01 Oct 2026</span></li></ul>`)
    expect(fromWebsite(page).map((s) => s.name)).toEqual([
      'Submitted',
      'Under review',
      'Revision received',
      'Under review'
    ])
  })
  it('backfills only the matching Editorial Manager row, including separate history', () => {
    const status = parseEditorialStatus(
      `<table><tr><th>Manuscript Number</th><th>Initial Date Submitted</th>
      <th>Status Date</th><th>Current Status</th><th>Actions</th></tr>
      <tr><td>PR-0</td><td>11 Sep 2026</td><td>14 Sep 2026</td><td>Accepted</td></tr>
      <tr><td>PR-1</td><td>01 Oct 2026</td><td>26 Oct 2026</td><td>Under review</td>
      <td><a href="#history">Status History</a></td></tr></table>
      <div id="history"><table><tr><td>Editor assigned</td><td>26 Oct 2026</td></tr></table></div>`,
      'PR-1'
    )
    expect(fromWebsite(status!)).toEqual([start, editor, review])
  })
  it('retains all dated Taylor steps from submit and omits creation and undated steps', () => {
    const target = { journal: 'Journal', title: 'Paper', manuscriptId: '12345' }
    const current = { date: '26 Oct 2026', status: 'Under review' }
    const result = matchTaylorStatus(
      [
        {
          ...target,
          status: current.status,
          current: [current],
          history: [
            { status: 'Submission created', date: '28 Sep 2026' },
            { status: 'Submitted', date: '1 Oct 2026' },
            { status: 'Editor assigned', date: '26 Oct 2026' },
            current,
            { status: 'Accepted', date: '' }
          ]
        }
      ],
      target
    )
    expect(fromWebsite(result)).toEqual([start, editor, review])
  })
  it('fills missing earlier and same-day events on a repeated check without replacing a renamed entry', () => {
    const local = [{ id: 'manual', name: '已投稿', occurredOn: start.occurredOn }]
    const first = mergeSubmissionHistory(local, [start, review])
    expect(first.added).toBe(1)
    const changed = first.stages.map((s) => (s.name === review.name ? { ...s, name: '外审中' } : s))
    const more = mergeSubmissionHistory(changed, [start, editor, review], first.links)
    expect(more.stages.map((e) => e.name)).toEqual(['已投稿', editor.name, '外审中'])
    expect(more.stages[0]?.id).toBe('manual')
    expect(mergeSubmissionHistory(more.stages, [start, editor, review], more.links).added).toBe(0)
  })
  it('keeps repeated Taylor visits to review but folds its extra current marker', () => {
    const target = { journal: 'Journal', title: 'Paper', manuscriptId: '12345' }
    const latest = { status: review.name, date: review.occurredOn }
    const history = [latest, { status: editor.name, date: editor.occurredOn }, latest]
    const entry = { ...target, current: [latest], status: review.name }
    for (const steps of [history, [...history, latest]]) {
      const result = matchTaylorStatus([{ ...entry, history: steps }], target)
      expect(fromWebsite(result)).toEqual([review, editor, review])
    }
  })
  it('stores more than 30 entries and transfers the full order with local IDs and timestamps intact', () => {
    const connection = openDatabase(':memory:', resolve('src/main/database/migrations'))
    try {
      const repo = new SubmissionRepository(connection.db)
      const record = repo.create({
        title: 'Paper',
        journal: ' Journal',
        manuscriptId: '',
        stages: [review],
        revisionDueDate: null,
        reminderEnabled: false,
        reminderDays: 3,
        notes: 'local'
      })
      const many = Array.from({ length: 44 }, (_, index) => ({
        name: 'Recorded step ' + index,
        occurredOn: '2026-10-20'
      }))
      const merged = repo.mergeWebsiteHistory(
        record.id,
        datedHistory([start, ...many, editor, review])
      )
      expect(merged.added).toBe(46)
      const saved = merged.submission
      expect(saved.stages.at(-1)).toEqual({ ...record.stages[0], position: 46 })
      expect(saved.notes).toBe('local')
      expect(saved.submittedDate).toBe(start.occurredOn)
      expect(
        syncedSubmissionSchema.parse({
          id: saved.id,
          title: saved.title,
          journal: saved.journal,
          manuscriptId: '',
          stages: saved.stages.map(({ id, name, occurredOn }) => ({ id, name, occurredOn })),
          revisionDueDate: null,
          revisionCompleted: false,
          ended: false,
          createdAt: saved.createdAt
        }).stages
      ).toHaveLength(47)
      expect(
        repo.mergeWebsiteHistory(record.id, [start, ...many, editor, review], merged.links)
          .submission
      ).toEqual(saved)
    } finally {
      connection.close()
    }
  })
  it('combines a phone correction and inserted website event before a same-day anchor', () => {
    const end = { ...review, id: 'review' }
    const base: SubmissionProgress = {
      id,
      title: 'Paper',
      journal: 'Journal',
      manuscriptId: '',
      stages: [end],
      createdAt: '2026-01-01T00:00:00Z',
      ended: false,
      revisionDueDate: null,
      revisionCompleted: false
    }
    const a = { ...base, stages: [{ ...end, name: '外审中' }] }
    const b = { ...base, stages: [{ id: 'start', ...start }, { id: 'editor', ...editor }, end] }
    for (const [local, remote] of [
      [a, b],
      [b, a]
    ] as const) {
      const result = mergeRecord(base, local, remote)
      expect(result.conflict).toBe(false)
      expect((result.value as SubmissionProgress).stages.map((s) => s.name)).toEqual([
        'Submitted',
        'Editor assigned',
        '外审中'
      ])
    }
  })
  it('only accepts a recent, single-purpose mobile request', () => {
    const record_id = 'journal.' + id
    const payload = { id: record_id, request: id, state: 'requested' }
    const now = Date.now()
    const signal = {
      kind: 'checkin',
      record_id,
      revision: 3,
      updated_at: new Date(now).toISOString(),
      payload
    }
    const row = journalRow(signal)!
    expect(pendingJournal(row, now)).toBe(true)
    expect(pendingJournal(row, now + 38000)).toBe(false)
    expect(
      journalRow({ ...signal, payload: { ...payload, url: 'https://example.org/' } })
    ).toBeNull()
    expect(
      pendingJournal(journalRow({ ...signal, payload: { ...payload, state: 'ready' } })!)
    ).toBe(false)
  })
})
