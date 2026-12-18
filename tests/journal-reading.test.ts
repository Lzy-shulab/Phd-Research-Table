import { describe, expect, it } from 'vitest'
import { resolve } from 'node:path'
import {
  combineJournalEvents,
  combineReadings,
  journalText,
  parseJournalReply,
  savedReadingUrl,
  readingUrl,
  journalSave
} from '../src/domain/journal-reading'
import { mergeSubmissionHistory, fromWebsite } from '../src/domain/submission-history'
import { printedManuscripts } from '../src/main/submissions/journal-page'
import { SubmissionRepository } from '../src/main/database/repositories/submissions'
import { openDatabase } from '../src/main/database/db'
import type { JournalPaper } from '../src/shared/journal-reader'

const page = (html: string) =>
  printedManuscripts({
    html: '<body>' + html + '</body>',
    url: 'https://publisher.example.test/article',
    text: ''
  })
const start = { name: 'Submitted', occurredOn: '2026-01-02' }
const review = { name: 'Under review', occurredOn: '2026-02-03' }
const desk = { name: 'With editor', occurredOn: review.occurredOn }
const last = { name: 'Decision pending', occurredOn: review.occurredOn }
const paper: JournalPaper = {
  title: 'Urban wind fields',
  journal: 'Science Bulletin',
  manuscriptId: 'AB-0123',
  revisionDueDate: null,
  stages: [start, review, desk, review, last]
}
describe('full page manuscript import', () => {
  it('keeps every occurrence in chronological order and overlaps page and model by occurrence', () => {
    const details = page(
      '<dl><dt>Manuscript ID</dt><dd>AB-0123</dd><dt>Title</dt><dd>Urban wind fields</dd><dt>Current status</dt><dd>Decision pending</dd><dt>Status date</dt><dd>3 Feb 2026</dd></dl>' +
        '<details><summary>Submission history</summary><table><thead><tr><th>Date</th><th>Action</th></tr></thead><tbody>' +
        paper.stages
          .slice()
          .reverse()
          .map((row) => '<tr><td>' + row.occurredOn + '</td><td>' + row.name + '</td></tr>')
          .join('') +
        '</tbody></table></details>'
    )
    expect(details).toEqual([{ ...paper, journal: '' }])
    const output = combineReadings(details, [{ ...paper, stages: [start, last] }])
    expect(output).toEqual([paper])
    expect(
      fromWebsite({ history: paper.stages, status: last.name, statusDate: last.occurredOn })
    ).toEqual(paper.stages)
    expect(combineJournalEvents([start, review, last], paper.stages)).toEqual(paper.stages)
    expect(combineJournalEvents(paper.stages, paper.stages)).toEqual(paper.stages)
  })
  it('keeps both occurrences on a day when a row is renamed, the site is revisited and a missing date is filled', () => {
    const first = mergeSubmissionHistory([], [start, review, review, last])
    const correction = first.stages.map((row, index) =>
      index === 1 ? { ...row, name: '外审' } : row
    )
    const next = mergeSubmissionHistory(correction, paper.stages, first.links)
    expect(next.stages.map((row) => row.name)).toEqual([
      'Submitted',
      '外审',
      'With editor',
      'Under review',
      'Decision pending'
    ])
    expect(mergeSubmissionHistory(next.stages, paper.stages, next.links).added).toBe(0)
    const draft = page(
      '<table><tr><td>进度</td><td>日期</td></tr><tr><td>外审</td><td>2026年2月3日</td></tr><tr><td>编辑处理中</td><td>—</td></tr></table>'
    )[0]!
    expect(draft.stages).toEqual([
      { name: '外审', occurredOn: review.occurredOn },
      { name: '编辑处理中', occurredOn: '' }
    ])
    expect(journalSave.safeParse({ ...paper, stages: draft.stages }).success).toBe(false)
  })
  it('keeps a dashboard manuscript separate and merges the right hidden table', () => {
    expect(
      page(
        '<table><tr><th>Status</th><th>Date</th></tr><tr><td>Submitted</td><td>2 Jan 2026</td></tr></table>'
      )[0]?.stages
    ).toEqual([start])
    const cards = page(
      '<table><tr><th>Manuscript Number</th><th>Title</th><th>Initial Date Submitted</th><th>Current Status</th><th>Status Date</th><th>Actions</th></tr>' +
        '<tr><td>AA</td><td>Unrelated paper</td><td>1 Sep 2025</td><td>Withdrawn</td><td>1 Oct 2025</td><td></td></tr>' +
        '<tr><td>AB-0123</td><td>Urban wind fields</td><td>2 Jan 2026</td><td>Under review</td><td>3 Feb 2026</td><td><a href="#hist">View History</a></td></tr></table>' +
        '<section id="hist"><table><tr><td>With editor</td><td>3 Feb 2026</td></tr></table></section>'
    )
    expect(cards).toHaveLength(2)
    expect(cards[1]?.stages).toEqual([start, desk, review])
    expect(cards[0]?.stages.at(-1)?.name).toBe('Withdrawn')
  })
  it('does not make up fields, names, calendar days or transmit login text', () => {
    const text = journalText(
      'Urban wind fields\nScience Bulletin\nAB-0123\nSubmitted 02 Jan 2026\nUnder review\nPassword: do-not-send\nno@example.com\nhttps://example.org/?token=secret'
    )
    expect(text).not.toMatch(/secret|example|do-not-send/)
    expect(
      parseJournalReply(
        JSON.stringify({
          papers: [
            {
              ...paper,
              revisionDueDate: '2026-05-12',
              manuscriptId: 'AB-XX',
              stages: [start, review, last]
            }
          ]
        }),
        text
      )
    ).toEqual([{ ...paper, manuscriptId: '', stages: [start, { ...review, occurredOn: '' }] }])
    expect(savedReadingUrl('https://example.org/?article=42&token=secret&session=123#detail')).toBe(
      'https://example.org/?article=42#detail'
    )
    expect(readingUrl('https://user:pw@example.org')).toBeNull()
  })
  it('imports with stable IDs, keeps a manually corrected date when a second reading adds earlier history, and preserves notes', () => {
    const connection = openDatabase(':memory:', resolve('src/main/database/migrations'))
    try {
      const repo = new SubmissionRepository(connection.db)
      const id = crypto.randomUUID()
      const initial = { ...paper, stages: [start, review] }
      const edited = { ...initial, stages: [start, { name: '外审中', occurredOn: '2026-02-04' }] }
      const result = repo.importReading(id, false, edited, initial, [])
      expect(result.links[1]?.name).toBe('Under review')
      const saved = result.submission
      expect(repo.importReading(id, true, edited, initial, result.links).added).toBe(0)
      repo.update(id, {
        ...edited,
        reminderDays: 3,
        reminderEnabled: true,
        stages: saved.stages.map(({ id, name, occurredOn }) => ({ id, name, occurredOn })),
        notes: '单独备注'
      })
      const more = repo.importReading(id, true, paper, paper, result.links)
      expect(more.added).toBe(3)
      expect(more.submission.notes).toBe('单独备注')
      expect(more.submission.stages.find((row) => row.id === saved.stages[1]?.id)?.name).toBe(
        '外审中'
      )
      expect(repo.mergeWebsiteHistory(id, paper.stages, more.links).added).toBe(0)
    } finally {
      connection.close()
    }
  })
})
