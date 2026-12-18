import type { BrowserWindow, WebFrameMain } from 'electron'
import { parseHTML } from 'linkedom'
import { DomainError } from '../../domain/errors'
import {
  datedHistory,
  publisherDay as editorialDate,
  type HistoryStage
} from '../../domain/submission-history'
import { historyRows, withSubmissionDate } from './history'
import { combineJournalEvents } from '../../domain/journal-reading'
import type { RemoteSubmissionState } from '../../domain/submission-sync'
import { VerificationRequired } from './verification'

export { editorialDate }

export const editorialLoginUrl =
  'https://id.editorialmanager.com?journalAcronym=pr&redirectUrl=https://www.editorialmanager.com/pr/RequiredRegistrationQuestions.aspx&embedded=true&provider=ELSEVIER'
export function isEditorialUrl(value: string) {
  try {
    const u = new URL(value)
    return (
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      !u.port &&
      ['www.editorialmanager.com', 'id.editorialmanager.com', 'id.elsevier.com'].includes(
        u.hostname
      )
    )
  } catch {
    return false
  }
}
const clean = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim()
function editorialDetails(html: string, manuscriptId: string) {
  const { document } = parseHTML(html)
  const text = clean(document.body?.textContent ?? document.documentElement?.textContent)
  if (!text.toLowerCase().includes(manuscriptId.trim().toLowerCase())) return []
  const entries: HistoryStage[] = []
  for (const table of document.querySelectorAll('table')) {
    const headings = [...table.querySelectorAll('tr:first-child th,tr:first-child td')].map((n) =>
      clean(n.textContent)
    )
    if (headings.some((n) => /^(?:manuscript|submission) (?:number|id)$/i.test(n))) continue
    if (
      headings.some((n) => /^(?:status|event|description|action)$/i.test(n)) &&
      headings.some((n) => /date/i.test(n))
    )
      entries.push(...historyRows(table))
  }
  return datedHistory(entries)
}

function editorialEntry(
  html: string,
  manuscriptId: string
): { state: RemoteSubmissionState; href?: string } | null {
  const { document } = parseHTML(html)
  const target = clean(manuscriptId).toLowerCase()
  for (const table of document.querySelectorAll('table')) {
    const rows = [...table.querySelectorAll('tr')].filter((row) => row.closest('table') === table)
    const cells = (row: Element) =>
      [...row.children].filter((c) => c.tagName === 'TH' || c.tagName === 'TD')
    const header = rows.find((row) =>
      cells(row).some((cell) => /^current status$/i.test(clean(cell.textContent)))
    )
    if (!header) continue
    const labels = cells(header).map((cell) => clean(cell.textContent).toLowerCase())
    const numberIndex = labels.findIndex((label) =>
      /^(manuscript|submission) (number|id)$/.test(label)
    )
    const statusIndex = labels.indexOf('current status'),
      dateIndex = labels.indexOf('status date')
    if (numberIndex < 0 || dateIndex < 0) continue
    for (const row of rows) {
      const values = cells(row).map((cell) => clean(cell.textContent))
      if (values[numberIndex]?.toLowerCase() !== target) continue
      const status = values[statusIndex],
        statusDate = editorialDate(values[dateIndex] ?? '')
      if (!status || status.length > 160 || !statusDate)
        throw new DomainError(
          'UNAVAILABLE',
          '找到了稿件，但未能读取当前状态或状态日期，请打开网站查看。'
        )
      const submittedIndex = labels.findIndex((s) =>
        /^(?:initial date submitted|original date submitted|date submitted|submission date|initial submission date)$/i.test(
          s
        )
      )
      const submitted = editorialDate(values[submittedIndex] ?? '')
      const trigger = [...row.querySelectorAll('a,button')].find((a) =>
        /^(?:view )?(?:(?:submission|manuscript) )?(?:status )?history$/i.test(
          clean(a.textContent) || clean(a.getAttribute('title'))
        )
      )
      const href = trigger?.getAttribute('href') ?? ''
      const targetId =
        trigger?.getAttribute('aria-controls') ?? (href.startsWith('#') ? href.slice(1) : '')
      const details =
        (targetId && document.getElementById(targetId)) ||
        row.querySelector('details,[data-status-history]') ||
        [...document.querySelectorAll('[data-manuscript-id]')].find(
          (el) => clean(el.getAttribute('data-manuscript-id')).toLowerCase() === target
        )
      const history = withSubmissionDate(details ? historyRows(details) : [], submitted)
      return { state: { status, statusDate, ...(history.length ? { history } : {}) }, href }
    }
  }
  return null
}

export function parseEditorialStatus(html: string, manuscriptId: string) {
  return editorialEntry(html, manuscriptId)?.state ?? null
}

async function withEditorialDetails(
  entry: NonNullable<ReturnType<typeof editorialEntry>>,
  page: string,
  window: BrowserWindow,
  manuscriptId: string
) {
  const { href, state } = entry
  if (!href || href.startsWith('#')) return state
  try {
    // Follow only a publisher-provided, read-only history link on this row.
    const url = new URL(href, page)
    if (
      !isEditorialUrl(url.href) ||
      url.origin !== new URL(page).origin ||
      !url.pathname.startsWith('/pr/')
    )
      return state
    const response = await window.webContents.session.fetch(url.href, {
      method: 'GET',
      credentials: 'include',
      redirect: 'error',
      signal: AbortSignal.timeout(9000)
    })
    if (!response.ok) return state
    const extra = editorialDetails(await response.text(), manuscriptId)
    if (extra.length)
      return { ...state, history: combineJournalEvents(extra, state.history ?? []) }
  } catch {
    /* The author list can still provide the submission and status dates. */
  }
  return state
}

