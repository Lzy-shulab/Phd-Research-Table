import { isCalendarDate } from './validation'
import type { SubmissionStage } from '../shared/types'

export type HistoryStage = Pick<SubmissionStage, 'name' | 'occurredOn'>
export type IdentifiedStage = HistoryStage & { id: string }
export type HistoryConnection = { status: string; statusDate: string; history?: HistoryStage[] }

const months = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
export const cleanLabel = (value: string | null | undefined) =>
  (value ?? '').replace(/\s+/g, ' ').trim()
const exactName = (name: string) => cleanLabel(name).normalize('NFKC').toLowerCase()
const initial =
  /^(?:submit(?:ted)?(?: to (?:the )?journal)?|initial submission|manuscript submitted|submission (?:received|submitted)|投稿|已投稿|已提交|提交稿件|首次投稿|初次投稿)$/i
export const isInitialSubmission = (name: string) => initial.test(cleanLabel(name))
const draft =
  /^(?:draft|incomplete|start(?:ed)? submission|submission (?:in progress|created|started|draft)|manuscript created|稿件创建|创建投稿|草稿)$/i
export const isPreSubmission = (name: string) => draft.test(cleanLabel(name))

// Parse the calendar day as displayed by the publisher. Converting a date via
// a UTC timestamp can move an event across midnight on the author's phone.
export function publisherDay(raw: string): string | null {
  const text = cleanLabel(raw)
  const short = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?=$|\s)/.exec(text)
  if (short) {
    const [, first, second, year] = short
    // A day above twelve disambiguates US and day-first date formats.
    if (Number(first) <= 12 && Number(second) <= 12 && Number(first) !== Number(second)) return null
    const [day, month] = Number(first) > 12 ? [first, second] : [second, first]
    return publisherDay(year + '-' + month + '-' + day)
  }
  const numeric = /^(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})日?(?=$|[T ,])/i.exec(text)
  const first = /^(\d{1,2})[ -]([a-z]{3,9})[ ,.-]+(\d{4})\b/i.exec(text)
  const monthFirst = /^([a-z]{3,9})[ .-]+(\d{1,2})[, -]+(\d{4})\b/i.exec(text)
  const year = numeric?.[1] ?? first?.[3] ?? monthFirst?.[3]
  const month =
    numeric?.[2] ??
    String(months.indexOf((first?.[2] ?? monthFirst?.[1] ?? '').slice(0, 3).toLowerCase()) + 1)
  const day = numeric?.[3] ?? first?.[1] ?? monthFirst?.[2]
  if (!year || !month || !day) return null
  const result = year + '-' + month.padStart(2, '0') + '-' + day.padStart(2, '0')
  return isCalendarDate(result) ? result : null
}

const key = (entry: HistoryStage) => entry.occurredOn + '|' + exactName(entry.name)
export function datedHistory(input: HistoryStage[]) {
  const events: HistoryStage[] = []
  for (const { name, occurredOn } of input) {
    const event = { name: cleanLabel(name), occurredOn }
    if (
      !event.name ||
      event.name.length > 160 ||
      isPreSubmission(event.name) ||
      !isCalendarDate(occurredOn)
    )
      continue
    events.push(event)
  }
  // Some portals put the newest revision first. Keep the portal's own
  // order for transitions on the same date, including in descending lists.
  const first = events[0],
    last = events.at(-1)
  if (
    first &&
    last &&
    (first.occurredOn > last.occurredOn ||
      (first.occurredOn === last.occurredOn &&
        isInitialSubmission(last.name) &&
        !isInitialSubmission(first.name)))
  )
    events.reverse()
  return events.sort((a, b) => a.occurredOn.localeCompare(b.occurredOn))
}

export function fromWebsite(result: HistoryConnection) {
  const entries = datedHistory(result.history ?? [])
  const current = { name: cleanLabel(result.status), occurredOn: result.statusDate }
  // The current status is a separate heading on the details page. Never use
  // its timestamp to fill a missing date in a past event.
  if (!entries.some((e) => key(e) === key(current)) && !isPreSubmission(current.name))
    entries.push(current)
  return entries.sort((a, b) => a.occurredOn.localeCompare(b.occurredOn))
}

// A link keeps the site's original wording and date alongside the local UUID.
// The user may edit the label or its date on either client. A refresh must not
// insert another copy of that same event or overwrite their correction.
export function mergeSubmissionHistory(
  local: IdentifiedStage[],
  incoming: HistoryStage[],
  prior: IdentifiedStage[] = [],
  newId: () => string = () => crypto.randomUUID(),
  printed: HistoryStage[] = incoming
) {
  const byId = new Map(local.map((e) => [e.id, e]))
  const links = prior.filter((e) => byId.has(e.id))
  const linked = new Set(links.map((e) => e.id))
  const matches = new Map<string, IdentifiedStage[]>()
  for (const entry of links) {
    const events = matches.get(key(entry)) ?? []
    events.push(entry)
    matches.set(key(entry), events)
  }
  const stages = local.map(({ id, name, occurredOn }) => ({ id, name, occurredOn }))
  const additions: IdentifiedStage[] = []
  const matched = incoming.map((event, index) => {
    // The same label may occur twice on the same day, for instance before
    // and after an editor assignment. Match each prior occurrence only once.
    const source = printed[index]?.occurredOn ? printed[index]! : event
    const saved = matches.get(key(source))?.shift()
    if (saved) return byId.get(saved.id)!
    const sameDate = local.filter((e) => e.occurredOn === event.occurredOn && !linked.has(e.id))
    const existing =
      sameDate.find((e) => exactName(e.name) === exactName(event.name)) ??
      (isInitialSubmission(event.name)
        ? sameDate.find(
            (e) => isInitialSubmission(e.name) && !incoming.some((other) => key(other) === key(e))
          )
        : undefined)
    const id = existing?.id ?? newId()
    const record = { ...event, id }
    linked.add(id)
    links.push({ id, name: source.name, occurredOn: source.occurredOn })
    if (!existing) additions.push(record)
    return existing ?? record
  })
  // Insert a new event before its next same-day anchor. This also backfills
  // an earlier event when today's headline and date have not changed at all.
  for (const [i, stage] of matched.entries()) {
    if (byId.has(stage.id)) continue
    const next = matched
      .slice(i + 1)
      .find((e) => byId.has(e.id) && e.occurredOn === stage.occurredOn)
    const index = stages.findIndex(
      (e) =>
        e.occurredOn > stage.occurredOn ||
        (e.occurredOn === stage.occurredOn &&
          (next ? e.id === next.id : i === 0 && isInitialSubmission(stage.name)))
    )
    stages.splice(index < 0 ? stages.length : index, 0, stage)
    byId.set(stage.id, stage)
  }
  return { stages, links, added: additions.length }
}
