import { app, safeStorage } from 'electron'
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { createSyncClient, SupabaseRemote, syncError } from '../../sync/client'
import { SyncEngine } from '../../sync/engine'
import {
  JournalChannel,
  pendingJournal,
  type JournalAnswer,
  type JournalMode,
  type JournalRequest
} from '../../sync/journal'
import { backfillResearch, researchCounts } from '../../sync/research'
import { DesktopSyncStore } from './store'
import { SyncChatChannel, type ChatRow } from '../../sync/xiaoyan'
import { XiaoyanHost, type ReplyToPhone } from './xiaoyan-host'
import { emptySyncStatus, type SyncStatus, type SyncPayloads } from '../../shared/cloud-sync'
import type { DatabaseConnection } from '../database/db'

export class CloudSyncService {
  private status: SyncStatus = { ...emptySyncStatus }
  private client: ReturnType<typeof createSyncClient>
  private timer?: ReturnType<typeof setTimeout>
  private running: Promise<SyncStatus> | null = null
  private stopped = false
  private syncAfterWrite = false
  private boundAccount: string | null = null
  private readonly ready: Promise<void>
  private journalHandler?: (paper: string, mode: JournalMode, reviewing:()=>Promise<void>) => Promise<JournalAnswer>
  private chatHost?: XiaoyanHost
  onMobileChat(reply: ReplyToPhone) {
    this.chatHost = new XiaoyanHost(new SyncChatChannel(this.client), () =>
      this.canChat() && this.status.mobileChatEnabled !== false, reply)
  }
  private canChat() {
    return !this.once && !this.stopped && !this.paused() && this.status.enabled &&
      !!this.boundAccount && this.status.userId === this.boundAccount
  }
  private async processChat(hello: ChatRow) {
    if (!this.chatHost || !this.canChat()) return
    if (this.status.mobileChatEnabled === false) {
      await new SyncChatChannel(this.client).write(hello.request, hello.revision, { state: 'error', reason: 'disabled' })
      return
    }
    await this.chatHost.accept(hello)
  }
  onJournalRequest(handler: NonNullable<CloudSyncService['journalHandler']>) {
    this.journalHandler = handler
  }
  constructor(
    private connection: () => DatabaseConnection,
    private paused: () => boolean,
    private snapshots: () => Partial<Pick<SyncPayloads, 'gpu' | 'codex'>>,
    private refreshSnapshots: () => Promise<void>,
    private changed: (status: SyncStatus) => void,
    private dataChanged: () => void,
    private submissionChanged?: () => void,
    private once = false
  ) {
    const directory = join(app.getPath('userData'), 'cloud-sync')
    const file = join(directory, 'session.json'),
      preferences = join(directory, 'preferences.json')
    if (existsSync(preferences)) {
      try {
        const saved = JSON.parse(readFileSync(preferences, 'utf8'))
        this.status.enabled = saved.enabled !== false
        this.status.mobileChatEnabled = saved.mobileChatEnabled !== false
        this.boundAccount = saved.account ?? null
      } catch {
        this.status.error = '同步设置无法读取，请重新登录。'
      }
    }
    this.client = createSyncClient({
      getItem: async () => {
        if (!existsSync(file)) return null
        try {
          const content = readFileSync(file, 'utf8')
          if (!content) return null
          const { result } = await safeStorage.decryptStringAsync(Buffer.from(content, 'base64'))
          return result
        } catch (error) {
          const temporary =
            error &&
            typeof error === 'object' &&
            'isTemporarilyUnavailable' in error &&
            error.isTemporarilyUnavailable
          this.status.error = temporary
            ? 'Windows 暂时无法打开已保存的同步登录，请稍后重新打开工作台。'
            : '无法读取已保存的同步登录，请用原账号重新登录。'
          return null
        }
      },
      setItem: async (_key, value) => {
        if (!(await safeStorage.isAsyncEncryptionAvailable()))
          throw new Error('系统暂时无法保存登录，请稍后重试。')
        mkdirSync(directory, { recursive: true })
        writeFileSync(file, (await safeStorage.encryptStringAsync(value)).toString('base64'))
      },
      removeItem: () => {
        if (existsSync(file)) writeFileSync(file, '')
      }
    })
    this.ready = this.client.auth
      .getSession()
      .then(({ data, error }) => {
        if (error) throw error
        this.status.email = data.session?.user.email ?? null
        this.status.userId = data.session?.user.id ?? null
        this.emit()
        if (!this.once) this.schedule(400)
      })
      .catch((error) => {
        this.status.error = syncError(error)
        this.emit()
      })
  }
  private savePreferences() {
    const directory = join(app.getPath('userData'), 'cloud-sync')
    mkdirSync(directory, { recursive: true })
    writeFileSync(
      join(directory, 'preferences.json'),
      JSON.stringify({ enabled: this.status.enabled, account: this.boundAccount, mobileChatEnabled: this.status.mobileChatEnabled })
    )
  }
  private emit() {
    this.changed(this.snapshot())
  }
  snapshot() {
    return structuredClone(this.status)
  }
  private store() {
    if (!this.status.userId) throw new Error('请先登录同步账号。')
    return new DesktopSyncStore(
      this.connection(),
      this.status.userId,
      this.snapshots,
      this.submissionChanged
    )
  }
  private engine(store = this.store()) {
    return new SyncEngine(store, new SupabaseRemote(this.client))
  }
  async uploadMissingResearch() {
    await this.ready
    if (this.status.error) throw new Error(this.status.error)
    if (
      !this.once ||
      !this.status.enabled ||
      !this.boundAccount ||
      this.status.userId !== this.boundAccount ||
      this.paused()
    )
      throw new Error('请在工作台登录原账号并开启手机同步。')
    return backfillResearch(this.store(), new SupabaseRemote(this.client))
  }
  private schedule(delay = 15000) {
    if (this.stopped) return
    clearTimeout(this.timer)
    this.timer = setTimeout(() => {
      void this.sync()
    }, delay)
    this.timer.unref()
  }
  localChanged() {
    if (this.stopped || !this.status.enabled || !this.status.userId) return
    if (this.running) this.syncAfterWrite = true
    else this.schedule(650)
  }
  async login(input: { email: string; password: string }) {
    if (this.running) await this.running
    this.chatHost?.stop()
    const { data, error } = await this.client.auth.signInWithPassword(input)
    if (error) throw new Error(syncError(error))
    if (this.boundAccount && this.boundAccount !== data.user.id) {
      await this.client.auth.signOut({ scope: 'local' })
      this.status.email = null
      this.status.userId = null
      this.emit()
      throw new Error('此工作台已关联另一个同步账号，请使用原账号登录。')
    }
    this.boundAccount = data.user.id
    this.status.email = data.user.email ?? null
    this.status.userId = data.user.id
    this.status.enabled = true
    this.status.error = null
    this.savePreferences()
    this.emit()
    return this.sync()
  }
  async logout() {
    clearTimeout(this.timer)
    if (this.running) await this.running
    this.chatHost?.stop()
    await this.client.auth.signOut({ scope: 'local' })
    this.status = { ...emptySyncStatus, enabled: this.status.enabled, mobileChatEnabled: this.status.mobileChatEnabled }
    this.emit()
    return this.snapshot()
  }
  setEnabled(enabled: boolean) {
    this.status.enabled = enabled
    if (!enabled) this.chatHost?.stop()
    this.savePreferences()
    this.emit()
    if (enabled) this.schedule(10)
    return this.snapshot()
  }
  setMobileChatEnabled(enabled: boolean) {
    this.status.mobileChatEnabled = enabled
    if (!enabled) this.chatHost?.stop()
    this.savePreferences()
    this.emit()
    return this.snapshot()
  }
  sync(): Promise<SyncStatus> {
    if (this.running) return this.running
    if (this.stopped || this.paused() || !this.status.enabled || !this.status.userId) {
      this.schedule()
      return Promise.resolve(this.snapshot())
    }
    this.running = this.perform().finally(() => {
      this.running = null
      this.schedule(this.syncAfterWrite ? 650 : 15000)
      this.syncAfterWrite = false
    })
    return this.running
  }
  // Only a fresh request from the bound account starts a lookup. Claim it
  // once using the cloud revision. Slow publisher pages do not block the
  // normal schedule sync. Publish the receipt after the timeline is uploaded.
  private async processJournal(request: JournalRequest, userId: string) {
    const active = () =>
      !this.stopped && !this.paused() && this.status.enabled && this.status.userId === userId
    const conflict = () =>
      this.status.conflicts.some((c) => c.kind === 'submission' && c.id === request.paper)
    if (!active() || !pendingJournal(request) || !this.journalHandler) return
    const channel = new JournalChannel(this.client)
    const claimed = await channel.update(request, { state: 'reading' })
    if (!claimed || !active()) return
    let latest=claimed
    const reviewing=async ()=>{
      if(!active())throw new Error('账号已变化。')
      const updated=await channel.update(latest,{state:'reviewing'})
      if(!updated || !active()) throw new Error('本次请求已结束。')
      latest=updated
    }
    let answer: JournalAnswer = conflict()
      ? { state: 'conflict' }
      : await this.journalHandler(request.paper,request.payload.mode,reviewing)
    if (answer.state === 'ready') {
      if (this.running) await this.running
      if (!active()) return
      const status = await this.sync()
      if (status.error) answer = { state: 'failed' }
      else if (conflict()) answer = { state: 'conflict' }
    }
    if (active()) await channel.update(latest, answer)
  }
  private async perform() {
    this.status.busy = true
    this.emit()
    try {
      const { data, error } = await this.client.auth.getSession()
      if (error) throw error
      if (!data.session) throw new Error('同步登录已失效，请重新登录。')
      if (data.session.user.id !== this.status.userId)
        throw new Error('同步账号已变化，请重新登录。')
      if (this.paused()) return this.snapshot()
      // Collection is separate from the data transfer, so a slow quota request never delays tasks.
      void this.refreshSnapshots().catch(() => {})
      const store = this.store()
      const remote = new SupabaseRemote(this.client)
      const engine = new SyncEngine(store, {
        list: async () => {
          const rows = await remote.list()
          if (remote.chatHello) void this.processChat(remote.chatHello).catch(() => {})
          return rows
        },
        write: remote.write.bind(remote)
      })
      this.status.conflicts = await engine.run()
      if (!this.once && this.journalHandler)
        for (const request of remote.journalRequests) {
          void this.processJournal(request, data.session.user.id).catch(() => {
            /* The mobile caller can retry a lost acknowledgement. */
          })
        }
      this.status.pending = engine.pending()
      this.status.research = researchCounts(store)
      this.status.lastSyncedAt = new Date().toISOString()
      this.status.error = null
      this.dataChanged()
    } catch (error) {
      this.status.error = syncError(error)
    } finally {
      this.status.busy = false
      this.emit()
    }
    return this.snapshot()
  }
  async resolve(key: string, choice: 'local' | 'remote') {
    if (this.running) await this.running
    const conflict = this.status.conflicts.find((item) => item.key === key)
    if (conflict) await this.engine().resolve(conflict, choice)
    this.dataChanged()
    return this.sync()
  }
  stop() {
    this.stopped = true
    this.chatHost?.stop()
    clearTimeout(this.timer)
    this.client.auth.stopAutoRefresh()
  }
}
