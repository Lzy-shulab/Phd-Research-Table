import { Preferences } from '@capacitor/preferences'
import { createSyncClient, SupabaseRemote, syncError } from '../sync/client'
import { SyncEngine } from '../sync/engine'
import { MobileStore } from './store'
import {
  emptySyncStatus,
  type SyncStatus,
  type SyncKind,
  type SyncPayload,
  type SyncPayloads
} from '../shared/cloud-sync'
import { mobileCloudFetch } from './network'
import { JournalChannel, type JournalRequest } from '../sync/journal'
import { readTaylorHistory } from './taylor'
import { isInitialSubmission } from '../domain/submission-history'
import { SyncChatChannel, type ChatQuestion } from '../sync/xiaoyan'
import { askXiaoyan, type ChatProgress } from './xiaoyan'

export type JournalPhase = 'send' | 'desktop' | 'receive'

// A user may lock the phone while signing in on the computer. Suspend
// polling, retaining the original request until the app is visible again.
function waitForJournalScreen(signal: AbortSignal) {
  if (!document.hidden || signal.aborted) return
  return new Promise<void>((resolve) => {
    const resume = () => {
      if (document.hidden && !signal.aborted) return
      signal.removeEventListener('abort', resume)
      document.removeEventListener('visibilitychange', resume)
      resolve()
    }
    signal.addEventListener('abort', resume, { once: true })
    document.addEventListener('visibilitychange', resume)
  })
}

export interface MobileSnapshot {
  ready: boolean
  status: SyncStatus
  records: Record<string, SyncPayload>
}
export class MobileController {
  private listeners = new Set<() => void>()
  private status: SyncStatus = { ...emptySyncStatus }
  private ready = false
  private store: MobileStore | null = null
  private snapshot: MobileSnapshot = { ready: false, status: this.status, records: {} }
  private running: Promise<void> | null = null
  private client?: ReturnType<typeof createSyncClient>
  private chat?: { controller: AbortController; reply: Promise<string> }
  private async stopChat() {
    const chat = this.chat
    if (!chat) return
    chat.controller.abort()
    await chat.reply.catch(() => {})
  }

