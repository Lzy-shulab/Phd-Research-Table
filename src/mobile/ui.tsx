import { ArrowLeft, X, WarningCircle } from '@phosphor-icons/react'
import { useEffect, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { CompactCompanion } from '../interface/CompactCompanion'
import type { SyncKind, SyncPayload, SyncPayloads } from '../shared/cloud-sync'
import { equal } from '../sync/engine'

export function rows<K extends SyncKind>(
  records: Record<string, SyncPayload>,
  kind: K
): SyncPayloads[K][] {
  return Object.entries(records)
    .filter(([key]) => key.startsWith(`${kind}:`))
    .map(([, value]) => value as SyncPayloads[K])
}
export function formError(failure: unknown): string {
  if (
    failure &&
    typeof failure === 'object' &&
    'issues' in failure &&
    Array.isArray(failure.issues)
  )
    return failure.issues[0]?.message ?? '请检查填写的内容。'
  return failure instanceof Error ? failure.message : '保存失败，请重试。'
}
export function ErrorMessage({ error }: { error: string }) {
  return error ? (
    <p className="error-message" role="alert">
      <WarningCircle size={20} />
      <span>{error}</span>
    </p>
  ) : null
}
export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty-state">
      <h2>{title}</h2>
      <p>{children}</p>
    </div>
  )
}
export function Editor({
  title,
  children,
  close
}: {
  title: string
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const root = document.getElementById('root')!
    root.inert = true
    const target = ref.current!
    ;(target.querySelector<HTMLElement>('[data-initial-focus],input,textarea,select') ?? target).focus()
    const trap = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      const controls = [
        ...target.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),summary,a[href],[tabindex="0"]'
        )
      ].filter((item) => item.getClientRects().length > 0)
      const first = controls[0],
        last = controls.at(-1)
      if (!first) {
        event.preventDefault()
        target.focus()
      } else if (
        event.shiftKey &&
        (document.activeElement === first || document.activeElement === target)
      ) {
        event.preventDefault()
        last!.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    target.addEventListener('keydown', trap)
    return () => {
      target.removeEventListener('keydown', trap)
      root.inert = false
      if (previous?.isConnected) previous.focus()
    }
  }, [])
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    window.addEventListener('keydown', escape)
    return () => window.removeEventListener('keydown', escape)
  }, [close])
  return createPortal(
    <section
      ref={ref}
      tabIndex={-1}
      className="editor-page"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <header className="editor-header">
        <button className="icon-button" onClick={close} aria-label="返回">
          <ArrowLeft size={24} />
        </button>
        <h2>{title}</h2>
        <CompactCompanion />
      </header>
      <div className="editor-content">{children}</div>
    </section>,
    document.body
  )
}
export function Confirm({
  text,
  accept,
  cancel,
  busy
}: {
  text: string
  accept: () => void
  cancel: () => void
  busy: boolean
}) {
  return (
    <div className="confirm-bar" role="alert">
      <p>{text}</p>
      <div className="actions">
        <button type="button" disabled={busy} className="button danger" onClick={accept}>
          确认删除
        </button>
        <button type="button" className="button secondary" disabled={busy} onClick={cancel}>
          <X size={18} />
          取消
        </button>
      </div>
    </div>
  )
}
export function stamp(time: number | string | null | undefined) {
  return time
    ? new Date(time).toLocaleString('zh-CN', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      })
    : '尚未更新'
}
export function number(value: number | null | undefined, suffix = '') {
  return value == null ? '—' : `${Math.round(value)}${suffix}`
}
export function Version({
  value,
  other,
  records = {}
}: {
  value: SyncPayload | null
  other?: SyncPayload | null
  records?: Record<string, SyncPayload>
}) {
  if (value === null) return <p>已删除</p>
  const labels: Record<string, string> = {
    receivedOn: '到账日期',
    journal: '期刊或会议',
    manuscriptId: '稿件编号',
    stages: '投稿进度',
    ended: '已结束',
    revisionDueDate: '返修截止',
    revisionCompleted: '返修完成',
    amountCents: '金额',
    source: '来源',
    title: '标题',
    name: '名称',
    description: '说明',
    status: '状态',
    date: '日期',
    startTime: '开始',
    endTime: '结束',
    endsNextDay: '跨午夜',
    durationMinutes: '分钟',
    notes: '备注',
    scheduledDate: '计划日期',
    dueDate: '截止日期',
    completedAt: '完成时间',
    updatedAt: '修改时间',
    priority: '优先级',
    projectId: '所属项目',
    checklist: '子任务',
    reminderMinutes: '提前提醒',
    reminderEnabled: '打卡提醒',
    estimatedMinutes: '预计分钟',
    deferredUntil: '暂缓至',
    milestone: '里程碑',
    archivedAt: '归档时间',
    startDate: '起始日期',
    endDate: '结束日期',
    kind: '类型',
    colorKey: '项目颜色',
    order: '排列顺序'
  }
  const words: Record<string, string> = {
    inbox: '待安排',
    planned: '已计划',
    completed: '已完成',
    none: '普通',
    low: '低',
    medium: '中',
    high: '高',
    trip: '出差',
    leave: '休假'
  }
  const format = (key: string, content: unknown): string => {
    if (typeof content === 'string' && (key === 'updatedAt' || key === 'completedAt'))
      return new Date(content).toLocaleString('zh-CN', { hour12: false })
    if (key === 'amountCents') return '¥' + (Number(content) / 100).toFixed(2)
    if (key === 'stages')
      return (
        (content as SyncPayloads['submission']['stages'])
          .map((stage) => stage.occurredOn + ' · ' + stage.name)
          .join('\n') || '未记录进度'
      )
    if (key === 'projectId')
      return content
        ? ((records[`project:${String(content)}`] as SyncPayloads['project'] | undefined)?.name ??
            `项目 ${String(content)}`)
        : '未归属项目'
    if (key === 'checklist')
      return (
        (content as SyncPayloads['task']['checklist'])
          .map((item) => `${item.completed ? '已完成' : '未完成'} · ${item.text}`)
          .join('\n') || '无'
      )
    if (typeof content === 'boolean') return content ? '是' : '否'
    if (content == null || content === '') return '未设置'
    return words[String(content)] ?? String(content)
  }
  return (
    <dl className="version-detail">
      {Object.entries(value)
        .filter(
          ([key, content]) =>
            labels[key] &&
            (other
              ? !equal(content, (other as unknown as Record<string, unknown>)[key])
              : content != null && content !== '')
        )
        .map(([key, content]) => (
          <div key={key}>
            <dt>{labels[key]}</dt>
            <dd>{format(key, content)}</dd>
          </div>
        ))}
    </dl>
  )
}
