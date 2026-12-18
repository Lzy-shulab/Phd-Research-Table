import { BrowserWindow, safeStorage, session } from 'electron'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { DomainError } from '../../domain/errors'
import { submissionConnectionSchema, submissionProvider } from '../../domain/submission-sync'
import { fromWebsite, isInitialSubmission } from '../../domain/submission-history'
import type {
  SubmissionConnection,
  SubmissionConnectionInput,
  SubmissionSyncResult
} from '../../shared/submission-sync'
import type { Submission } from '../../shared/types'
import type { SettingsRepository } from '../database/repositories/settings'
import type { SubmissionRepository } from '../database/repositories/submissions'
import { isSpringerUrl, querySpringerStatus } from './springer'
import { VerificationRequired } from './verification'
import type { JournalAnswer } from '../../sync/journal'
import { guardTaylorNavigation, queryTaylorStatus } from './taylor'
import { submissionRequest } from './request'
import { isEditorialUrl, queryEditorialStatus } from './editorial-manager'
import { JournalWindows } from './journal-window'
import { readJournalPage, snapshotJournal } from './journal-page'
import { readingUrl, sameJournalPaper } from '../../domain/journal-reading'
import type { AssistantService } from '../assistant/service'
import type { JournalPaper } from '../../shared/journal-reader'
import {
  isTaylorJournal,
  taylorDashboardUrl,
  editorialManagerPrUrl
} from '../../domain/submission-sync'

const storedSchema = z.object({
  pageReader: z.boolean().optional(),
  url: z.string(),
  email: z.string(),
  passwordCipher: z.string(),
  lastCheckedAt: z.string().nullable(),
  lastAttemptAt: z.string().nullable(),
  remoteStatus: z.string(),
  remoteStatusDate: z.string().nullable().default(null),
  links: z.array(z.object({ id: z.uuid(), name: z.string(), occurredOn: z.string() })).default([]),
  state: z.enum(['idle', 'success', 'error', 'verification']),
  message: z.string()
})
type Stored = z.infer<typeof storedSchema>