  // Even token renewal remains dormant until a user requests a network action.
  private connection() {
    return (this.client ??= createSyncClient(
      {
        getItem: async (key) => (await Preferences.get({ key })).value,
        setItem: async (key, value) => {
          await Preferences.set({ key, value })
        },
        removeItem: async (key) => {
          await Preferences.remove({ key })
        }
      },
      mobileCloudFetch,
      false
    ))
  }
  getSnapshot = () => this.snapshot
  subscribe = (listener: () => void) => {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }
  private emit = () => {
    this.snapshot = {
      ready: this.ready,
      status: { ...this.status },
      records: { ...this.store?.records() }
    }
    for (const listener of this.listeners) listener()
  }
  private refreshLocal() {
    if (!this.store) return
    this.status.lastSyncedAt = this.store.lastSyncedAt()
    this.status.pending = SyncEngine.pending(this.store)
  }
  async initialize() {
    try {
      const { value } = await Preferences.get({ key: 'research-mobile-account' })
      if (value) {
        const saved = JSON.parse(value)
        await this.openAccount(saved.id, saved.email)
      }
    } catch (error) {
      this.status.error = syncError(error)
    }
    this.ready = true
    this.emit()
  }
  private async openAccount(id: string, email: string) {
    const store = new MobileStore(id, () => {})
    await store.load()
    this.store = store
    this.status = { ...emptySyncStatus, userId: id, email }
    this.refreshLocal()
  }
  async login(email: string, password: string) {
    if (this.running) await this.running
    await this.stopChat()
    const { data, error } = await this.connection().auth.signInWithPassword({
      email: email.trim(),
      password
    })
    if (error) throw new Error(syncError(error))
    const account = { id: data.user.id, email: data.user.email ?? email }
    await this.openAccount(account.id, account.email)
    await Preferences.set({ key: 'research-mobile-account', value: JSON.stringify(account) })
    this.emit()
  }
  async logout() {
    if (this.running) await this.running
    await this.stopChat()
    await this.connection().auth.signOut({ scope: 'local' })
    await Preferences.remove({ key: 'research-mobile-account' })
    this.store = null
    this.status = { ...emptySyncStatus }
    this.emit()
  }
  sync(): Promise<void> {
    if (this.running) return this.running
    if (!this.store) return Promise.resolve()
    this.running = this.perform(this.store).finally(() => {
      this.running = null
    })
    return this.running
  }
  private async perform(store: MobileStore) {
    this.status.busy = true
    this.emit()
    try {
      const client = this.connection()
      const { data, error } = await client.auth.getSession()
      if (error) throw error
      if (!data.session) throw new Error('登录已过期，请在账号设置中重新登录。本机记录仍保留。')
      if (data.session.user.id !== this.status.userId) throw new Error('账号已变化，请重新登录。')
      const remote = new SupabaseRemote(client)
      const engine = new SyncEngine(store, {
        list: async () => {
          const cloud = await remote.list()
          if (await store.importMissingResearch(cloud)) {
            this.refreshLocal()
            this.emit()
          }
          return cloud
        },
        write: remote.write.bind(remote)
      })
      this.status.conflicts = await store.update(() => engine.run())
      this.status.error = null
    } catch (error) {
      this.status.error = syncError(error)
    } finally {
      this.status.busy = false
      this.refreshLocal()
      this.emit()
    }
  }
  async ask(question: ChatQuestion, controller: AbortController, progress: ChatProgress) {
    if (this.chat) throw new Error('请等小研回复后再发送。')
    const reply = this.askWithAccount(question, controller.signal, progress)
    this.chat = { controller, reply }
    try {
      return await reply
    } catch (error) {
      throw new Error(syncError(error))
    } finally {
      this.chat = undefined
    }
  }
  private async askWithAccount(question: ChatQuestion, signal: AbortSignal, progress: ChatProgress) {
    const account = this.status.userId
    const client = this.connection()
    const { data, error } = await client.auth.getSession()
    if (error) throw error
    if (!account || data.session?.user.id !== account || this.status.userId !== account)
      throw new Error('同步账号已变化或登录已过期，请重新登录。')
    return askXiaoyan(new SyncChatChannel(client), question, signal, progress)
  }
  async readOnPhone(
    paper: SyncPayloads['submission'],
    progress: (text: string) => void,
    fallback: () => Promise<string>
  ) {
    const store = this.store
    if (!store) throw new Error('请先登录同步账号。')
    progress('请在官网找到稿件，点「读取进度」。')
    const events = await readTaylorHistory(paper).catch((error) => {
      if (store === this.store) return undefined
      throw error
    })
    if (events === undefined) return fallback()
    if (!events) return '已关闭官网，未修改进度。'
    if (this.running) await this.running
    if (store !== this.store) throw new Error('账号已切换，请重新打开投稿。')
    const added = await store.appendJournal(paper, events)
    this.refreshLocal()
    this.emit()
    const summary = added ? '手机已补入 ' + added + ' 条进度。' : '手机进度已对齐。'
    if (events.length === 1 && !isInitialSubmission(events[0]!.name)) {
      // Keep the date we did read before asking the desktop for full history.
      return summary + (await fallback())
    }
    progress(summary + '正在更新云端…')
    await this.sync()
    if (this.status.error) return summary + '云端更新未完成，稍后点「更新」重试。'
    if (this.status.conflicts.some((c) => c.kind === 'submission' && c.id === paper.id))
      return summary + '请到「同步与账号」处理这篇投稿的冲突。'
    return summary + (events.some((e) => isInitialSubmission(e.name)) ? '含首次投稿。' : '官网未列出首次投稿日期。')
  }

