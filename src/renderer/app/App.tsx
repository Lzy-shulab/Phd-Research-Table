import { motionPolicy } from '../lib/motion-preference'
import { Component, useEffect, useLayoutEffect, useRef, useState, type ComponentType, type ErrorInfo, type ReactNode } from 'react'
import { AnimatePresence, MotionConfig } from 'motion/react'
import { useReducedMotion } from '../hooks/use-reduced-motion'
import { AlertCircle } from 'lucide-react'
import type { Section } from '../../shared/types'
import { useWorkbench } from '../stores/workbench'
import { useInspectedTask } from '../hooks/use-tasks'
import { useAppearance } from '../hooks/use-appearance'
import { Titlebar } from '../components/layout/Titlebar'
import { Sidebar } from '../components/layout/Sidebar'
import { Dock } from '../components/layout/Dock'
import { PlannerWorkspace } from '../components/planner/PlannerWorkspace'
import { TaskInspector } from '../components/planner/TaskInspector'
import { Button } from '../components/ui/button'
import { Toasts } from '../components/ui/toasts'
import { observeLibraryChanges, useLibrary } from '../stores/library'
import { editionImages, prepareEditions } from '../lib/publication-editions'
import { useSubmissions } from '../stores/submissions'
import { MetadataQueue } from '../components/literature/MetadataQueue'
import { WorkspaceBackground } from '../components/layout/WorkspaceBackground'
import { useInterface } from '../stores/interface'
import { useAssistant } from '../stores/assistant'
import { AssistantDialog } from '../components/planner/AssistantDialog'
import { GlobalSearch } from '../components/layout/GlobalSearch'
import { modules } from './modules'
import { WorkspaceTransition } from '../components/layout/WorkspaceTransition'
import { showXiaoyan, useWorkbenchCodex } from '../stores/workbench-codex'

// Only mount the current workspace. Resolve local split chunks directly so a
// fast disk read doesn't have to wait for a timed Suspense fallback.
function workspaceView(load: () => Promise<ComponentType>) {
  let cached: ComponentType | undefined
  let pending: Promise<ComponentType> | undefined
  const prepare = () => {
    if (cached) return Promise.resolve(cached)
    pending ??= load().then(component => cached = component).finally(() => { pending = undefined })
    return pending
  }
  function WorkspaceView() {
    const [Page, setPage] = useState(() => cached)
    const [failure, setFailure] = useState<Error>()
    useEffect(() => {
      if (Page) return
      let active = true
      void prepare().then(component => {
        if (active) setPage(() => component)
      }).catch(reason => { if (active) setFailure(reason) })
      return () => { active = false }
    }, [Page])
    if (failure) throw failure
    return Page ? <Page /> : <WorkspaceLoading />
  }
  return Object.assign(WorkspaceView, { prepare })
}

const sections = {
  literature: workspaceView(() => import('../components/literature/LiteratureWorkspace').then(m => m.LiteratureWorkspace)),
  outputs: workspaceView(() => import('../components/outputs/OutputsWorkspace').then(m => m.OutputsWorkspace)),
  settings: workspaceView(() => import('../components/settings/SettingsWorkspace').then(m => m.SettingsWorkspace)),
  submissions: workspaceView(() => import('../components/submissions/SubmissionsWorkspace').then(m => m.SubmissionsWorkspace)),
  reports: workspaceView(() => import('../components/reports/ReportsWorkspace').then(m => m.ReportsWorkspace)),
  codex: workspaceView(() => import('../components/codex/CodexWorkspace').then(m => m.CodexWorkspace))
}
function prepareSection(id: Section) {
  if (id !== 'planner') void sections[id].prepare().catch(() => {})
}
function Inspector() {
  const task = useInspectedTask()
  return <AnimatePresence initial={false}>
    {task && <TaskInspector key="task-inspector" task={task} />}
  </AnimatePresence>
}

