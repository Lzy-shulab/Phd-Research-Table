import { applyAppearance } from '../lib/appearance'
import { motionPolicy } from '../lib/motion-preference'
import { paintPearl } from '../../interface/orb-material'
import { followPointer } from '../../interface/orb-gaze'
import '../../interface/light-orb.css'
import './rail-surface.css'
import '../../interface/control-light'
import './glass.css'
import { mountRailDial } from './rail-dial'
import { railIcons } from './rail-icons'
import type { DesktopPanel, DesktopReadingStatus } from '../../shared/widget'
import type { GpuMonitorSnapshot } from '../../shared/gpu'
import { codexRailSummary, type CodexUsageSnapshot } from '../../shared/codex-usage'
import { desktopRailTabWidth, type WidgetSnapshot } from '../../shared/widget'
import { mountWaterReminder } from './rail-water'
import { mountRailNotice } from './rail-notices'

document.documentElement.style.setProperty('--rail-peek', `${desktopRailTabWidth}px`)
const nav = document.querySelector('nav')!
for (const button of nav.querySelectorAll('button')) button.classList.add('rail-note')
const bulletins = document.createElement('div')
bulletins.className = 'rail-bulletins'
nav.after(bulletins)
const miniProgress = document.createElement('span')
miniProgress.className = 'mini-reading'
miniProgress.hidden = true
nav.append(miniProgress)

// The transparent space left by folded notes belongs to the desktop underneath.
let railInteractive = false
let pointer: { x: number; y: number } | null = null
const controls = 'nav, button, .rail-dial, .rail-water, .rail-notice, [role=alert]'
const interactiveTarget = (target: Element | null) => {
  const interactive = Boolean(target?.closest(controls))
  if (interactive === railInteractive) return
  railInteractive = interactive
  void window.workbench.setDesktopRailInteractive(interactive)
}
// Forwarded mouse movement already includes Chromium's hit target. Only do
// a second hit test when the elements under a stationary pointer have moved.
const updatePointer = () => {
  if (pointer) interactiveTarget(document.elementFromPoint(pointer.x, pointer.y))
  else interactiveTarget(null)
}
window.addEventListener('mousemove', event => {
  pointer = { x: event.clientX, y: event.clientY }
  if (event.target instanceof Element) interactiveTarget(event.target)
  else updatePointer()
})
document.documentElement.addEventListener('mouseleave', () => { pointer = null; updatePointer() })
document.addEventListener('transitionend', event => { if (event.propertyName === 'transform') updatePointer() })
document.querySelector('nav')?.addEventListener('scroll', updatePointer)

