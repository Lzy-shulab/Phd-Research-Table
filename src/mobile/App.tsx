import { useContext, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { App as NativeApp } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'
import {
  CalendarDots,
  Clock,
  ChatCircleDots,
  PaperPlaneTilt,
  Gauge,
  Wallet,
  Cloud,
  CloudSlash,
  ArrowsClockwise,
  SignOut,
  CheckCircle
} from '@phosphor-icons/react'
import { mobile } from './controller'
import { CompactCompanion } from '../interface/CompactCompanion'
import { CompanionChat } from '../interface/use-companion-chat'
import { XiaoyanChat } from './XiaoyanChat'
import { AllowancePage } from './AllowancePage'
import { TaskPage } from './TaskPage'
import { CheckinPage } from './CheckinPage'
import { ResourcePage } from './MonitorPages'
import { SubmissionsPage } from './SubmissionsPage'
import { rows, Editor, ErrorMessage, stamp, Version } from './ui'
import { kindLabels, type SyncStatus, type SyncPayload } from '../shared/cloud-sync'

const pages = [
  { id: 'tasks', label: '日程', title: '研究日程', icon: CalendarDots },
  { id: 'checkin', label: '打卡', title: '研究打卡', icon: Clock },
  { id: 'allowance', label: '津贴', title: '津贴', icon: Wallet },
  { id: 'submissions', label: '投稿', title: '论文投稿', icon: PaperPlaneTilt },
  { id: 'resources', label: '资源', title: '资源监控', icon: Gauge }
] as const
type Page = (typeof pages)[number]['id']
export function MobileApp() {
  const { ready, status, records } = useSyncExternalStore(mobile.subscribe, mobile.getSnapshot)
  const [page, setPage] = useState<Page>('tasks'),
    [account, setAccount] = useState(false)
  const [direction, setDirection] = useState<'next' | 'previous'>('next')
  const [research, setResearch] = useState(false)
  const [codex, setCodex] = useState(false)
  const [chatOpen, setChatOpen] = useState(false)
  const [thinking, setThinking] = useState(false)
  const [visited, setVisited] = useState<Set<Page>>(() => new Set(['tasks']))
  const origin = useRef<{ x: number; y: number } | null>(null)
  const scroll = useRef<HTMLDivElement>(null)
  const choose = (next: Page) => {
    if (next === page) return
    setDirection(
      pages.findIndex((t) => t.id === next) > pages.findIndex((t) => t.id === page)
        ? 'next'
        : 'previous'
    )
    setVisited((old) => (old.has(next) ? old : new Set([...old, next])))
    setPage(next)
  }
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    const listener = NativeApp.addListener('backButton', () => {
      if (chatOpen) setChatOpen(false)
      else if (document.querySelector('[role=dialog]'))
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
      else if (page !== 'tasks') {
        setDirection('previous')
        setPage('tasks')
      } else void NativeApp.minimizeApp()
    })
    return () => {
      void listener.then((handle) => handle.remove())
    }
  }, [page, chatOpen])
  useEffect(() => {
    scroll.current?.scrollTo(0, 0)
  }, [page, research, codex])
  if (!ready)
    return (
      <main className="startup">
        <CompactCompanion />
        <p>正在读取本机记录…</p>
      </main>
    )
  if (!status.userId) return <Login />
  const { title } = pages.find((item) => item.id === page)!
  const hasIssue = Boolean(status.error || status.conflicts.length)
  return (
    <CompanionChat.Provider value={() => setChatOpen(true)}>
      <div
        className="mobile-shell"
        data-page={page}
        data-direction={direction}
        onTouchStart={(e) => {
          const t = e.touches[0]
          origin.current =
            !t ||
            e.touches.length !== 1 ||
            (e.target as Element).closest(
              'input,select,textarea,[role=dialog],.date-grid,.compact-companion,.focus-stack'
            )
              ? null
              : { x: t.clientX, y: t.clientY }
        }}
        onTouchCancel={() => {
          origin.current = null
        }}
        onTouchEnd={(e) => {
          const start = origin.current,
            t = e.changedTouches[0]
          origin.current = null
          if (!start || !t || e.touches.length) return
          const dx = t.clientX - start.x,
            dy = t.clientY - start.y
          if (Math.abs(dx) < 54 || Math.abs(dx) < Math.abs(dy) * 1.65) return
          // Traverse a split page before leaving it. At the outer edge the same
          // gesture continues to the adjacent page in the bottom navigation.
          if (page === 'resources' && codex !== dx < 0) {
            setCodex(dx < 0)
            return
          }
          if (page === 'allowance' && research !== dx < 0) {
            setResearch(dx < 0)
            return
          }
          const next = pages[pages.findIndex((tab) => tab.id === page) + (dx < 0 ? 1 : -1)]
          if (next) choose(next.id)
        }}
      >
        <div className="mobile-scroll" ref={scroll}>
          <header className="app-header">
            <div>
              <h1>{title}</h1>
              <p className="sync-time" role="status">
                {status.busy
                  ? '正在更新…'
                  : status.pending
                    ? `${status.pending} 条修改待上传`
                    : status.lastSyncedAt
                      ? '更新于 ' + stamp(status.lastSyncedAt)
                      : '点更新获取电脑记录'}
              </p>
            </div>
            <CompactCompanion key={page} mood={thinking ? 'stars' : 'curious'} />
            <div className="header-actions">
              <button
                className={`update-button ${status.busy ? 'syncing' : ''}`}
                disabled={status.busy}
                onClick={() => void mobile.sync()}
              >
                <ArrowsClockwise size={19} weight="bold" />
                更新
              </button>
              <button
                className={`icon-button ${hasIssue ? 'text-warning' : ''}`}
                aria-label="同步与账号"
                onClick={() => setAccount(true)}
              >
                {hasIssue ? <CloudSlash size={24} /> : <Cloud size={24} />}
              </button>
            </div>
          </header>
          {hasIssue && (
            <button className="sync-banner" onClick={() => setAccount(true)}>
              {status.conflicts.length
                ? `${status.conflicts.length} 条记录需要处理同步冲突`
                : status.error}
            </button>
          )}
          <main key={status.userId} aria-label={title + '页面'}>
            {pages
              .filter((tab) => visited.has(tab.id))
              .map((tab) => (
                <div
                  className="page-content"
                  key={tab.id}
                  hidden={tab.id !== page}
                  data-panel={tab.id}
                >
                  {tab.id === 'tasks' && (
                    <TaskPage
                      tasks={rows(records, 'task')}
                      projects={rows(records, 'project')}
                      english={rows(records, 'english')[0] ?? null}
                    />
                  )}
                  {tab.id === 'checkin' && (
                    <CheckinPage
                      entries={rows(records, 'checkin')}
                      absences={rows(records, 'absence')}
                    />
                  )}
                  {tab.id === 'allowance' && (
                    <AllowancePage
                      userId={status.userId!}
                      stipends={rows(records, 'stipend')}
                      research={research}
                      setResearch={setResearch}
                    />
                  )}
                  {tab.id === 'submissions' && (
                    <SubmissionsPage entries={rows(records, 'submission')} tasks={rows(records, 'task')} />
                  )}
                  {tab.id === 'resources' && (
                    <ResourcePage
                      showCodex={codex}
                      setCodex={setCodex}
                      gpu={rows(records, 'gpu')[0]}
                      codex={rows(records, 'codex')[0]}
                    />
                  )}
                </div>
              ))}
          </main>
        </div>
        <nav className="bottom-nav" aria-label="科研便签功能">
          <span
            aria-hidden="true"
            className="nav-lens"
            style={{
              transform: `translateX(calc((100% + 3px) * ${pages.findIndex((tab) => tab.id === page)}))`
            }}
          >
            <i key={page} className="glide-spark" />
          </span>
          {pages.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              aria-current={page === id ? 'page' : undefined}
              onClick={() => choose(id)}
            >
              <Icon size={23} weight={page === id ? 'fill' : 'regular'} aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </nav>
        {account && <Account status={status} records={records} close={() => setAccount(false)} />}
      </div>
      <XiaoyanChat
        key={status.userId}
        open={chatOpen}
        close={() => setChatOpen(false)}
        tasks={rows(records, 'task')}
        onBusy={setThinking}
      />
    </CompanionChat.Provider>
  )
}

