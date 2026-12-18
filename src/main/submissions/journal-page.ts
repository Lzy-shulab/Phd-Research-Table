import { parseHTML } from 'linkedom'
import type { WebContents } from 'electron'
import type { AssistantService } from '../assistant/service'
import { DomainError } from '../../domain/errors'
import { cleanLabel, fromWebsite, publisherDay } from '../../domain/submission-history'
import {
  combineJournalEvents,
  combineReadings,
  journalText,
  orderEvents,
  readingUrl
} from '../../domain/journal-reading'
import { springerSubmissionUrl, editorialSubmissionUrl } from '../../domain/submission-sync'
import type { JournalPaper, JournalReading } from '../../shared/journal-reader'
import { historyRows, springerHistory } from './history'
import { parseSpringerStatus } from './springer'
import { parseEditorialStatus } from './editorial-manager'
import { recognizePage } from './journal-ai'
import collectPage from './read-journal.js?raw'

type FrameData = { login: true } | { login: false; html: string; text: string }
export async function snapshotJournal(contents: WebContents) {
  const url = readingUrl(contents.getURL())
  if (!url) throw new DomainError('VALIDATION', '请先打开稿件详情页。')
  const frames = contents.mainFrame.framesInSubtree.filter(
    (f) => readingUrl(f.url)?.origin === url.origin
  )
  const pages = await Promise.all(
    frames.map(
      async (frame) =>
        frame.executeJavaScript(collectPage).catch(() => null) as Promise<FrameData | null>
    )
  )
  if (pages.some((page) => page?.login))
    throw new DomainError('UNAVAILABLE', '请先在期刊官网完成登录或验证，再打开稿件详情。')
  const body = pages.filter((p): p is Extract<FrameData, { text: string }> => !!p && !p.login)
  const text = journalText(body.map((p) => p.text).join('\n'))
  if (!text || contents.getURL() !== url.href)
    throw new DomainError('UNAVAILABLE', '网页还在加载，稍后再试。')
  return { url: url.href, text, html: body.map((p) => p.html).join('\n') }
}

type PageData = { url: string; text: string; html: string }
const textOf = (node: Element, query: string) => cleanLabel(node.querySelector(query)?.textContent)
const idLabel =
  /^(?:(?:submission|manuscript|paper|article) (?:id|number|no\.?)|稿件编号|稿号|论文编号)$/i
const titleLabel =
  /^(?:(?:manuscript |submission |paper |article )?title|标题|题名|论文标题|稿件标题)$/i
const journalLabel = /^(?:journal(?: title| name)?|conference|期刊|期刊名称|会议)$/i
const dueLabel =
  /^(?:revision (?:due(?: date)?|deadline)|revise by|返修截止(?:日期|日)?|修回期限)$/i
const submittedLabel =
  /^(?:initial date submitted|original date submitted|submitted on|date submitted|submission date|initial submission date|投稿日期|首次投稿|投稿时间)$/i
const latestLabel = /^(?:(?:current )?status|最新状态|当前状态|稿件状态)$/i
const updatedLabel = /^(?:status date|last updated|last update|状态日期|更新时间)$/i
function fieldsFrom(pairs: [string, string][], url: string) {
  const field = (label: RegExp) =>
    pairs.find(([key]) => label.test(key.replace(/[：:]$/, '').trim()))?.[1] ?? ''
  const stages: JournalPaper['stages'] = []
  const submitted = publisherDay(field(submittedLabel))
  if (submitted) stages.push({ name: 'Submitted', occurredOn: submitted })
  const status = field(latestLabel)
  if (status) stages.push({ name: status, occurredOn: publisherDay(field(updatedLabel)) ?? '' })
  return {
    title: field(titleLabel),
    journal: field(journalLabel) || (editorialSubmissionUrl(url) ? 'Pattern Recognition' : ''),
    manuscriptId: field(idLabel),
    revisionDueDate: publisherDay(field(dueLabel)),
    stages
  }
}

