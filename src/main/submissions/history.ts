import {
  cleanLabel,
  datedHistory,
  isInitialSubmission,
  publisherDay,
  type HistoryStage
} from '../../domain/submission-history'
import { combineJournalEvents } from '../../domain/journal-reading'

function day(node: Element) {
  const time = node.matches('[datetime]') ? node : node.querySelector('[datetime]')
  return publisherDay(time?.getAttribute('datetime') ?? '') ?? publisherDay(node.textContent ?? '')
}

function label(node: Element) {
  const copy = node.cloneNode(true) as Element
  copy
    .querySelectorAll('time,.u-visually-hidden,.sr-only,script,style,svg')
    .forEach((n) => n.remove())
  return cleanLabel(copy.textContent).replace(/^(?:status|event)\s*:\s*/i, '')
}

const heading =
  /^(?:(?:submission|manuscript) )?(?:date|history|status|status history|event|progress|updated|details|action)$/i

// Inspect event rows only. Top-level progress labels, instructions and deadlines
// outside the author's history must never become dated manuscript events.
export function historyRows(root: Element) {
  const events: HistoryStage[] = []
  function add(name: string, occurredOn: string | null) {
    if (!occurredOn || !name || heading.test(name) || publisherDay(name) || name.length > 160)
      return false
    events.push({ name, occurredOn })
    return true
  }
  const selector = 'tr,[role="row"]'
  for (const row of root.matches(selector) ? [root] : root.querySelectorAll(selector)) {
    const cells = [...row.children].filter((e) =>
      e.matches('td,th,[role="cell"],[role="rowheader"]')
    )
    const dated = cells.find((e) => day(e))
    if (!dated) continue
    const headings = [...(row.closest('table')?.querySelector('tr')?.children ?? [])].map(label)
    const index = headings.findIndex((n) =>
      /^(?:(?:submission|manuscript|current) )?(?:status|event|description|action|状态|进度|事件|处理阶段)$/i.test(
        n
      )
    )
    const status =
      cells[index] ??
      cells.find((e) => e !== dated && label(e) && !day(e) && !/^\d+$/.test(label(e)))
    if (status) add(label(status), day(dated))
  }
  for (const dt of root.querySelectorAll('dt')) {
    const dd = dt.nextElementSibling
    if (dd?.tagName !== 'DD') continue
    if (day(dt)) add(label(dd), day(dt))
    else add(label(dt), day(dd))
  }
  // History dialogs have also been served as grouped lists, with the markup
  // around the date changing between releases. Walk only to the nearest pair.
  for (const date of root.querySelectorAll(
    'time,[datetime],[data-test*="date"],.date,span,p,div'
  )) {
    if (
      date.closest('tr,[role="row"],dt,dd') ||
      (date.children.length && !date.matches('time,[datetime]'))
    )
      continue
    const stamp = day(date)
    if (!stamp) continue
    const printed = cleanLabel(date.textContent)
    let parent = date.parentElement
    while (parent && root.contains(parent)) {
      if (parent.querySelectorAll('time').length > 1) break
      const status = parent.querySelector(
        '[data-test*="status-name"],[data-test="history-event"],.status,.event-name'
      )
      const name = label(status ?? parent)
        .replace(printed, '')
        .trim()
        .replace(/^[|:·–—\s]+|[|:·–—\s]+$/g, '')
      if (add(name, stamp) || parent === root || parent.matches('li')) break
      parent = parent.parentElement
    }
  }
  return datedHistory(events)
}

export function withSubmissionDate(history: HistoryStage[], date: string | null) {
  if (!date || history.some((e) => e.occurredOn === date && isInitialSubmission(e.name)))
    return history
  return datedHistory([{ name: 'Submitted', occurredOn: date }, ...history])
}

export function springerHistory(document: Document) {
  const sections = new Set<Element>()
  for (const el of document.querySelectorAll(
    'dialog,[role="dialog"],[data-test*="history"],[id*="history"],[class*="history"]'
  )) {
    if (el.matches('button,a,script') || el.closest('tr')) continue
    const descriptor = [
      el.id,
      el.className,
      el.getAttribute('data-test'),
      el.getAttribute('aria-label'),
      cleanLabel(el.textContent).slice(0, 100)
    ].join(' ')
    if (/history|past (?:events|statuses)/i.test(descriptor)) sections.add(el)
  }
  for (const heading of document.querySelectorAll('h1,h2,h3,h4,caption,summary')) {
    if (
      !/^(?:submission|manuscript|status|progress)(?: status)? history$/i.test(
        cleanLabel(heading.textContent)
      )
    )
      continue
    const container =
      heading.closest('dialog,[role="dialog"],section,details,table') ?? heading.parentElement
    if (container) sections.add(container)
  }
  let events: HistoryStage[] = []
  for (const el of sections) {
    if ([...sections].some((other) => el !== other && other.contains(el))) continue
    events = combineJournalEvents(events, historyRows(el))
  }
  // Some deployments put an explicit timestamp on each completed milestone.
  const milestones: HistoryStage[] = []
  for (const step of document.querySelectorAll('[data-test="progress-bar-item"]')) {
    const date = step.querySelector('time[datetime]')
    const name = label(step)
    const occurredOn = date && day(date)
    if (occurredOn && name && !step.matches('[aria-disabled="true"],[data-status="pending"]'))
      milestones.push({ name, occurredOn })
  }
  return combineJournalEvents(events, datedHistory(milestones))
}
