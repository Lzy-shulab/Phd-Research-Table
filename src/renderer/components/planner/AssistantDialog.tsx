import { useState } from 'react'
import { Send, Undo2 } from 'lucide-react'
import { assistantProviderLabels } from '../../../shared/assistant'
import { useAssistant, assistantConfigured } from '../../stores/assistant'
import { useWorkbench } from '../../stores/workbench'
import { useWorkbenchCodex } from '../../stores/workbench-codex'
import { Dialog } from '../ui/dialog'
import { Button } from '../ui/button'
import { ProjectSelect } from '../projects/ProjectSelect'

export function AssistantDialog() {
  const open = useAssistant((state) => state.open)
  if (!open) return null
  return (
    <Dialog
      open
      onOpenChange={(value) => useAssistant.setState({ open: value })}
      title="小研 AI · 安排计划"
      className="assistant-dialog"
    >
      <PlanAssistant />
    </Dialog>
  )
}

export function PlanAssistant({ inline = false }: { inline?: boolean }) {
  const { busy, draft, context, projectId, result, error, settings, send } = useAssistant()
  const chatBusy = useWorkbenchCodex((state) => !!state.running)
  const hasModel = useWorkbenchCodex((state) => !!state.model.trim())
  const [undoing, setUndoing] = useState(false)
  const projects = useWorkbench((state) => state.projects)
  const tasks = useWorkbench((state) => state.tasks)
  const configured = assistantConfigured(settings)
  const configure = () => {
    useAssistant.setState({ open: false })
    useWorkbench.getState().openAssistantSettings()
  }
  const openPlan = () => {
    useAssistant.setState({ open: false })
    useWorkbenchCodex.getState().open('plan')
    useWorkbench.getState().setSection('codex')
  }
  const blocked = busy || !draft.trim() || (!configured && (chatBusy || !hasModel))
  const submit = () => {
    if (blocked) return
    if (configured) {
      void send(draft, projectId, inline)
      return
    }
    const project = projects.find((p) => p.id === projectId)
    const target = project ? '，归入「' + project.name + '」项目' : ''
    const prompt = '请帮我添加计划' + target + '。\n' + draft.trim()
    void useWorkbenchCodex.getState().send(prompt)
    useAssistant.setState({ draft: '', result: null, error: '', context: '' })
  }
  if (!inline && !configured)
    return (
      <div className="assistant-setup">
        <p>
          可以把计划带到小研 AI，用电脑上的 Codex 安排。若要在这里直接识别并添加，请先配置计划服务。
        </p>
        <Button variant="primary" onClick={openPlan}>
          带到小研 AI
        </Button>
        <Button onClick={configure}>前往 AI 设置</Button>
      </div>
    )
  return (
    <>
      <div className="assistant-service">
        <span>
          {configured && settings
            ? assistantProviderLabels[settings.activeProvider]
            : '通过本机 Codex 安排'}
        </span>
        <button disabled={busy} onClick={configure}>
          更改配置
        </button>
      </div>
      {context && <p className="assistant-context">正在补充：{context}</p>}
      {result && (
        <div className={`assistant-result result-${result.kind}`} role="status">
          <strong>{result.message}</strong>
          {result.tasks.map((task) => (
            <div className="assistant-task" key={task.id}>
              <b>{task.title}</b>
              <span>
                {projects.find((project) => project.id === task.projectId)?.name} ·{' '}
                {task.scheduledDate ?? '未安排日期'}
                {task.startTime
                  ? ` ${task.startTime}${task.endTime ? `–${task.endTime}` : ' 开始'}`
                  : task.scheduledDate
                    ? ' 全天'
                    : ''}
              </span>
            </div>
          ))}
          {result.kind === 'created' &&
            result.tasks.some((task) => tasks.some((item) => item.id === task.id)) && (
              <div className="assistant-result-actions">
                <Button
                  disabled={busy || undoing}
                  onClick={() => {
                    useWorkbench.getState().setSection('planner')
                    useWorkbench.getState().navigate('all', null)
                    useAssistant.setState({ open: false })
                  }}
                >
                  查看全部任务
                </Button>
                <Button
                  disabled={busy || undoing}
                  onClick={async () => {
                    setUndoing(true)
                    try {
                      for (const task of result.tasks)
                        if (useWorkbench.getState().tasks.some((item) => item.id === task.id))
                          await useWorkbench.getState().deleteTask(task.id)
                    } finally {
                      setUndoing(false)
                    }
                  }}
                >
                  <Undo2 size={14} />
                  撤销本次添加
                </Button>
              </div>
            )}
          {result.kind === 'created' &&
            !result.tasks.some((task) => tasks.some((item) => item.id === task.id)) && (
              <p>本次添加的任务已移除。</p>
            )}
        </div>
      )}
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit()
        }}
      >
        <textarea
          id="plan-message"
          aria-label="告诉小研你的计划"
          value={draft}
          maxLength={4000}
          disabled={busy}
          placeholder={
            context ? '补充日期、时间或项目…' : '例如，明天下午三点开组会，会前半小时整理实验结果'
          }
          onChange={(event) => useAssistant.setState({ draft: event.target.value })}
          onKeyDown={(event) => {
            if (
              event.key === 'Enter' &&
              (event.ctrlKey || event.metaKey) &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault()
              submit()
            }
          }}
        />
        <div className="assistant-compose-actions">
          <ProjectSelect
            value={projectId ?? ''}
            allowAutomatic
            onChange={(value) => useAssistant.setState({ projectId: value || null })}
          />
          <span>Ctrl + Enter</span>
          <Button type="submit" variant="primary" disabled={blocked}>
            <Send size={15} />
            {busy ? '正在理解…' : context ? '补充并添加' : configured ? '理解并添加' : '让小研添加'}
          </Button>
        </div>
        {!configured && (chatBusy || !hasModel) && (
          <p className="assistant-note">
            {chatBusy ? '请等小研回复后再添加。' : '请先在研究对话中选择 Codex 模型。'}
          </p>
        )}
      </form>
      {context && (
        <button
          className="assistant-reset"
          disabled={busy}
          onClick={() => useAssistant.setState({ context: '', result: null, error: '', draft: '' })}
        >
          放弃这条，开始新计划
        </button>
      )}
    </>
  )
}