function Login({ close }: { close?: () => void }) {
  const [email, setEmail] = useState(''),
    [password, setPassword] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const signIn = async () => {
    setBusy(true)
    setError('')
    try {
      await mobile.login(email, password)
      setPassword('')
      close?.()
    } catch (failure) {
      setError((failure as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <main className="login-page">
      {!close && <CompactCompanion />}
      <h1>科研便签</h1>
      <p>把研究日程带在身边。</p>
      <form
        className="edit-form"
        onSubmit={(e) => {
          e.preventDefault()
          void signIn()
        }}
      >
        <label>
          同步账号邮箱
          <input
            type="email"
            autoComplete="username"
            inputMode="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="name@example.com"
          />
        </label>
        <label>
          密码
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        <ErrorMessage error={error} />
        <button className="button primary full" disabled={busy} type="submit">
          {busy ? '正在登录…' : '登录'}
        </button>
      </form>
      <p className="login-help">
        使用与你的电脑相同的同步账号。首次使用，请先在 Supabase 的 Authentication → Users
        中创建并确认用户。
      </p>
    </main>
  )
}
function Account({
  status,
  records,
  close
}: {
  status: SyncStatus
  records: Record<string, SyncPayload>
  close: () => void
}) {
  const openChat = useContext(CompanionChat)
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [relogin, setRelogin] = useState(false)
  const act = async (action: () => Promise<unknown>) => {
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (failure) {
      setError((failure as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Editor title="同步与账号" close={close}>
      {relogin ? (
        <Login close={() => setRelogin(false)} />
      ) : (
        <>
          <div className="account-summary">
            <Cloud size={30} />
            <strong>{status.email}</strong>
            <p>
              {status.lastSyncedAt
                ? `上次更新 ${stamp(status.lastSyncedAt)}`
                : '点击更新获取电脑记录'}
            </p>
            <p>
              {status.pending
                ? `${status.pending} 条修改待上传`
                : status.lastSyncedAt
                  ? '本机修改已同步'
                  : '没有待上传的修改'}
            </p>
            <p>
              本机科研津贴 {rows(records, 'stipend').length} 笔 · 论文投稿{' '}
              {rows(records, 'submission').length} 篇
            </p>
          </div>
          <ErrorMessage error={error || status.error || ''} />
          <div className="actions">
            <button
              className="button primary"
              disabled={busy || status.busy}
              onClick={() => void act(() => mobile.sync())}
            >
              <ArrowsClockwise size={20} />
              {status.busy ? '正在更新…' : '立即更新'}
            </button>
            <button
              className="button secondary"
              disabled={busy || status.busy}
              onClick={() => setRelogin(true)}
            >
              重新登录
            </button>
          </div>
          {status.conflicts.map((conflict) => (
            <section className="sync-conflict" key={conflict.key}>
              <h3>
                {kindLabels[conflict.kind]}：{conflict.label}
              </h3>
              <p>{conflict.reason ?? '两台设备修改了同一内容，请选择要保留的版本。'}</p>
              <div className="conflict-versions">
                <div>
                  <h4>本机</h4>
                  <Version
                    value={conflict.local}
                    other={conflict.remote.payload}
                    records={records}
                  />
                </div>
                <div>
                  <h4>云端</h4>
                  <Version
                    value={conflict.remote.payload}
                    other={conflict.local}
                    records={records}
                  />
                </div>
              </div>
              <div className="actions">
                <button
                  className="button secondary"
                  disabled={busy || status.busy}
                  onClick={() => void act(() => mobile.resolve(conflict.key, 'local'))}
                >
                  保留本机
                </button>
                <button
                  className="button primary"
                  disabled={busy || status.busy}
                  onClick={() => void act(() => mobile.resolve(conflict.key, 'remote'))}
                >
                  使用云端
                </button>
              </div>
            </section>
          ))}
          {!status.pending && !status.conflicts.length && !status.error && status.lastSyncedAt && (
            <p className="sync-success">
              <CheckCircle size={21} />
              本机记录已更新
            </p>
          )}
          {openChat && (
            <button type="button" className="button secondary full" onClick={openChat}>
              <ChatCircleDots size={21} />
              和小研对话
            </button>
          )}
          <p className="source-note">
            也可以连点小研三下。发送消息时，请保持电脑工作台在线并开启自动同步。
          </p>
          <p className="source-note">
            点「更新」才会收发日程、英语学习、打卡、出差、请假、科研津贴和投稿进度，并读取电脑的 GPU
            与 Codex 记录。家教收支仅保存在手机。
          </p>
          <button
            className="button secondary full"
            disabled={busy || status.busy}
            onClick={() =>
              void act(async () => {
                await mobile.logout()
                close()
              })
            }
          >
            <SignOut size={20} />
            退出登录
          </button>
        </>
      )}
    </Editor>
  )
}