// Supplement the model with all printed table rows, even when the model only
// reports the headline. A dashboard row owns only its own manuscript history.
export function printedManuscripts({ html, url }: PageData): JournalPaper[] {
  if (!html) return []
  const { document } = parseHTML('<html>' + html + '</html>')
  const cards = [...document.querySelectorAll('.submission-list-item')]
  if (cards.length)
    return cards.map((card) => ({
      title: textOf(card, '.detail.title .info'),
      journal: textOf(card, '.detail.journal .info'),
      manuscriptId: textOf(card, '.submission-id span'),
      revisionDueDate: null,
      stages: orderEvents(
        [...card.querySelectorAll('.submission-stage .step-progress-item')].flatMap((step) => {
          const name = textOf(step, '.status')
          const date =
            step.querySelector('time[datetime]')?.getAttribute('datetime') ?? textOf(step, '.date')
          return name && !step.matches('.pending-status,.future-status,[data-status=pending]')
            ? [{ name, occurredOn: publisherDay(date) ?? '' }]
            : []
        })
      )
    }))
  const papers: JournalPaper[] = []
  for (const table of document.querySelectorAll('table')) {
    const rows = [...table.querySelectorAll('tr')].filter((row) => row.closest('table') === table)
    const cells = (row: Element) =>
      [...row.children].filter((c) => c.matches('td,th')).map((c) => cleanLabel(c.textContent))
    const header = rows.find((row) => cells(row).some((label) => idLabel.test(label)))
    if (!header) continue
    const columns = cells(header)
    if (!columns.some((name) => titleLabel.test(name) || latestLabel.test(name))) continue
    for (const row of rows.slice(rows.indexOf(header) + 1)) {
      const values = cells(row)
      const item = fieldsFrom(
        columns.map((key, i) => [key, values[i] ?? '']),
        url
      )
      if (!item.manuscriptId) continue
      try {
        const entry = parseEditorialStatus(html, item.manuscriptId)
        if (entry) item.stages = combineJournalEvents(fromWebsite(entry), item.stages)
      } catch {
        // An undated current status is shown for confirmation in the reader.
      }
      papers.push(item)
    }
  }
  if (papers.length > 1) return papers
  const pairs = [...document.querySelectorAll('dt')].map(
    (dt) =>
      [cleanLabel(dt.textContent), cleanLabel(dt.nextElementSibling?.textContent)] as [
        string,
        string
      ]
  )
  for (const row of document.querySelectorAll('tr')) {
    if (
      row.children.length === 2 &&
      row.lastElementChild?.tagName === 'TD' &&
      !/^(?:(?:status |event )?date|时间|日期|状态日期)$/i.test(
        cleanLabel(row.lastElementChild.textContent)
      )
    )
      pairs.push([
        cleanLabel(row.firstElementChild?.textContent),
        cleanLabel(row.lastElementChild?.textContent)
      ])
  }
  const item = papers[0] ?? fieldsFrom(pairs, url)
  const springer = springerSubmissionUrl(url)
  let history = springerHistory(document)
  if (springer) {
    try {
      const result = parseSpringerStatus(html, springer.split('/').at(-1)!)
      history = fromWebsite(result)
      item.title ||= result.title
      item.journal ||= result.journal
      item.manuscriptId ||= result.submissionId
    } catch {
      /* A partially rendered page can still contain the full history. */
    }
  }
  for (const table of document.querySelectorAll('table')) {
    const rows = [...table.querySelectorAll('tr')].filter((row) => row.closest('table') === table)
    const labels = [...(rows[0]?.children ?? [])].map((n) => cleanLabel(n.textContent))
    const statusColumn = labels.findIndex((n) =>
      /^(?:(?:manuscript |submission )?(?:status|event|action)|状态|进度|事件|处理阶段)$/i.test(n)
    )
    if (
      statusColumn < 0 ||
      labels.some((n) => idLabel.test(n)) ||
      !labels.some((n) => /date|时间|日期/i.test(n))
    )
      continue
    const explicit = rows.slice(1).flatMap((row) => {
      if (row.matches('[aria-disabled=true],[data-status=pending]')) return []
      const dated = historyRows(row)
      const name = cleanLabel(row.children[statusColumn]?.textContent)
      return dated.length || !name || row.children.length < 2 ? dated : [{ name, occurredOn: '' }]
    })
    history = combineJournalEvents(explicit, history)
  }
  item.stages = combineJournalEvents(history, item.stages)
  return item.manuscriptId || item.title || item.stages.length ? [item] : []
}

export async function readJournalPage(
  assistant: AssistantService,
  page: PageData,
  signal: AbortSignal
): Promise<JournalReading> {
  const printed = printedManuscripts(page)
  let ai: JournalPaper[] = []
  let notice = ''
  try {
    ai = await recognizePage(assistant, page.text, signal)
  } catch (error) {
    if (signal.aborted) throw error
    notice = error instanceof DomainError ? error.message : 'AI 未返回可用的稿件信息。'
  }
  const papers = combineReadings(printed, ai)
  if (!papers.length)
    throw new DomainError(
      'UNAVAILABLE',
      notice || '未识别到稿件。请打开稿件详情和历史记录后再识别。'
    )
  return {
    papers,
    source: ai.length ? (assistant.journalModel() ?? 'Codex') : '网页记录',
    notice: ai.length ? '' : (notice || 'AI 未找到更多信息。') + ' 已列出网页中可直接读取的内容。'
  }
}
