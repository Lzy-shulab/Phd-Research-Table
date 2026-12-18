import type { BrowserWindow } from 'electron'
import { DomainError } from '../../domain/errors'
import { taylorDashboardUrl } from '../../domain/submission-sync'
import { matchTaylorStatus, type DashboardEntry, type Target } from '../../domain/taylor-history'
import readDashboard from '../../portal/taylor-cards.js?raw'
import { VerificationRequired } from './verification'

export { matchTaylorStatus }

const portal = new URL(taylorDashboardUrl).origin
const identity = 'https://accounts.taylorfrancis.com'

export function isTaylorUrl(value: string) {
  try {
    const url = new URL(value)
    return (
      !url.username &&
      !url.password &&
      url.protocol === 'https:' &&
      [
        portal,
        identity,
        'https://new-api.taylorfrancis.com',
        'https://api.taylorfrancis.com'
      ].includes(url.origin)
    )
  } catch {
    return false
  }
}

// The portal can return an http callback between its two API hosts. Cancel
// that navigation and use the same host/path over TLS, never a cleartext hop.
export function secureTaylorCallback(value: string): string | null {
  try {
    const url = new URL(value)
    if (
      url.protocol !== 'http:' ||
      url.hostname !== 'new-api.taylorfrancis.com' ||
      url.username ||
      url.password ||
      url.port
    )
      return null
    url.protocol = 'https:'
    return url.href
  } catch {
    return null
  }
}

export function guardTaylorNavigation(window: BrowserWindow) {
  let lastUpgrade = 0
  const contents = window.webContents
  contents.on('will-navigate', (event, url) => {
    if (!isTaylorUrl(url)) event.preventDefault()
  })
  contents.on('will-redirect', (event, url, _inPlace, mainFrame) => {
    if (isTaylorUrl(url)) return
    event.preventDefault()
    const secure = mainFrame && secureTaylorCallback(url)
    if (!secure || Date.now() - lastUpgrade < 3000) return
    lastUpgrade = Date.now()
    setImmediate(() => {
      if (!window.isDestroyed()) void window.loadURL(secure).catch(() => {})
    })
  })
}

// Use the publisher's own sign-in page in the submission's isolated session.
// Check the final document again inside the frame before touching either field.
async function signIn(window: BrowserWindow, email: string, password: string) {
  const frame = window.webContents.mainFrame
  const url = new URL(frame.url)
  if (url.origin !== identity || !/^\/identity\/?$/.test(url.pathname)) return false
  return frame.executeJavaScript(`(() => {
    if (location.origin !== ${JSON.stringify(identity)} || !['/identity/', '/identity'].includes(location.pathname)) return false
    const mail = document.getElementById('inputEmail')
    const secret = document.querySelector('input#inputPassword[type="password"]')
    const submit = document.getElementById('loginBtn')
    if (!mail || !secret || !submit || !mail.getClientRects().length || !secret.getClientRects().length ||
        submit.innerText.trim().toLowerCase() !== 'login') return false
    if (secret.form?.hasAttribute('action') && new URL(secret.form.action).origin !== location.origin) return false
    const fill = (field, value) => {
      field.value = value
      field.dispatchEvent(new Event('input', { bubbles: true }))
      field.dispatchEvent(new Event('change', { bubbles: true }))
      field.dispatchEvent(new Event('blur'))
    }
    fill(mail, ${JSON.stringify(email)})
    fill(secret, ${JSON.stringify(password)})
    if (submit.disabled) return false
    submit.click()
    return true
  })()`) as Promise<boolean>
}

async function readCards(window: BrowserWindow, target: Target) {
  const frame = window.webContents.mainFrame
  if (new URL(frame.url).origin !== portal) return null
  const wanted = JSON.stringify(target.manuscriptId.trim().toLowerCase())
  return frame.executeJavaScript(`${readDashboard}(${wanted})`)
    .catch(() => null) as Promise<DashboardEntry[] | null>
}

const pause = () => new Promise((resolve) => setTimeout(resolve, 350))

export async function queryTaylorStatus(
  window: BrowserWindow,
  credentials: { email: string; password: string },
  target: Target
) {
  let unavailable = false
  void window.loadURL(taylorDashboardUrl).catch((error) => {
    // A sign-in redirect cancels the first navigation. A network failure
    // should be reported immediately instead of waiting on an empty page.
    if (error?.code !== 'ERR_ABORTED' && error?.errno !== -3) unavailable = true
  })
  const end = Date.now() + 120_000
  let submittedAt = 0
  let foundAt = 0
  let lastHistorySize = -1
  while (Date.now() < end) {
    await pause()
    if (window.isDestroyed())
      throw new DomainError('UNAVAILABLE', '投稿查询窗口已关闭，请重新查询。')
    if (unavailable)
      throw new DomainError('UNAVAILABLE', '未能连接 Taylor & Francis 投稿后台，请检查网络后重试。')
    const content = window.webContents
    if (content.isLoadingMainFrame()) continue
    const current = content.getURL()
    if (!isTaylorUrl(current)) {
      if (!current || current === 'about:blank') continue
      throw new VerificationRequired(
        '请打开 Taylor & Francis 投稿网站，在官方页面完成登录后再更新。'
      )
    }
    const url = new URL(current)
    const text = (await content
      .executeJavaScript(
        "document.querySelector('.submission-list-item') ? '' : document.body?.innerText?.slice(0,2500) || ''"
      )
      .catch(() => '')) as string
    if (
      /verify you are human|verify your identity|one.time (?:code|password)|verification code|enter your code|complete the security check|just a moment\.\.\./i.test(
        text
      )
    )
      throw new VerificationRequired('Taylor & Francis 需要额外验证，请打开网站完成验证后再更新。')
    if (url.origin === portal) {
      const entries = await readCards(window, target)
      if (entries) {
        if (!foundAt) foundAt = Date.now()
        // The summary and the expanded history can be populated separately.
        const size = entries.reduce((sum, entry) => sum + (entry.history?.length ?? 0), 0)
        if (
          (size === lastHistorySize &&
            size > 0 &&
            entries.some((item) => item.current.length && item.status)) ||
          Date.now() - foundAt > 4500
        )
          return matchTaylorStatus(entries, target)
        lastHistorySize = size
      }
      if (/no submissions|you (?:have not|haven't) (?:made|created|submitted)/i.test(text))
        throw new DomainError('NOT_FOUND', '该 Taylor & Francis 投稿账号下暂无稿件。')
      continue
    }
    if (url.origin !== identity) continue
    if (submittedAt) {
      if (
        /incorrect (?:password|email)|invalid (?:email|password|credentials)|login failed|password is incorrect/i.test(
          text
        )
      )
        throw new DomainError(
          'FORBIDDEN',
          'Taylor & Francis 登录失败，请检查投稿系统的邮箱和密码。'
        )
      if (Date.now() - submittedAt > 30_000)
        throw new VerificationRequired('请打开 Taylor & Francis 投稿网站确认登录结果，再更新状态。')
      continue
    }
    if (!/login to continue/i.test(text)) continue
    if (!credentials.password)
      throw new VerificationRequired('请打开 Taylor & Francis 投稿网站登录后再更新。')
    const sent = await signIn(window, credentials.email, credentials.password).catch(() => false)
    if (!sent) throw new VerificationRequired('请在 Taylor & Francis 官方页面完成登录后再更新。')
    submittedAt = Date.now()
  }
  throw new VerificationRequired('投稿后台加载超时，请打开 Taylor & Francis 网站查看后重试。')
}
