import { z } from 'zod'
import { cleanLabel, isInitialSubmission, publisherDay } from './submission-history'
import type { JournalPaper } from '../shared/journal-reader'
import { isCalendarDate } from './validation'

export const journalFields = z.object({
  title: z.string().trim().max(1000),
  journal: z.string().trim().max(500),
  manuscriptId: z.string().trim().max(200),
  revisionDueDate: z.string().nullable(),
  stages: z.array(
    z.object({ name: z.string().trim().min(1).max(160), occurredOn: z.string().nullable() })
  )
})
export const journalSave = journalFields.extend({
  title: z.string().trim().min(1, '请补全论文标题。').max(1000),
  journal: z.string().trim().min(1, '请补全期刊或会议。').max(500),
  revisionDueDate: z.string().refine(isCalendarDate, '请检查返修日期。').nullable(),
  stages: z
    .array(
      z.object({
        name: z.string().trim().min(1, '请补全进度名称。').max(160),
        occurredOn: z.string().refine(isCalendarDate, '请为进度补全日期。')
      })
    )
    .min(1, '请至少保留一条有日期的进度。')
})
const normalized = (text: string) =>
  text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^\p{L}\p{N}]/gu, '')
type Identity = Pick<JournalPaper, 'title' | 'journal' | 'manuscriptId'>
export function sameJournalPaper(a: Identity, b: Identity) {
  if (a.manuscriptId && b.manuscriptId) {
    return (
      a.manuscriptId.trim().toLowerCase() === b.manuscriptId.trim().toLowerCase() &&
      (!a.journal || !b.journal || normalized(a.journal) === normalized(b.journal))
    )
  }
  return (
    !!a.title &&
    !!a.journal &&
    normalized(a.title) === normalized(b.title) &&
    normalized(a.journal) === normalized(b.journal)
  )
}

export function readingUrl(value: string) {
  try {
    const url = new URL(value)
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
    return url
  } catch {
    return null
  }
}
export function savedReadingUrl(input: string) {
  const url = readingUrl(input)
  if (!url) return ''
  for (const name of [...url.searchParams.keys()]) {
    if (
      /token|auth|password|ticket|^code$|state|session|secret|^utm_|redirect|email|signature|saml|jwt|credential|access.?key/i.test(
        name
      )
    )
      url.searchParams.delete(name)
  }
  if (/token|password|session|auth|secret|[?&]code=/i.test(url.hash)) url.hash = ''
  return url.href
}

export function journalText(value: string) {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(/https?:\/\/[^\s<>]+/gi, ' ')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, ' ')
    .replace(
      /^.*(?:password|one.time (?:code|password)|verification code|验证码|密码|access.token|cookie:).*$/gim,
      ''
    )
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .join('\n')
}

const printedDay =
  /\d{4}[-/.年]\d{1,2}[-/.月]\d{1,2}日?|\b\d{1,2}[-/.]\d{1,2}[-/.]\d{4}\b|\b\d{1,2}[ -][a-z]{3,9}[ ,.-]+\d{4}\b|\b[a-z]{3,9}[ .-]+\d{1,2}[, -]+\d{4}\b/gi
function sourceDate(value: string | null, days: Set<string>) {
  const date = publisherDay(value ?? '')
  return date && days.has(date) ? date : null
}

// A model can identify the semantics of a line, but it cannot supply a
// missing calendar day or invent a step that the journal never printed.
export function parseJournalReply(content: string, text: string): JournalPaper[] {
  const reply = JSON.parse(
    content
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/, '')
  ) as unknown
  const data = z.object({ papers: z.array(journalFields) }).parse(reply)
  const dates = new Set(
    [...(text.match(printedDay) ?? [])].flatMap((value) => publisherDay(value) ?? [])
  )
  const source = normalized(text)
  const literal = (s: string) => (s && source.includes(normalized(s)) ? cleanLabel(s) : '')
  return data.papers
    .map((p) => ({
      title: literal(p.title),
      journal: literal(p.journal),
      manuscriptId: literal(p.manuscriptId),
      revisionDueDate: sourceDate(p.revisionDueDate, dates),
      stages: p.stages.flatMap((stage) => {
        const name = literal(stage.name)
        return name ? [{ name, occurredOn: sourceDate(stage.occurredOn, dates) ?? '' }] : []
      })
    }))
    .filter((p) => p.title || p.manuscriptId || p.stages.length)
}