  // A desktop lookup uses a single request slot and pulls the timeline once.
  async pullJournal(
    paper: string,
    signal: AbortSignal,
    progress: (text: string, phase: JournalPhase) => void,
    create = false
  ) {
    const store = this.store
    if (!store) throw new Error('请先登录同步账号。')
    const active = () => !signal.aborted && this.store === store
    const check = () => {
      if (this.status.error) throw new Error(this.status.error)
      if (this.status.conflicts.some((c) => c.kind === 'submission' && c.id === paper))
        throw new Error('请先在账号页面处理这篇投稿的同步冲突。')
    }
    const channel = new JournalChannel(this.connection())
    let request: JournalRequest | undefined
    try {
      progress('正在对齐手机记录…', 'send')
      await this.sync()
      if (!active()) return ''
      check()
      if (!create && !store.records()['submission:' + paper]) throw new Error('稿件已变化，请重新打开。')
      request = await channel.start(paper,create?'import':'auto')
      const start = Date.now()
      while (active()) {
        const state = request.payload.state
        if (state === 'ready') {
          progress('正在读取完整进度…', 'receive')
          await this.sync()
          if (!active()) return ''
          check()
          if(!store.records()['submission:'+paper])throw new Error('尚未收到稿件，请稍后点「更新」。')
          const count = request.payload.added
          return (
            (count ? '已补入 ' + count + ' 条进度' : '进度已对齐') +
            (request.payload.first ? '，含首次投稿。' : '。网站未列出首次投稿日期。')
          )
        }
        if (state === 'closed') return '电脑已关闭识别窗口，未更改进度。'
        if (state === 'unlinked') throw new Error('请先在电脑上为这篇投稿连接期刊网站，或更新桌面工作台。')
        if (state === 'verification')
          throw new Error('请在电脑上打开期刊网站完成验证，再点同步期刊。')
        if (state === 'conflict') throw new Error('这篇稿件有同步冲突，请在电脑上处理后再试。')
        if (state === 'failed') throw new Error('期刊查询未完成，请在电脑的论文投稿页查看原因。')
        if (state === 'cancelled') return '已停止等待。'
        const reading = state === 'reading'
        const reviewing = state === 'reviewing'
        if (Date.now() - start > (reviewing ? 600000 : reading ? 150000 : 35000))
          throw new Error(
            reading || reviewing
              ? '期刊响应较慢，稍后点更新查看结果。'
              : '电脑未响应。请在工作台「设置 → 手机同步」确认已登录同一账号，开启自动同步后点「立即同步」。'
          )
        progress(
          reviewing
            ? '电脑已打开识别窗口。请在期刊官网登录，展开历史进度，识别并核对后保存。'
            : reading ? '电脑正在读取期刊历史…' : '等待电脑端工作台响应…',
          reading || reviewing ? 'desktop' : 'send'
        )
        await new Promise<void>((resolve) => {
          const finish = () => {
            window.clearTimeout(timer)
            signal.removeEventListener('abort', finish)
            resolve()
          }
          const timer = window.setTimeout(finish, reading ? 1800 : 2200)
          signal.addEventListener('abort', finish, { once: true })
        })
        await waitForJournalScreen(signal)
        if (!active()) break
        request = await channel.read(request, signal)
      }
      return ''
    } catch (error) {
      if (!active()) return ''
      throw new Error(syncError(error))
    } finally {
      if (request?.payload.state === 'requested' && this.store === store)
        void channel.update(request, { state: 'cancelled' }).catch(() => {})
    }
  }
  async toggleTask(task: SyncPayloads['task']) {
    const completed = task.status !== 'completed'
    const stamp = new Date().toISOString()
    await this.edit('task', task.id, {
      ...task,
      status: completed ? 'completed' : task.scheduledDate ? 'planned' : 'inbox',
      completedAt: completed ? stamp : null,
      updatedAt: stamp
    }, task)
  }
  async edit<K extends SyncKind>(
    kind: K,
    id: string,
    payload: SyncPayloads[K] | null,
    original?: SyncPayloads[K] | null
  ) {
    if (this.running) await this.running
    if (!this.store) throw new Error('请先登录。')
    await this.store.edit(kind, id, payload, original)
    this.refreshLocal()
    this.emit()
  }
  async resolve(key: string, choice: 'local' | 'remote') {
    if (this.running) await this.running
    const conflict = this.status.conflicts.find((item) => item.key === key)
    if (!this.store || !conflict) return
    // Use the downloaded revision. Choosing the phone's version queues a write for the next update.
    if (choice === 'local') await this.store.remember(conflict.remote)
    else await this.store.apply(conflict.remote, conflict.local)
    this.status.conflicts = this.status.conflicts.filter((item) => item.key !== key)
    this.refreshLocal()
    this.emit()
  }
}
export const mobile = new MobileController()