type Page = { frame: WebFrameMain; url: string; html: string }
async function pages(window: BrowserWindow): Promise<Page[]> {
  const result: Page[] = []
  for (const frame of window.webContents.mainFrame.framesInSubtree) {
    try {
      const url = frame.url
      if (isEditorialUrl(url))
        result.push({
          frame,
          url,
          html: (await frame.executeJavaScript('document.documentElement.outerHTML')) as string
        })
    } catch {
      /* A navigating frame is read on the next pass. */
    }
  }
  return result
}

export async function queryEditorialStatus(
  window: BrowserWindow,
  url: string,
  credentials: { email: string; password: string },
  manuscriptId: string
) {
  if (!manuscriptId.trim())
    throw new DomainError('VALIDATION', '请先在投稿记录中填写 Editorial Manager 稿号。')
  void window.loadURL(url).catch(() => {})
  const end = Date.now() + 90_000,
    submitted = new Set<string>(),
    folders = new Set<string>()
  let signingIn = false,
    menuUrl = '',
    lastNavigation = Date.now(),
    lastSubmit = 0
  while (Date.now() < end) {
    if (window.isDestroyed())
      throw new DomainError('UNAVAILABLE', '投稿查询窗口已关闭，请重新更新。')
    if (window.webContents.isLoading()) {
      await new Promise((r) => setTimeout(r, 300))
      continue
    }
    const snapshots = await pages(window)
    let navigated = false
    for (const page of snapshots) {
      const { document } = parseHTML(page.html)
      const text = clean(document.body?.textContent)
      if (
        /sorry, you have been blocked|verify you are human|complete the security check/i.test(text)
      )
        throw new VerificationRequired('Elsevier 要求浏览器验证，请打开投稿网站完成验证后再更新。')
      if (new URL(page.url).hostname === 'www.editorialmanager.com') {
        const entry = editorialEntry(page.html, manuscriptId)
        if (entry) return withEditorialDetails(entry, page.url, window, manuscriptId)
        const links = [...document.querySelectorAll('a')].filter((a) =>
          /^(Submissions Being Processed|Revisions Being Processed|Submissions Needing Revision|Submissions With a Decision|Completed Submissions)\s*(\(\d+\))?$/i.test(
            clean(a.textContent)
          )
        )
        if (links.length) {
          menuUrl = page.url
          const next = links.find(
            (a) => !folders.has(clean(a.textContent)) && !/\(0\)$/.test(clean(a.textContent))
          )
          if (!next)
            throw new DomainError(
              'NOT_FOUND',
              '已登录，但未在作者目录找到此稿号，请核对投稿记录中的稿号与账号。'
            )
          const label = clean(next.textContent)
          folders.add(label)
          await page.frame
            .executeJavaScript(
              `(() => { const a = [...document.querySelectorAll('a')].find(a => a.textContent.replace(/\\s+/g,' ').trim() === ${JSON.stringify(label)}); if (a) a.click(); })()`
            )
            .catch(() => {})
          lastNavigation = Date.now()
          navigated = true
          break
        }
        if (/Current Status/.test(text) && menuUrl && Date.now() - lastNavigation > 1500) {
          void window.loadURL(menuUrl).catch(() => {})
          lastNavigation = Date.now()
          navigated = true
          break
        }
        if (!signingIn && document.querySelector('form[name="loginForm"]')) {
          signingIn = true
          void window.loadURL(editorialLoginUrl).catch(() => {})
          lastNavigation = Date.now()
          navigated = true
          break
        }
      }
      if (new URL(page.url).hostname !== 'id.elsevier.com') continue
      const form = document.querySelector('form[name="elsForm"]')
      const email = form?.querySelector('input[name="pf.username"]'),
        password = form?.querySelector('input[type="password"]')
      const field = password ? 'password' : email ? 'email' : null
      if (!field) continue
      if (submitted.has(field)) {
        if (
          Date.now() - lastSubmit > 8000 &&
          /incorrect|invalid|not recognised|not recognized|does not match|密码错误|密码不正确|无效/i.test(
            text
          )
        )
          throw new DomainError('FORBIDDEN', 'Elsevier 登录未成功，请检查邮箱和密码后重试。')
        continue
      }
      if (!credentials.password)
        throw new VerificationRequired('请填写 Elsevier 密码，或打开投稿网站登录后再更新。')
      const selector = password
        ? 'form[name="elsForm"] input[type="password"]'
        : 'form[name="elsForm"] input[name="pf.username"]'
      const clicked = (await page.frame
        .executeJavaScript(
          `(() => {
        const input = document.querySelector(${JSON.stringify(selector)}), button = document.querySelector('#bdd-elsPrimaryBtn');
        if (!input || !button || !/^(continue|sign in|log in|继续|登录|登入)$/i.test(button.textContent.trim())) return false;
        input.value = ${JSON.stringify(password ? credentials.password : credentials.email)};
        input.dispatchEvent(new Event('input', {bubbles:true})); input.dispatchEvent(new Event('change', {bubbles:true}));
        if (button.disabled) return false;
        button.click(); return true;
      })()`
        )
        .catch(() => true)) as boolean
      if (clicked) {
        submitted.add(field)
        lastSubmit = Date.now()
        lastNavigation = Date.now()
        navigated = true
        break
      }
    }
    await new Promise((r) => setTimeout(r, navigated ? 300 : 500))
  }
  throw new VerificationRequired('登录或稿件查询尚未完成，请打开投稿网站完成登录后再更新。')
}
