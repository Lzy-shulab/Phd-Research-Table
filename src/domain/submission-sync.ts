import { z } from 'zod'
export type { HistoryConnection as RemoteSubmissionState } from './submission-history'

export const editorialManagerPrUrl = 'https://www.editorialmanager.com/pr/Default.aspx'
export function editorialSubmissionUrl(value: string): string | null {
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' && url.hostname === 'www.editorialmanager.com' && !url.username && !url.password && !url.port && /^\/pr(?:\/|$)/i.test(url.pathname)
      ? editorialManagerPrUrl : null
  } catch { return null }
}
export const taylorDashboardUrl = 'https://rp.tandfonline.com/dashboard/?routeType=default'
export const isTaylorJournal = (journal: string) =>
  /^giscience\s*(?:&|and)\s*remote\s*sensing$/i.test(journal.trim())

// The publisher shares a dashboard across journals. Never retain a tracking
// query, transient login state, or a user-supplied redirect in the connection.
export function taylorSubmissionUrl(value: string): string | null {
  try {
    const url = new URL(value.trim())
    return url.protocol === 'https:' && url.hostname === 'rp.tandfonline.com' && !url.username && !url.password && !url.port &&
      /^\/(?:dashboard\/?)?$/i.test(url.pathname) ? taylorDashboardUrl : null
  } catch { return null }
}

export function submissionProvider(url: string) {
  if (taylorSubmissionUrl(url)) return 'taylor-francis' as const
  if (editorialSubmissionUrl(url)) return 'editorial-manager' as const
  return springerSubmissionUrl(url) ? 'springer' as const : null
}


export function springerSubmissionUrl(value: string): string | null {
  try {
    let url = new URL(value.trim())
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return null
    if (url.hostname === 'idp-personal-authenticator.springernature.com' && url.pathname === '/gateway') {
      url = new URL(url.searchParams.get('target_redirect_uri') ?? '')
    }
    if (url.protocol !== 'https:' || url.hostname !== 'submission.springernature.com' || url.username || url.password || url.port) return null
    const match = /^\/submission-details\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/?$/i.exec(url.pathname)
    return match ? `https://submission.springernature.com/submission-details/${match[1]!.toLowerCase()}` : null
  } catch { return null }
}

export const submissionConnectionSchema = z.object({
  url: z.string().max(4000).transform((value, context) => {
    const url = springerSubmissionUrl(value) ?? editorialSubmissionUrl(value) ?? taylorSubmissionUrl(value)
    if (!url) { context.addIssue({ code: 'custom', message: '请填写 Taylor & Francis 投稿后台、Springer Nature 稿件详情页或 Pattern Recognition 的 Editorial Manager 网址。' }); return z.NEVER }
    return url
  }),
  email: z.email('请输入有效的登录邮箱。').max(320),
  password: z.string().max(512).optional()
}).strict()
