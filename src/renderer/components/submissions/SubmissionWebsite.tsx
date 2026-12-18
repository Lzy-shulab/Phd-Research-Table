import { useState } from 'react'
import { Globe2, KeyRound, RefreshCw, Sparkles } from 'lucide-react'
import { createPortal } from 'react-dom'
import type { Submission } from '../../../shared/types'
import {
  editorialManagerPrUrl,
  isTaylorJournal,
  submissionConnectionSchema,
  submissionProvider,
  taylorDashboardUrl
} from '../../../domain/submission-sync'
import { Dialog } from '../ui/dialog'
import { SegmentedControl } from '../ui/SegmentedControl'
import { WidgetSheet } from '../../widget/WidgetSheet'

const providers = {
  'taylor-francis': 'Taylor & Francis',
  springer: 'Springer Nature',
  'editorial-manager': 'Editorial Manager'
} as const
type Provider = keyof typeof providers

function suggestedUrl(journal: string) {
  if (/^pattern recognition$/i.test(journal.trim())) return editorialManagerPrUrl
  if (isTaylorJournal(journal)) return taylorDashboardUrl
  return ''
}

function unwrap<T>(result: import('../../../shared/types').Result<T>) {
  if (!result.ok) throw new Error(result.error.message)
  return result.data
}

export function SubmissionWebsite({
  submission,
  reload,
  compact = false
}: {
  submission: Submission
  reload: () => Promise<void>
  compact?: boolean
}) {
  const [editing, setEditing] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const connection = submission.connection
  const site = connection && submissionProvider(connection.url)
  const checking = busy || connection?.state === 'checking'
  const refresh = async () => {
    if (checking) return
    setBusy(true)
    setError('')
    try {
      unwrap(await window.workbench.refreshSubmissionStatus(submission.id))
    } catch (e) {
      setError(e instanceof Error ? e.message : '查询失败，请重试。')
    } finally {
      await reload()
      setBusy(false)
    }
  }
  const openWebsite = async () => {
    try {
      unwrap(await window.workbench.openSubmissionWebsite(submission.id))
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : '投稿网站未能打开。')
    }
  }
  const recognize = async () => {
    setBusy(true)
    setError('')
    try {
      const result = unwrap(await window.workbench.recognizeSubmission(submission.id))
      if (result) await reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : '网页识别未完成。')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className={`submission-website ${compact ? 'is-compact' : ''}`} aria-busy={checking}>
      {connection?.remoteStatus && (site || connection.pageReader) && (
        <div className="submission-remote" data-provider={site}>
          <Globe2 size={16} aria-hidden="true" />
          <span>{site ? providers[site] : new URL(connection.url).hostname}</span>
          <strong>{connection.remoteStatus}</strong>
          {connection.remoteStatusDate && (
            <time dateTime={connection.remoteStatusDate}>{connection.remoteStatusDate}</time>
          )}
        </div>
      )}
      <div className="submission-website-actions">
        {!compact && (
          <button
            type="button"
            disabled={checking}
            onClick={() => void recognize()}
            title="识别网页并补入本篇稿件的进度"
          >
            <Sparkles size={15} aria-hidden />
            {busy && !connection ? '正在识别…' : '识别网页'}
          </button>
        )}
        {connection && (
          <button
            className="submission-website-primary"
            disabled={checking}
            onClick={() => void refresh()}
            aria-label={`查询网站状态：${submission.title}`}
          >
            <RefreshCw size={14} aria-hidden="true" />
            {checking ? '读取历史…' : '同步期刊'}
          </button>
        )}
        <button
          disabled={checking}
          onClick={() => {
            setEditing(true)
            setError('')
          }}
        >
          {!connection && <Globe2 size={15} aria-hidden="true" />}
          {connection ? '网站设置' : '连接投稿网站'}
        </button>
        {connection && <button onClick={() => void openWebsite()}>打开网站</button>}
      </div>
      {connection && (
        <p className="submission-website-checked">
          {checking ? (
            '正在查询投稿网站…'
          ) : connection.lastCheckedAt ? (
            <>
              最近查询{' '}
              <time dateTime={connection.lastCheckedAt}>
                {new Date(connection.lastCheckedAt).toLocaleString('zh-CN', {
                  month: '2-digit',
                  day: '2-digit',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: false
                })}
              </time>
            </>
          ) : (
            '尚未查询网站'
          )}
          {!checking && connection.state === 'success' && <span> · {connection.message}</span>}
        </p>
      )}
      {(error || connection?.state === 'error' || connection?.state === 'verification') && (
        <p className="submission-website-error" role="alert">
          {error || connection?.message}
        </p>
      )}
      {editing && (
        <SubmissionWebsiteSettings
          submission={submission}
          compact={compact}
          close={() => setEditing(false)}
          reload={reload}
        />
      )}
    </div>
  )
}