export function orderEvents(events: JournalPaper['stages']) {
  const dated = events.filter((s) => s.occurredOn)
  if (
    dated.length > 1 &&
    (dated[0]!.occurredOn > dated.at(-1)!.occurredOn ||
      (dated[0]!.occurredOn === dated.at(-1)!.occurredOn &&
        !isInitialSubmission(dated[0]!.name) &&
        isInitialSubmission(dated.at(-1)!.name)))
  )
    dated.reverse()
  return [
    ...dated.sort((a, b) => a.occurredOn.localeCompare(b.occurredOn)),
    ...events.filter((s) => !s.occurredOn)
  ]
}

// Align two independent readings occurrence by occurrence. Use the printed
// table order as the tie breaker. Neither a shorter model response nor a
// current-status label replaces the detailed history.
export function combineJournalEvents(
  primary: JournalPaper['stages'],
  extra: JournalPaper['stages']
) {
  const result = orderEvents(primary).map((s) => ({ ...s }))
  const used = new Set<number>()
  const aligned = orderEvents(extra).map((entry) => {
    const equivalent = (name: string) =>
      normalized(name) === normalized(entry.name) ||
      (isInitialSubmission(name) && isInitialSubmission(entry.name))
    let index = result.findIndex(
      (e, i) => !used.has(i) && equivalent(e.name) && e.occurredOn === entry.occurredOn
    )
    if (index < 0)
      index = result.findIndex(
        (e, i) => !used.has(i) && equivalent(e.name) && (!e.occurredOn || !entry.occurredOn)
      )
    if (index < 0) return { entry }
    used.add(index)
    const anchor = result[index]!
    if (!anchor.occurredOn) anchor.occurredOn = entry.occurredOn
    return { entry, anchor }
  })
  // If the page and model both mention A and C, place a new B before C,
  // even when all three happened on the same day.
  for (const [i, { entry, anchor }] of aligned.entries()) {
    if (anchor) continue
    const next = aligned
      .slice(i + 1)
      .find((other) => other.anchor && other.anchor.occurredOn === entry.occurredOn)?.anchor
    if (next) result.splice(result.indexOf(next), 0, entry)
    else if (i === 0 && isInitialSubmission(entry.name)) result.unshift(entry)
    else result.push(entry)
  }
  return result.sort((a, b) =>
    (a.occurredOn || '9999-12-31').localeCompare(b.occurredOn || '9999-12-31')
  )
}

export function combineReadings(structured: JournalPaper[], ai: JournalPaper[]) {
  const papers = structured.map((p) => ({ ...p }))
  for (const item of ai) {
    const target =
      papers.find((p) => sameJournalPaper(p, item)) ??
      (structured.length === 1 &&
      ai.length === 1 &&
      (!item.manuscriptId || !structured[0]!.manuscriptId) &&
      (!item.title ||
        !structured[0]!.title ||
        normalized(item.title) === normalized(structured[0]!.title)) &&
      (!item.journal ||
        !structured[0]!.journal ||
        normalized(item.journal) === normalized(structured[0]!.journal))
        ? papers[0]
        : undefined)
    if (!target) {
      papers.push(item)
      continue
    }
    target.title ||= item.title
    target.journal ||= item.journal
    target.manuscriptId ||= item.manuscriptId
    target.revisionDueDate ||= item.revisionDueDate
    target.stages = combineJournalEvents(target.stages, item.stages)
  }
  return papers
}