async function flushWorkspace() {
  if (useAssistant.getState().busy) {
    useWorkbench.getState().notify('AI 正在处理计划，请等结果返回后再关闭。', 'info')
    return false
  }
  return await useWorkbench.getState().flushAll() && await useInterface.getState().flush()
}
class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Workspace rendering error', error, info.componentStack)
  }
  render() {
    return this.state.failed ? (
      <div className="startup-state">
        <AlertCircle size={26} />
        <h1>工作区暂时无法显示。</h1>
        <p>已保存的数据未受影响。可以重新打开工作区，或正常关闭应用。</p>
        <Button variant="primary" onClick={async () => { if (await flushWorkspace()) this.setState({ failed: false }) }}>重新打开工作区</Button>
      </div>
    ) : (
      this.props.children
    )
  }
}
function AppearanceSync() {
  useAppearance()
  return null
}
function Workbench() {
  const bootstrap = useWorkbench((s) => s.bootstrap)
  const ready = useWorkbench((s) => s.ready)
  const loading = useWorkbench((s) => s.loading)
  const startupError = useWorkbench((s) => s.startupError)
  const section = useWorkbench((s) => s.section)
  const view = useWorkbench((s) => s.view)
  const projectId = useWorkbench((s) => s.projectId)
  const reducedMotion = useReducedMotion()
  const libraryLoaded = useLibrary(s => s.loaded || Boolean(s.loadError))
  useEffect(() => {
    if (!libraryLoaded) return
    const work = requestIdleCallback(() => {
      void prepareEditions(editionImages(useLibrary.getState().papers))
    })
    return () => cancelIdleCallback(work)
  }, [libraryLoaded])
  useEffect(() => {
    if ((ready && (!new URLSearchParams(location.search).has('paper') || libraryLoaded)) || startupError) window.workbench.workbenchReady()
  }, [ready, libraryLoaded, startupError])
  useEffect(() => {
    const open = async (paper: { id: string; variant: 'source' | 'translated' }) => {
      useWorkbench.getState().setSection('literature')
      useLibrary.getState().openPaper(paper.id, paper.variant, undefined, undefined, true)
      await useLibrary.getState().load()
    }
    const off = window.workbench.onOpenDesktopPaper(paper => { void open(paper) })
    return off
  }, [])
  useEffect(() => {
    const section = new URLSearchParams(location.search).get('section')
    if (section === 'submissions') useWorkbench.getState().setSection('submissions')
    if (section === 'codex') showXiaoyan()
    return window.workbench.onOpenXiaoyan(showXiaoyan)
  }, [])
  useEffect(() => window.workbench.onTasksChanged(() => {
    void window.workbench.desktopTasks().then(result => {
      if (result.ok) useWorkbench.setState({ tasks: result.data.tasks, projects: result.data.projects })
    })
  }), [])
  useEffect(() => {
    void bootstrap()
    void useAssistant.getState().load()
  }, [bootstrap])
  useEffect(() => {
    if (!ready) return
    const off = observeLibraryChanges()
    const offProgress = window.workbench.onTranslationProgress((progress, active) =>
      useLibrary.getState().setTranslationProgress(progress, active)
    )
    void useLibrary.getState().load()
    return () => {
      off()
      offProgress()
    }
  }, [ready])
  useEffect(() => {
    if (!ready) return
    const off = window.workbench.onSubmissionsChanged(() => {
      void useSubmissions.getState().load()
    })
    const open = window.workbench.onOpenSubmissions(() =>
      useWorkbench.getState().setSection('submissions')
    )
    void useSubmissions.getState().load()
    return () => {
      off()
      open()
    }
  }, [ready])
  useEffect(() => {
    const keyboard = (event: KeyboardEvent) => {
      if (event.isComposing) return
      const state = useWorkbench.getState()
      if (
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === 'n' &&
        !document.querySelector('[role="dialog"]')
      ) {
        event.preventDefault()
        state.focusCapture()
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        window.dispatchEvent(new CustomEvent('workbench:command-palette-request'))
      }
      if (event.key === 'Escape' && !document.querySelector('[role="dialog"]'))
        state.selectTask(null)
    }
    const modality = (event: KeyboardEvent | PointerEvent) => {
      document.documentElement.dataset.input = event.type === 'keydown' ? 'keyboard' : 'pointer'
    }
    window.addEventListener('keydown', keyboard)
    window.addEventListener('keydown', modality)
    window.addEventListener('pointerdown', modality)
    return () => {
      window.removeEventListener('keydown', keyboard)
      window.removeEventListener('keydown', modality)
      window.removeEventListener('pointerdown', modality)
    }
  }, [])
  const index = modules.findIndex(item => item.id === section)
  const previous = useRef(index)
  const direction = Math.sign(index - previous.current)
  useLayoutEffect(() => { previous.current = index }, [index])
  const workspaceKey = section === 'planner' ? `${section}-${view}-${projectId ?? 'all'}` : section
  const Workspace = section === 'planner' ? null : sections[section]
  return (
    <div className="app-shell" data-workspace={section}>
      <AppearanceSync />
      <WorkspaceBackground />
      <Titlebar />
      {!ready ? (
        <div className="startup-state">
          {loading ? (
            <>
              <span className="workspace-spinner" role="status" aria-label="加载工作台" />
            </>
          ) : (
            <>
              <AlertCircle size={28} />
              <h1>无法打开本地工作区</h1>
              <p>{startupError}</p>
              <Button onClick={() => void bootstrap()}>重试</Button>
            </>
          )}
        </div>
      ) : (
        <>
          <Sidebar />
          <MetadataQueue />
          <div className="main-region">
            <div className="workspace-frame">
              <AnimatePresence initial={false} custom={direction} mode="popLayout">
                <WorkspaceTransition key={workspaceKey} direction={direction} reduced={!!reducedMotion}>
                  {Workspace ? <Workspace /> : <PlannerWorkspace view={view} />}
                </WorkspaceTransition>
              </AnimatePresence>
              <Inspector />
            </div>
            <Dock prepare={prepareSection} />
          </div>
          <AssistantDialog />
          <GlobalSearch />
        </>
      )}
      <Toasts />
    </div>
  )
}
export function App() {
  const reduce = useReducedMotion()
  useEffect(() => window.workbench.onWorkbenchCodexEvent(useWorkbenchCodex.getState().receive), [])
  // Keep the close handshake mounted even when a workspace fails to render.
  useEffect(() => window.workbench.onBeforeClose(flushWorkspace), [])
  useEffect(() => window.workbench.onWorkbenchShown(() => {
    useLibrary.setState({ returningToDesktop: false })
    const shell = document.querySelector('.app-shell')
    if (!shell) return
    const reduced = motionPolicy.matches
    for (const animation of shell.getAnimations()) animation.cancel()
    if (!reduced) shell.animate([{ opacity: .75, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 230, easing: 'cubic-bezier(.22,1,.36,1)' })
  }), [])
  return (
    <MotionConfig reducedMotion={reduce ? 'always' : 'never'}
      transition={{ type: 'tween', duration: 0.24, ease: [0.22, 1, 0.36, 1] }}>
      <ErrorBoundary>
        <Workbench />
      </ErrorBoundary>
    </MotionConfig>
  )
}
function WorkspaceLoading() { return <div className="startup-state" role="status" aria-label="加载工作区"><span className="workspace-spinner"/></div> }