for (const target of document.querySelectorAll<HTMLElement>('[data-icon]')) target.innerHTML = railIcons[target.dataset.icon as keyof typeof railIcons]
const alert = document.querySelector<HTMLElement>('[role=alert]')!
const showError = (result: { ok: boolean; error?: { message: string } }) => { alert.textContent = result.ok ? '' : result.error?.message ?? '打开失败，请重试' }
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-panel]')) button.addEventListener('click', async () => {
  button.classList.add('is-opening')
  button.classList.add('is-docked')
  button.blur()
  const result = await window.workbench.openDesktopPanel(button.dataset.panel as DesktopPanel)
  showError(result); button.classList.remove('is-opening')
  if (!result.ok) button.classList.remove('is-docked')
})
const checkin = document.querySelector<HTMLButtonElement>('[data-panel=checkin]')!
const tasks = document.querySelector<HTMLButtonElement>('[data-panel=tasks]')!
const submissions = document.querySelector<HTMLButtonElement>('[data-panel=submissions]')!
const reading = document.querySelector<HTMLButtonElement>('[data-panel=reading]')!
const gpu = document.querySelector<HTMLButtonElement>('[data-panel=gpu]')!
const codex = document.querySelector<HTMLButtonElement>('[data-panel=codex]')!
const panelButtons = { checkin, tasks, submissions, reading, gpu, codex }
const dial = mountRailDial(panelButtons, updatePointer)
const shortcuts = document.querySelector('#rail-shortcuts')!
const renderQuotaOrbit = (id: string, remaining: number | null | undefined) => {
  document.querySelector<SVGCircleElement>('#' + id)!.style.strokeDashoffset = String(100 - Math.max(0, Math.min(100, remaining ?? 0)))
}
const renderCodex = (state: CodexUsageSnapshot) => {
  const fiveHour = state.windows.find(item => item.durationMinutes === 300)
  const weekly = state.windows.find(item => item.durationMinutes === 10080)
  renderQuotaOrbit('codex-five-hour-orbit', fiveHour?.remainingPercent)
  renderQuotaOrbit('codex-week-orbit', weekly?.remainingPercent)
  codex.classList.toggle('has-five-hour', Boolean(fiveHour))
  codex.classList.toggle('has-weekly', Boolean(weekly))
  const remaining = state.windows.map(item => item.remainingPercent).filter((value): value is number => value !== null)
  const limiting = remaining.length ? Math.min(...remaining) : 0
  document.querySelector<SVGPathElement>('#codex-dial-needle')!.style.transform = `rotate(${-120 + limiting * 2.4}deg)`
  document.querySelector('#codex-status')!.textContent = codexRailSummary(state)
  codex.classList.toggle('is-urgent', !state.error && state.windows.some(item => item.remainingPercent !== null && item.remainingPercent <= 10))
  codex.title = state.error ?? state.windows.map(item => `${item.label}剩余 ${item.remainingPercent === null ? '未知' : item.remainingPercent + '%'}`).join('；')
  codex.setAttribute('aria-description', codex.title)
}
void window.workbench.codexUsage().then(result => { if (result.ok) renderCodex(result.data); else document.querySelector('#codex-status')!.textContent = '未连接' })
window.workbench.onCodexUsageChanged(renderCodex)
const renderGpu = (state: GpuMonitorSnapshot) => {
  document.querySelector('#gpu-status')!.textContent = state.auth === 'required' ? '点击登录' : state.error ? '待更新' : !state.updatedAt ? '连接中' : `${state.idle} / ${state.total} 空闲`
  gpu.classList.toggle('is-available', state.auth === 'ready' && !state.error && state.idle > 0)
  gpu.title = state.auth === 'required' ? '登录团队 GPU 看板' : state.error || `${state.idle} 张空闲，${state.busy} 张使用中，${state.unknown} 张未知；点击查看 GPU 与 Cpolar`
}
void window.workbench.gpuMonitor().then(result => { if (result.ok) renderGpu(result.data); else document.querySelector('#gpu-status')!.textContent = '未连接' })
window.workbench.onGpuMonitorChanged(renderGpu)
let readingState: DesktopReadingStatus = { queued: 0, failed: 0, paused: false, progress: null, unread: 0 }
const percent = (value: number | null) => value === null ? '—' : Math.round(value) + '%'
const orbit = (id: string, value: number | null) => document.querySelector('#' + id)!.setAttribute('stroke-dashoffset', String(100 - Math.max(0, Math.min(100, value ?? 0))))
const renderReading = () => {
  const { progress, queued, paused, unread, failed, queueError } = readingState
  reading.classList.toggle('is-translating', Boolean(progress || queued))
  reading.classList.toggle('has-progress-value', progress?.percent != null)
  reading.classList.toggle('is-unknown', Boolean(progress && progress.percent === null))
  document.querySelector('#reading-status')!.textContent = progress ? progress.percent === null ? '准备中' : '翻译 ' + percent(progress.percent)
    : queued ? paused ? '已暂停' : queueError ? '翻译待设置' : queued + ' 篇排队' : (unread ?? 0) + ' 篇待阅'
  orbit('reading-progress', progress?.percent ?? null)
  miniProgress.hidden = progress?.percent == null || reading.hidden
  miniProgress.textContent = progress?.percent == null ? '' : percent(progress.percent)
  reading.title = progress ? progress.stage : queued ? paused ? '翻译队列已暂停' : queueError || queued + ' 篇等待翻译' : (unread ?? 0) + ' 篇待阅读' + (failed ? '，' + failed + ' 篇翻译需重试' : '') + '；可拖入 PDF'
}
let requestId = 0
let progressRevision = 0
const refreshOverview = async () => {
  const id = ++requestId
  const seenProgress = progressRevision
  const result = await window.workbench.desktopOverview()
  if (!result.ok || id !== requestId) return
  const state = result.data
  orbit('week-orbit', state.attendance.week); orbit('month-orbit', state.attendance.month)
  document.querySelector('#week-value')!.textContent = percent(state.attendance.week)
  document.querySelector('#month-value')!.textContent = percent(state.attendance.month)
  checkin.title = '内环 · 本周 ' + percent(state.attendance.week) + '；外环 · 本月 ' + percent(state.attendance.month)
  checkin.setAttribute('aria-description', checkin.title)
  document.querySelector('#task-status')!.textContent = state.tasks.remaining ? state.tasks.remaining + ' 项' : '已完成'
  document.querySelector<HTMLElement>('#task-unit')!.hidden = state.tasks.remaining === 0
  tasks.classList.toggle('is-complete', state.tasks.remaining === 0)
  tasks.title = state.tasks.remaining + ' 项未完成；今日 ' + state.tasks.completedToday + ' / ' + state.tasks.totalToday
  const days = state.submissions.dueDays
  document.querySelector('#submission-status')!.textContent = days === null ? state.submissions.active + ' 篇进行中'
    : days < 0 ? '已逾期 ' + -days + ' 天' : days === 0 ? '今天截止' : '返修剩 ' + days + ' 天'
  submissions.classList.toggle('is-urgent', days !== null && days <= 3)
  submissions.title = days === null ? state.submissions.active + ' 篇投稿进行中' : (state.submissions.title ?? '') + ' · 返修' + (days < 0 ? '已逾期 ' + -days + ' 天' : days === 0 ? '今天截止' : '还有 ' + days + ' 天')
  readingState = { ...state.reading, progress: seenProgress === progressRevision ? state.reading.progress : readingState.progress }
  renderReading()
}
let overviewTimer: ReturnType<typeof setTimeout> | undefined
const scheduleOverview = () => { if (overviewTimer) return; overviewTimer = setTimeout(() => { overviewTimer = undefined; void refreshOverview() }, 100) }
void refreshOverview()
window.workbench.onDesktopOverviewChanged(scheduleOverview)
window.workbench.onLibraryChanged(scheduleOverview)
window.workbench.onTranslationProgress(progress => {
  progressRevision++
  readingState = { ...readingState, progress }
  renderReading()
  if (!progress) scheduleOverview()
})
const atMidnight = () => { const next = new Date(); next.setHours(24,0,1,0); setTimeout(() => { void refreshOverview(); atMidnight() }, next.getTime() - Date.now()) }
atMidnight()
// The folded edge and the expanded reading target share the original import path.
const isReadingDrop = (event: DragEvent) => !reading.hidden && (
  !document.documentElement.dataset.dialOpen || reading.contains(event.target as Node)
)
const clearDrop = () => { reading.classList.remove('is-dragging'); nav.classList.remove('accept-pdf') }
nav.addEventListener('dragover', event => {
  event.preventDefault()
  if (!isReadingDrop(event)) { clearDrop(); return }
  if (event.dataTransfer) event.dataTransfer.dropEffect='copy'
  reading.classList.add('is-dragging')
  nav.classList.add('accept-pdf')
})
nav.addEventListener('dragleave', event => {
  if (!nav.contains(event.relatedTarget as Node)) clearDrop()
})
nav.addEventListener('drop', async event => {
  event.preventDefault()
  clearDrop()
  if (!isReadingDrop(event)) return
  dial.hide()
  const paths = [...(event.dataTransfer?.files ?? [])].filter(f => f.name.toLowerCase().endsWith('.pdf')).map(f => window.workbench.droppedFilePath(f)).filter(Boolean)
  if (!paths.length) { showError({ok:false,error:{message:'请拖入 PDF 文件'}}); return }
  document.querySelector('#reading-status')!.textContent='保存中'
  await window.workbench.openDesktopPanel('reading')
  const result = await window.workbench.importDesktopPapers(paths, null)
  showError(result)
  await refreshOverview()
  if (result.ok && result.data.translationMessage) reading.title=result.data.translationMessage
})
const launcher = document.querySelector<HTMLButtonElement>('#workbench')!
// The rail stays mounted while the panel is closed. Track only its own hit area.
const orb = launcher.querySelector<HTMLElement>('.light-orb')!
paintPearl(orb.querySelector('canvas')!)
let stopGaze: (() => void) | undefined
function updateGaze() {
  stopGaze?.()
  orb.dataset.still = String(motionPolicy.matches)
  stopGaze = motionPolicy.matches ? undefined : followPointer(orb, true)
}
updateGaze()
motionPolicy.addEventListener('change', updateGaze)
const renderWater = mountWaterReminder(checkin, launcher, updatePointer, showError)
const noticeAnchors = { checkin, gpu, cpolar: gpu, task: tasks }
const noticeLanes = [checkin, gpu, tasks, launcher].map(anchor => ({ anchor, render: mountRailNotice(anchor, updatePointer, showError) }))
launcher.addEventListener('click', async () => {
  if (launcher.getAttribute('aria-busy') === 'true') return
  launcher.classList.add('is-opening'); launcher.setAttribute('aria-busy', 'true')
  const result = await window.workbench.openWorkbench(); showError(result)
  if (!result.ok) { launcher.classList.remove('is-opening'); launcher.setAttribute('aria-busy', 'false') }
})
let renderedOrder = ''
let renderedLayout = ''
let reminderKey = ''
const renderWidget = (snapshot: WidgetSnapshot) => {
  const root = document.documentElement
  const { theme, glassOpacity, railOrder, hiddenPanels } = snapshot.preferences
  if (root.dataset.panelOpen !== String(snapshot.visible)) root.dataset.panelOpen = String(snapshot.visible)
  if (root.dataset.widgetTheme !== theme) {
    root.dataset.widgetTheme = theme
    applyAppearance(theme === 'midnight')
  }
  if (root.style.getPropertyValue('--glass-opacity') !== String(glassOpacity)) {
    root.style.setProperty('--glass-opacity', String(glassOpacity))
  }
  const order = railOrder.join(',')
  const layout = order + ':' + hiddenPanels.join(',')
  if (layout !== renderedLayout) {
    for (const id of railOrder) {
      const button = panelButtons[id]
      button.hidden = hiddenPanels.includes(id)
      if (order !== renderedOrder) shortcuts.append(button)
    }
    dial.sync(railOrder.filter(id => !hiddenPanels.includes(id)))
    renderedOrder = order
    renderedLayout = layout
    renderReading()
    updatePointer()
  }
  for (const button of Object.values(panelButtons)) {
    const selected = snapshot.visible && snapshot.panel === button.dataset.panel
    if (button.getAttribute('aria-pressed') !== String(selected)) button.setAttribute('aria-pressed', String(selected))
    if (!button.classList.contains('is-opening')) button.classList.toggle('is-docked', selected)
  }
  const active = String(Boolean(snapshot.workbenchVisible))
  if (launcher.getAttribute('aria-pressed') !== active) launcher.setAttribute('aria-pressed', active)
  if (snapshot.workbenchVisible && launcher.classList.contains('is-opening')) {
    launcher.classList.remove('is-opening')
    launcher.setAttribute('aria-busy', 'false')
  }
  const alerts = snapshot.notices.map(item => item.id).join(',') + (snapshot.waterReminderAt && snapshot.waterReminderAt <= Date.now() ? snapshot.waterReminderAt : '')
  if (alerts !== reminderKey && alerts) dial.hide()
  reminderKey = alerts
  renderWater(snapshot.waterReminderAt)
  for (const { anchor, render } of noticeLanes) {
    render(snapshot.notices.filter(item => (noticeAnchors[item.kind].hidden ? launcher : noticeAnchors[item.kind]) === anchor))
  }
}
void window.workbench.widgetSnapshot().then(result => { if (result.ok && !renderedLayout) renderWidget(result.data) })
window.workbench.onWidgetChanged(renderWidget)
