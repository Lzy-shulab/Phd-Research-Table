import { parseHTML } from 'linkedom'
import { VerificationRequired } from './verification'
import { DomainError } from '../../domain/errors'
import { publisherDay, type HistoryConnection } from '../../domain/submission-history'
import { springerHistory, withSubmissionDate } from './history'

export const springerHosts = new Set([
  'submission.springernature.com',
  'idp.springernature.com',
  'idp.nature.com',
  'idp.springer.com',
  'idp-personal-authenticator.springernature.com'
])
export function isSpringerUrl(value: string) {
  try {
    const u = new URL(value)
    return (
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      !u.port &&
      springerHosts.has(u.hostname)
    )
  } catch {
    return false
  }
}
const clean = (value: string | null | undefined) => (value ?? '').replace(/\s+/g, ' ').trim()
export interface SpringerStatus extends HistoryConnection {
  submissionId: string
  title: string
  journal: string
  description: string
}

// Keep the publisher's headline separate. The last dated event is a fallback
// for a completed manuscript with no active step on its progress bar.
export function parseSpringerStatus(html: string, expectedId: string): SpringerStatus {
  const { document } = parseHTML(html)
  const info = Object.fromEntries(
    [...document.querySelectorAll('dt')].map((dt) => [
      clean(dt.textContent),
      clean(dt.nextElementSibling?.textContent)
    ])
  )
  if (info['Submission ID']?.toLowerCase() !== expectedId.toLowerCase())
    throw new DomainError('VALIDATION', '网站返回的稿件与链接不一致，请检查稿件详情页链接。')
  const step = document
    .querySelector('[data-test="progress-bar-item"][aria-current="step"]')
    ?.cloneNode(true) as HTMLElement | undefined
  step?.querySelectorAll('.u-visually-hidden').forEach((node) => node.remove())
  const description = clean(document.querySelector('[data-current-step-description]')?.textContent)
  // Some final decisions have no active progress-bar step; their headline remains authoritative.
  const submitted = publisherDay(
    info['Date submitted'] ??
      info['Submission date'] ??
      info['Submitted on'] ??
      info['Date received'] ??
      ''
  )
  const history = withSubmissionDate(springerHistory(document), submitted)
  step?.querySelectorAll('time').forEach((node) => node.remove())
  const status = clean(step?.textContent) || description
  const updated = document.querySelector('[data-test="current-status-last-update-date"]')
  const statusDate = publisherDay(updated?.getAttribute('datetime') ?? updated?.textContent ?? '')
  const current =
    status &&
    status.length <= 160 &&
    statusDate &&
    document.querySelector('[data-test="current-status-headline"]')
      ? { status, statusDate }
      : history.length
        ? { status: history.at(-1)!.name, statusDate: history.at(-1)!.occurredOn }
        : null
  if (!current)
    throw new DomainError('UNAVAILABLE', '未能识别网站的当前状态或日期，请打开投稿网站查看。')
  return {
    submissionId: expectedId,
    title: info.Title ?? '',
    journal: info.Journal ?? '',
    ...current,
    description,
    history
  }
}

export interface LoginForm {
  url: string
  body: URLSearchParams
  kind: 'email' | 'password'
}
export function springerLoginForm(html: string, pageUrl: string): LoginForm | null {
  const source = new URL(pageUrl)
  if (source.origin !== 'https://idp-personal-authenticator.springernature.com') return null
  const { document } = parseHTML(html)
  const form =
    document.querySelector('#form-password-submit') ?? document.querySelector('#form-email-submit')
  if (!form) return null
  const kind = form.id === 'form-password-submit' ? 'password' : 'email'
  const url = new URL(form.getAttribute('action') ?? '', pageUrl)
  if (
    form.getAttribute('method')?.toUpperCase() !== 'POST' ||
    url.origin !== source.origin ||
    url.pathname !== (kind === 'password' ? '/gateway/password' : '/gateway')
  )
    throw new DomainError('UNAVAILABLE', '登录页面已变化，请打开投稿网站完成登录。')
  const body = new URLSearchParams()
  for (const input of form.querySelectorAll('input[type="hidden"][name]'))
    body.set(input.getAttribute('name')!, input.getAttribute('value') ?? '')
  return { url: url.href, body, kind }
}

export async function querySpringerStatus(
  request: (url: string, init?: RequestInit) => Promise<Response>,
  url: string,
  credentials: { email: string; password: string }
) {
  const signal = AbortSignal.timeout(60_000)
  const read = async (
    target: string,
    init: RequestInit = {}
  ): Promise<{ url: string; html: string }> => {
    let options = init
    for (let redirects = 0; redirects < 24; redirects++) {
      if (!isSpringerUrl(target))
        throw new VerificationRequired('登录跳转到了新的验证入口，请打开投稿网站完成登录。')
      const response = await request(target, {
        ...options,
        signal,
        credentials: 'include',
        redirect: 'manual',
        cache: 'no-store'
      })
      if (response.status >= 300 && response.status < 400) {
        const next = response.headers.get('location')
        await response.body?.cancel()
        if (!next) throw new DomainError('UNAVAILABLE', '投稿网站返回了无效跳转，请稍后重试。')
        // Do not replay login secrets on a redirect, even within the identity service.
        if ([307, 308].includes(response.status) && options.method === 'POST')
          throw new VerificationRequired()
        target = new URL(next, target).href
        options = {}
        continue
      }
      if ([401, 403, 429].includes(response.status)) throw new VerificationRequired()
      if (!response.ok)
        throw new DomainError(
          'UNAVAILABLE',
          `投稿网站暂时无法响应（${response.status}），请稍后重试。`
        )
      return { url: target, html: await response.text() }
    }
    throw new DomainError('UNAVAILABLE', '投稿网站登录跳转未完成，请稍后重试。')
  }
  let page = await read(url)
  const submitted = new Set<string>()
  for (let step = 0; step < 3; step++) {
    if (
      new URL(page.url).origin === 'https://submission.springernature.com' &&
      new URL(page.url).pathname === new URL(url).pathname
    )
      return parseSpringerStatus(page.html, new URL(url).pathname.split('/').at(-1)!)
    const form = springerLoginForm(page.html, page.url)
    if (!form) throw new VerificationRequired()
    if (submitted.has(form.kind))
      throw new DomainError('FORBIDDEN', '登录未成功，请检查邮箱和密码，或打开投稿网站完成登录。')
    if (!credentials.password)
      throw new VerificationRequired('请填写登录密码，或打开投稿网站完成登录后再次更新。')
    submitted.add(form.kind)
    form.body.set(
      form.kind === 'email' ? 'user_id' : 'passwd',
      form.kind === 'email' ? credentials.email : credentials.password
    )
    page = await read(form.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Origin: new URL(form.url).origin
      },
      body: form.body.toString()
    })
  }
  throw new VerificationRequired()
}
