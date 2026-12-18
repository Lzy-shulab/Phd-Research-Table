import { app, BrowserWindow, ipcMain, WebContentsView, type Session } from 'electron'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { z } from 'zod'
import type { AssistantService } from '../assistant/service'
import type {
  JournalCommand,
  JournalReaderInfo,
  JournalReaderResult,
  JournalReply,
  JournalPaper,
  JournalReading
} from '../../shared/journal-reader'
import { DomainError } from '../../domain/errors'
import { journalSave, journalText, readingUrl, savedReadingUrl } from '../../domain/journal-reading'
import { readJournalPage, snapshotJournal } from './journal-page'
import { secureTaylorCallback } from './taylor'

type ReaderRequest = {
  id: string
  info: Omit<JournalReaderInfo, 'engine'>
  session: Session
  commit: (paper: JournalPaper, url: string, printed: JournalPaper) => JournalReaderResult
}

const urlForWindow = () =>
  !app.isPackaged && process.env.ELECTRON_RENDERER_URL
    ? new URL('journal.html', process.env.ELECTRON_RENDERER_URL).href
    : pathToFileURL(join(import.meta.dirname, '../renderer/journal.html')).href

// The toolbar is a local document. The remote page is in a separate,
// sandboxed view with the manuscript's session and no workbench preload.
export class JournalWindows {
  private active = new Map<
    string,
    { win: BrowserWindow; result: Promise<JournalReaderResult | null> }
  >()
  private handlers = new Map<number, (command: JournalCommand) => Promise<JournalReply>>()
  constructor(private assistant: AssistantService) {
    ipcMain.handle(
      'journal:reader',
      async (event, command: JournalCommand): Promise<JournalReply> => {
        const handler = this.handlers.get(event.sender.id)
        if (
          !handler ||
          event.senderFrame !== event.sender.mainFrame ||
          event.sender.getURL() !== urlForWindow()
        )
          return { error: '识别窗口已关闭。' }
        try {
          return await handler(command)
        } catch (error) {
          return {
            error:
              error instanceof DomainError
                ? error.message
                : error instanceof z.ZodError
                  ? error.issues[0]?.message
                  : '本次识别未完成，请重新打开稿件详情。'
          }
        }
      }
    )
  }
  open({ id, info, session, commit }: ReaderRequest) {
    const running = this.active.get(id)
    if (running) {
      running.win.show()
      running.win.focus()
      return running.result
    }
    const win = new BrowserWindow({
      width: 1150,
      height: 825,
      minWidth: 800,
      minHeight: 560,
      show: false,
      autoHideMenuBar: true,
      title: '从期刊网页识别投稿',
      backgroundColor: '#f7f9fa',
      webPreferences: {
        preload: join(import.meta.dirname, '../preload/journal.cjs'),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false
      }
    })
    const chromeId = win.webContents.id
    const remote = new WebContentsView({
      webPreferences: {
        session,
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        backgroundThrottling: false
      }
    })
    const site = remote.webContents
    win.contentView.addChildView(remote)
    remote.setVisible(false)
    let resolve!: (result: JournalReaderResult | null) => void
    const result = new Promise<JournalReaderResult | null>((done) => {
      resolve = done
    })
    this.active.set(id, { win, result })
    let answer: JournalReaderResult | null = null
    let reading: JournalReading | undefined
    let source = ''
    let error = ''
    let lastUrl = ''
    let busy = false
    const controller = new AbortController()
    const resize = () => {
      const [width, height] = win.getContentSize()
      remote.setBounds({ x: 0, y: 104, width: width!, height: Math.max(1, height! - 104) })
    }
    const update = () => {
      if (win.isDestroyed() || site.isDestroyed()) return
      const url = savedReadingUrl(site.getURL()) || lastUrl
      win.webContents.send('journal:page', {
        url,
        loading: site.isLoadingMainFrame(),
        error,
        canGoBack: site.navigationHistory.canGoBack()
      })
    }
    const visit = (value: string) => {
      const url = readingUrl(value)
      if (!url) throw new DomainError('VALIDATION', '请填写以 https:// 开头的期刊网页地址。')
      lastUrl = savedReadingUrl(value)
      error = ''
      remote.setVisible(true)
      void site.loadURL(url.href).catch((e) => {
        if (e.code === 'ERR_ABORTED' || win.isDestroyed()) return
        error = '页面未能打开，请检查网址或网络。'
        update()
      })
    }
    const guard = (event: Electron.Event, target: string) => {
      if (readingUrl(target)) return
      event.preventDefault()
      const upgraded = secureTaylorCallback(target)
      if (upgraded)
        setImmediate(() => {
          if (!site.isDestroyed()) visit(upgraded)
        })
    }
    site.on('will-navigate', guard)
    site.on('will-redirect', guard)
    site.setWindowOpenHandler(({ url }) => {
      if (readingUrl(url))
        setImmediate(() => {
          if (!site.isDestroyed()) visit(url)
        })
      return { action: 'deny' }
    })
    site.on('did-start-loading', update)
    site.on('did-stop-loading', update)
    site.on('did-navigate-in-page', update)
    win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    win.webContents.on('will-navigate', (e) => e.preventDefault())
    win.on('resize', resize)
    resize()
    this.handlers.set(chromeId, async (command) => {
      if (command.action === 'init')
        return { info: { ...info, engine: this.assistant.journalModel() ?? 'Codex' } }
      if (command.action === 'cancel') {
        win.close()
        return {}
      }
      if (busy) return { error: '正在读取整页，请稍候。' }
      if (command.action === 'visit') visit(command.url)
      if (command.action === 'reload') {
        error = ''
        site.reload()
      }
      if (command.action === 'back' && site.navigationHistory.canGoBack())
        site.navigationHistory.goBack()
      if (command.action === 'show') {
        remote.setVisible(true)
        update()
      }
      if (command.action === 'hide') remote.setVisible(false)
      if (command.action === 'read' || command.action === 'paste') {
        busy = true
        try {
          const page =
            command.action === 'paste'
              ? { url: '', html: '', text: journalText(command.text) }
              : await snapshotJournal(site)
          if (!page.text) return { error: '没有可读取的稿件内容。' }
          const recognized = await readJournalPage(this.assistant, page, controller.signal)
          if (win.isDestroyed()) return {}
          reading = recognized
          source = savedReadingUrl(page.url)
          remote.setVisible(false)
          return { reading }
        } finally {
          busy = false
        }
      }
      if (command.action === 'save' && reading) {
        const original = reading.papers[command.sourceIndex]
        if (!original) return { error: '请选择要导入的稿件。' }
        const paper = journalSave.parse(command.paper)
        busy = true
        try {
          await session.cookies.flushStore()
          if (win.isDestroyed()) return {}
          const stages = command.rowOrder.map(
            (index, i) => original.stages[index] ?? paper.stages[i]!
          )
          answer = commit(paper, source, { ...original, stages })
          win.close()
        } finally {
          busy = false
        }
      }
      return {}
    })
    win.once('closed', () => {
      controller.abort()
      this.handlers.delete(chromeId)
      this.active.delete(id)
      if (!site.isDestroyed()) site.close()
      resolve(answer)
    })
    win.once('ready-to-show', () => win.show())
    void win.loadURL(urlForWindow()).catch(() => {
      if (!win.isDestroyed()) win.destroy()
    })
    return result
  }
  stop() {
    ipcMain.removeHandler('journal:reader')
    for (const { win } of this.active.values()) if (!win.isDestroyed()) win.destroy()
  }
}