export class SubmissionSync {
  private pending = new Map<string, Promise<SubmissionSyncResult>>()
  private windows = new Map<string, BrowserWindow>()
  private reader: JournalWindows
  constructor(
    private readonly settings: () => SettingsRepository,
    private readonly submissions: () => SubmissionRepository,
    private readonly changed: () => void,
    private readonly assistant: AssistantService
  ) {
    this.reader = new JournalWindows(assistant)
  }
  private stored(id: string) {
    return storedSchema.safeParse(this.settings().getSubmissionConnection(id)).data
  }
  private public(id: string, value: Stored): SubmissionConnection {
    return {
      pageReader: value.pageReader,
      url: value.url,
      email: value.email,
      hasPassword: !!value.passwordCipher,
      lastCheckedAt: value.lastCheckedAt,
      lastAttemptAt: value.lastAttemptAt,
      remoteStatus: value.remoteStatus,
      remoteStatusDate: value.remoteStatusDate,
      message: value.message,
      state: this.pending.has(id) ? 'checking' : value.state
    }
  }
  attach(submission: Submission): Submission {
    const connection = this.stored(submission.id)
    return {
      ...submission,
      ...(connection ? { connection: this.public(submission.id, connection) } : {})
    }
  }
  private site(id: string) {
    const site = session.fromPartition(`persist:submission-${id}`)
    // Electron includes the localized app name in navigation headers.
    // Use its ASCII equivalent for submission sites that require Latin-1.
    const agent = site.getUserAgent()
    if (agent.includes('科研工作台'))
      site.setUserAgent(agent.replace('科研工作台', 'Research-Workbench'))
    site.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
    site.setPermissionCheckHandler(() => false)
    return site
  }
  private available(id: string) {
    this.submissions().get(id)
    if (this.pending.has(id))
      throw new DomainError('UNAVAILABLE', '正在查询投稿状态，请等待查询结束。')
  }
  async save(id: string, input: SubmissionConnectionInput): Promise<SubmissionConnection> {
    this.available(id)
    const value = submissionConnectionSchema.parse(input),
      old = this.stored(id)
    const sameAccount =
      old?.email === value.email && submissionProvider(old.url) === submissionProvider(value.url)
    let passwordCipher = sameAccount ? old!.passwordCipher : ''
    if (value.password) {
      if (!(await safeStorage.isAsyncEncryptionAvailable()))
        throw new DomainError('UNAVAILABLE', 'Windows 凭据加密暂不可用，密码尚未保存。')
      passwordCipher = (await safeStorage.encryptStringAsync(value.password)).toString('base64')
    }
    this.available(id)
    if (old && !sameAccount) {
      this.windows.get(id)?.close()
      await this.site(id).clearStorageData()
    }
    const retained = old?.url === value.url && old.email === value.email ? old : undefined
    const stored: Stored = {
      url: value.url,
      email: value.email,
      passwordCipher,
      state: 'idle',
      message: '',
      links: retained?.links ?? [],
      lastCheckedAt: retained?.lastCheckedAt ?? null,
      lastAttemptAt: retained?.lastAttemptAt ?? null,
      remoteStatus: retained?.remoteStatus ?? '',
      remoteStatusDate: retained?.remoteStatusDate ?? null
    }
    this.settings().setSubmissionConnection(id, stored)
    this.changed()
    return this.public(id, stored)
  }
  async disconnect(id: string) {
    this.available(id)
    this.windows.get(id)?.close()
    await this.site(id).clearStorageData()
    this.settings().setSubmissionConnection(id, null)
    this.changed()
  }
  private browser(id: string, saved: Stored) {
    const existing = this.windows.get(id)
    if (existing && !existing.isDestroyed()) return existing
    const provider = submissionProvider(saved.url)
    if (!provider && !(saved.pageReader && readingUrl(saved.url)))
      throw new DomainError('VALIDATION', '请先检查投稿网站链接。')
    const siteName = provider
      ? {
          'editorial-manager': 'Editorial Manager',
          springer: 'Springer Nature',
          'taylor-francis': 'Taylor & Francis'
        }[provider]
      : '期刊网页'
    const window = new BrowserWindow({
      width: 1120,
      height: 810,
      show: false,
      title: `${siteName} · 完成登录后返回工作台更新`,
      webPreferences: {
        session: this.site(id),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false
      }
    })
    this.windows.set(id, window)
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    if (provider === 'taylor-francis') guardTaylorNavigation(window)
    else {
      const allowed = saved.pageReader
        ? readingUrl
        : provider === 'editorial-manager'
          ? isEditorialUrl
          : isSpringerUrl
      const navigate = (event: Electron.Event, url: string) => {
        if (!allowed(url)) event.preventDefault()
      }
      window.webContents.on('will-navigate', navigate)
      window.webContents.on('will-redirect', navigate)
    }
    window.on('closed', () => {
      if (this.windows.get(id) === window) this.windows.delete(id)
    })
    return window
  }
  open(id: string) {
    this.submissions().get(id)
    const saved = this.stored(id)
    if (!saved) throw new DomainError('VALIDATION', '请先设置投稿网站。')
    const existing = this.windows.get(id)
    if (existing && !existing.isDestroyed()) {
      existing.show()
      existing.focus()
      return
    }
    const window = this.browser(id, saved)
    window.show()
    void window.loadURL(saved.url).catch(() => {})
  }
  async recognize(existingId?: string, mobile = false, requestedId?: string) {
    const id = existingId ?? requestedId ?? randomUUID()
    const repo = this.submissions()
    const target = existingId ? repo.get(existingId) : undefined
    const stored = existingId ? this.stored(id) : undefined
    if (this.pending.has(id)) throw new DomainError('UNAVAILABLE', '正在查询期刊，请稍后识别。')
    const suggested =
      target &&
      (isTaylorJournal(target.journal)
        ? taylorDashboardUrl
        : /^pattern recognition$/i.test(target.journal.trim())
          ? editorialManagerPrUrl
          : '')
    const url = stored?.url || suggested || ''
    const result = await this.reader.open({
      id,
      session: this.site(id),
      info: {
        url,
        mobile,
        existing: target?.stages.length ?? 0,
        target: target && {
          title: target.title,
          journal: target.journal,
          manuscriptId: target.manuscriptId,
          revisionDueDate: target.revisionDueDate
        }
      },
      commit: (paper, source, printed) => {
        const original = target ? repo.get(id) : undefined
        if (
          target &&
          (original?.title !== target.title ||
            original.manuscriptId !== target.manuscriptId ||
            original.journal !== target.journal)
        ) {
          throw new DomainError('VALIDATION', '原稿件信息已改变，请重新打开识别窗口。')
        }
        if (
          target?.manuscriptId &&
          printed.manuscriptId &&
          target.manuscriptId.toLowerCase() !== printed.manuscriptId.toLowerCase()
        )
          throw new DomainError('VALIDATION', '网页稿号与当前稿件不同，请在网页中选择对应稿件。')
        if (
          !target &&
          repo.list().some((other) => other.id === id || sameJournalPaper(other, paper))
        )
          throw new DomainError(
            'VALIDATION',
            '已有这篇稿件，请从原投稿详情点「识别网页」补入进度。'
          )
        if (this.pending.has(id)) throw new DomainError('UNAVAILABLE', '正在同步期刊，稍后再保存。')
        const previous = this.stored(id)
        const { links, added } = repo.importReading(
          id,
          !!target,
          paper,
          printed,
          previous?.links ?? []
        )
        const last = paper.stages.at(-1)!
        const now = new Date().toISOString()
        if (source || previous) {
          const keep = previous && (!source || !previous.pageReader || source === previous.url)
          const next: Stored = {
            url: keep ? previous.url : source,
            email: keep ? previous.email : '',
            passwordCipher: keep ? previous.passwordCipher : '',
            pageReader: keep ? previous.pageReader : true,
            lastCheckedAt: now,
            lastAttemptAt: now,
            links,
            remoteStatus: last.name,
            remoteStatusDate: last.occurredOn,
            state: 'success',
            message:
              '网页 ' +
              paper.stages.length +
              ' 条 · ' +
              (added ? '新增 ' + added + ' 条' : '已对齐')
          }
          this.settings().setSubmissionConnection(id, next)
        }
        this.changed()
        return { id, added, first: paper.stages.some((stage) => isInitialSubmission(stage.name)) }
      }
    })
    return result
  }
  private async readConnectedPage(id: string, saved: Stored, target: Submission) {
    const browser = this.browser(id, saved)
    const deadline = Date.now() + 18000
    await browser.loadURL(saved.url)
    const contents = browser.webContents
    let previous = ''
    while (!browser.isDestroyed() && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 500))
      if (browser.isDestroyed() || contents.isLoadingMainFrame()) continue
      if (readingUrl(contents.getURL())?.origin !== readingUrl(saved.url)?.origin)
        throw new VerificationRequired('期刊登录已过期，请点「识别网页」在官网重新登录。')
      const page = await snapshotJournal(contents)
      if (page.text !== previous || !/\d{4}/.test(page.text)) {
        previous = page.text
        continue
      }
      const reading = await readJournalPage(this.assistant, page, AbortSignal.timeout(90000))
      const matches = reading.papers.filter((paper) => sameJournalPaper(paper, target))
      if (matches.length !== 1)
        throw new DomainError('VALIDATION', '请点「识别网页」核对本次稿号或题名。')
      const item = matches[0]!
      if (!item.stages.length || item.stages.some((stage) => !stage.occurredOn))
        throw new DomainError('VALIDATION', '有进度缺少日期，请点「识别网页」核对后再保存。')
      return item
    }
    throw new VerificationRequired('未读取到稿件，请点「识别网页」打开期刊详情。')
  }
  async refreshForMobile(
    id: string,
    mode: 'import' | 'auto' | undefined,
    reviewing: () => Promise<void>
  ): Promise<JournalAnswer> {
    const openReader = async (): Promise<JournalAnswer> => {
      await reviewing()
      const read = await this.recognize(mode === 'import' ? undefined : id, true, id)
      return read ? { state: 'ready', added: read.added, first: read.first } : { state: 'closed' }
    }
    try {
      if (mode === 'import') return await openReader()
      if (!this.stored(id)) return mode === 'auto' ? await openReader() : { state: 'unlinked' }
      const { added, first } = await this.refresh(id)
      return { state: 'ready', added, first }
    } catch {
      if (mode === 'auto' && this.stored(id)) {
        try {
          return await openReader()
        } catch {
          return { state: 'failed' }
        }
      }
      return { state: this.stored(id)?.state === 'verification' ? 'verification' : 'failed' }
    }
  }
  refresh(id: string): Promise<SubmissionSyncResult> {
    const running = this.pending.get(id)
    if (running) return running
    this.submissions().get(id)
    const initial = this.stored(id)
    if (!initial) throw new DomainError('VALIDATION', '请先设置投稿网站与登录账号。')
    const saved: Stored = { ...initial, lastAttemptAt: new Date().toISOString(), message: '' }
    this.settings().setSubmissionConnection(id, saved)
    const request = Promise.resolve().then(async () => {
      let needsVerification = false
      try {
        let password = ''
        if (saved.passwordCipher) {
          try {
            password = (
              await safeStorage.decryptStringAsync(Buffer.from(saved.passwordCipher, 'base64'))
            ).result
          } catch {
            throw new DomainError(
              'FORBIDDEN',
              '保存的密码无法在当前 Windows 账户解密，请重新填写密码。'
            )
          }
        }
        const site = this.site(id)
        const provider = submissionProvider(saved.url)
        if (!provider && !saved.pageReader)
          throw new DomainError('VALIDATION', '该链接不属于已支持的投稿网站，请重新连接。')
        const target = this.submissions().get(id)
        const credentials = { email: saved.email, password }
        const webPaper: JournalPaper | null = saved.pageReader
          ? await this.readConnectedPage(id, saved, target)
          : null
        const result = webPaper
          ? { status: webPaper.stages.at(-1)!.name, statusDate: webPaper.stages.at(-1)!.occurredOn }
          : provider === 'taylor-francis'
            ? await queryTaylorStatus(this.browser(id, saved), credentials, target)
            : provider === 'editorial-manager'
              ? await queryEditorialStatus(
                  this.browser(id, saved),
                  saved.url,
                  credentials,
                  target.manuscriptId
                )
              : await querySpringerStatus(
                  (url, init) => submissionRequest(site, url, init),
                  saved.url,
                  credentials
                )
        await site.cookies.flushStore()
        const current = this.submissions().get(id)
        if (
          current.manuscriptId !== target.manuscriptId ||
          current.title !== target.title ||
          current.journal !== target.journal
        )
          throw new DomainError('UNAVAILABLE', '查询期间稿件资料已变化，请重新更新状态。')
        const timeline = webPaper?.stages ?? fromWebsite(result)
        const { added, links } = this.submissions().mergeWebsiteHistory(id, timeline, saved.links)
        const changed = added > 0
        const coverage = timeline.some((stage) => isInitialSubmission(stage.name))
          ? '含首次投稿'
          : '网页未列出首次投稿日期'
        const message = `网站 ${timeline.length} 条 · ${coverage} · ${added ? '新增 ' + added + ' 条' : '已对齐'}`
        const next: Stored = {
          ...saved,
          links,
          lastCheckedAt: new Date().toISOString(),
          remoteStatus: result.status,
          remoteStatusDate: result.statusDate,
          state: 'success',
          message
        }
        this.settings().setSubmissionConnection(id, next)
        return {
          changed,
          added,
          first: timeline.some((stage) => isInitialSubmission(stage.name)),
          connection: { ...this.public(id, next), state: 'success' as const }
        }
      } catch (error) {
        const message =
          error instanceof DomainError
            ? error.message
            : '连接投稿网站失败或超时，请检查网络后重试。'
        const state =
          error instanceof VerificationRequired ? ('verification' as const) : ('error' as const)
        needsVerification = state === 'verification'
        this.settings().setSubmissionConnection(id, { ...saved, state, message })
        throw new DomainError(error instanceof DomainError ? error.code : 'UNAVAILABLE', message)
      } finally {
        const browser = this.windows.get(id)
        if (browser && !browser.isDestroyed() && !browser.isVisible() && !needsVerification)
          browser.close()
        this.pending.delete(id)
        this.changed()
      }
    })
    this.pending.set(id, request)
    this.changed()
    return request
  }
  stop() {
    this.reader.stop()
    for (const window of this.windows.values()) if (!window.isDestroyed()) window.destroy()
    this.windows.clear()
  }
}