function SubmissionWebsiteSettings({
  submission,
  compact,
  close,
  reload
}: {
  submission: Submission
  compact: boolean
  close: () => void
  reload: () => Promise<void>
}) {
  const connection = submission.connection
  const [url, setUrl] = useState(connection?.url ?? suggestedUrl(submission.journal))
  const [email, setEmail] = useState(connection?.email ?? '')
  const [provider, setProvider] = useState<Provider>(() => submissionProvider(url) ?? 'springer')
  const editorial = provider === 'editorial-manager'
  const taylor = provider === 'taylor-francis'
  const [password, setPassword] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const keepPassword =
    connection?.hasPassword &&
    connection.email === email.trim() &&
    submissionProvider(connection.url) === provider
  const changeUrl = (next: string, source = submissionProvider(next)) => {
    if (source && source !== provider) {
      setProvider(source)
      setPassword('')
    }
    setUrl(next)
    setError('')
  }
  const [querying, setQuerying] = useState(false)
  const requestClose = () => {
    if (!busy || querying) close()
  }
  const content = (
    <form
      className="submission-website-form"
      onSubmit={async (event) => {
        event.preventDefault()
        if (busy) return
        const parsed = submissionConnectionSchema.safeParse({
          url: url.trim(),
          email: email.trim(),
          password: password || undefined
        })
        if (!parsed.success) {
          setError(parsed.error.issues[0]?.message ?? '请检查填写内容。')
          return
        }
        setBusy(true)
        setError('')
        try {
          unwrap(await window.workbench.saveSubmissionConnection(submission.id, parsed.data))
          setPassword('')
          setQuerying(true)
          unwrap(await window.workbench.refreshSubmissionStatus(submission.id))
          await reload()
          close()
        } catch (e) {
          setError(e instanceof Error ? e.message : '设置未能保存，请重试。')
          await reload()
        } finally {
          setBusy(false)
          setQuerying(false)
        }
      }}
    >
      <div className="submission-website-fields">
        <div className="submission-website-title">
          <Globe2 size={19} aria-hidden="true" />
          {submission.journal}
        </div>
        {connection?.pageReader ? (
          <div className="journal-linked">
            <strong>网页识别</strong>
            <p>{new URL(connection.url).hostname}</p>
            <p>
              同步时将打开已保存的稿件页，使用官网登录会话读取完整进度。如需切换页面，可在工作台点「识别网页」。
            </p>
          </div>
        ) : (
          <>
            <SegmentedControl className="submission-providers" label="投稿平台" value={provider}>
              {(Object.keys(providers) as Provider[]).map((key) => (
                <button
                  type="button"
                  key={key}
                  disabled={busy}
                  aria-pressed={provider === key}
                  onClick={() => {
                    if (key !== provider)
                      changeUrl(
                        key === 'taylor-francis'
                          ? taylorDashboardUrl
                          : key === 'editorial-manager'
                            ? editorialManagerPrUrl
                            : '',
                        key
                      )
                  }}
                >
                  {providers[key]}
                </button>
              ))}
            </SegmentedControl>
            <label>
              投稿网站链接
              <input
                type="url"
                aria-label="稿件详情页链接"
                required
                maxLength={4000}
                value={url}
                disabled={busy}
                onChange={(e) => changeUrl(e.target.value)}
                onBlur={() => {
                  if (submissionProvider(url) === 'taylor-francis') setUrl(taylorDashboardUrl)
                }}
                placeholder="粘贴稿件详情页或投稿后台链接"
              />
            </label>
            {taylor && (
              <p className="submission-website-help">
                {submission.manuscriptId
                  ? `将核对稿号 ${submission.manuscriptId}、标题和期刊。`
                  : '未填稿号时，仅匹配标题和期刊都相同的唯一稿件。'}
              </p>
            )}
            {editorial && (
              <p className="submission-website-help">
                使用 Elsevier 账号登录，按稿号 {submission.manuscriptId || '（尚未填写）'} 查询。
              </p>
            )}
            <label>
              {editorial ? 'Elsevier 登录邮箱' : taylor ? 'Submission Portal 登录邮箱' : '登录邮箱'}
              <input
                type="email"
                aria-label="投稿网站登录邮箱"
                required
                autoComplete="username"
                maxLength={320}
                value={email}
                disabled={busy}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label>
              密码
              <input
                type="password"
                aria-label="投稿网站密码"
                autoComplete="current-password"
                maxLength={512}
                value={password}
                disabled={busy}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={
                  keepPassword ? '已保存，留空保留原密码' : '填写后可自动登录，留空可在官网登录'
                }
              />
            </label>
            <p className="submission-website-help submission-privacy">
              <KeyRound size={15} aria-hidden="true" />
              密码仅保存在这台电脑。查询会补入期刊列出的全部带日期进度，保留手动改动。开启手机同步后也可从手机发起查询。
            </p>
          </>
        )}
        {error && (
          <p className="submission-website-error" role="alert">
            {error}
          </p>
        )}
      </div>
      <div className="submission-website-form-actions">
        {connection && (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true)
              setError('')
              try {
                unwrap(await window.workbench.disconnectSubmissionWebsite(submission.id))
                await reload()
                close()
              } catch (e) {
                setError(e instanceof Error ? e.message : '未能取消连接。')
              } finally {
                setBusy(false)
              }
            }}
          >
            取消连接
          </button>
        )}
        {connection && (
          <button
            type="button"
            disabled={busy}
            onClick={async () => {
              try {
                unwrap(await window.workbench.openSubmissionWebsite(submission.id))
              } catch (e) {
                setError(e instanceof Error ? e.message : '网站未能打开。')
              }
            }}
          >
            打开网站
          </button>
        )}
        {querying && (
          <button type="button" onClick={close}>
            后台查询
          </button>
        )}
        {!connection?.pageReader && (
          <button className="submission-website-primary" disabled={busy} type="submit">
            {querying ? '正在查询…' : busy ? '正在保存…' : '保存并查询'}
          </button>
        )}
      </div>
    </form>
  )
  return compact ? (
    createPortal(
      <div data-keep-awake="true">
        <WidgetSheet
          locked={busy && !querying}
          page="submission-website"
          title="投稿网站设置"
          close={requestClose}
          back={requestClose}
          backLabel="返回论文投稿"
        >
          {content}
        </WidgetSheet>
      </div>,
      document.querySelector('.desktop-route')!
    )
  ) : (
    <Dialog
      open
      title="投稿网站设置"
      className="submission-website-dialog"
      onOpenChange={(open) => {
        if (!open) requestClose()
      }}
    >
      {content}
    </Dialog>
  )
}
