import { useEffect, useRef, useState } from 'react'
import { Check, Desktop, DeviceMobile, PaperPlaneTilt, Sparkle } from '@phosphor-icons/react'
import { syncedSubmissionSchema } from '../domain/submissions'
import { localDay } from '../shared/arxiv'
import type { SubmissionProgress } from '../shared/cloud-sync'
import { mobile, type JournalPhase } from './controller'
import { Confirm, Editor, ErrorMessage, formError } from './ui'

type ProgressStage = SubmissionProgress['stages'][number]
export type ProgressEdit =
  | { kind: 'details'; original: SubmissionProgress | null }
  | { kind: 'stage'; original: SubmissionProgress; stage?: ProgressStage }

const options = [
  'Submitted',
  'With editor',
  'Under review',
  'Major revision',
  'Minor revision',
  'Resubmitted',
  'Accepted',
  'Rejected'
]

const handoff = [
  { key: 'send', title: '发送识别请求', icon: PaperPlaneTilt },
  { key: 'desktop', title: '在电脑上核对稿件', icon: Desktop },
  { key: 'receive', title: '自动传回手机', icon: DeviceMobile }
]

function JournalTransfer({
  phase,
  message,
  stop
}: {
  phase: JournalPhase
  message: string
  stop: () => void
}) {
  const current = handoff.findIndex((step) => step.key === phase)
  return (
    <section className="journal-transfer">
      <h2>从期刊网页导入</h2>
      <ol aria-label="识别进度">
        {handoff.map(({ key, title, icon: Icon }, i) => (
          <li key={key} aria-current={current === i ? 'step' : undefined} data-done={current > i}>
            <span aria-hidden>
              {current > i ? <Check size={19} weight="bold" /> : <Icon size={20} />}
            </span>
            <div>
              <strong>{title}</strong>
              {current === i && <p role="status">{message}</p>}
            </div>
          </li>
        ))}
      </ol>
      <button type="button" className="button full" onClick={stop}>
        停止等待
      </button>
      <p className="field-note">离开此页后，电脑保存的投稿可通过「更新」取回。</p>
    </section>
  )
}

export function SubmissionEditor({
  action,
  close,
  saved
}: {
  action: ProgressEdit
  close: () => void
  saved: (next: SubmissionProgress) => void
}) {
  const { original } = action
  const stage = action.kind === 'stage' ? action.stage : undefined
  const [title, setTitle] = useState(original?.title ?? '')
  const [journal, setJournal] = useState(original?.journal ?? '')
  const [manuscriptId, setManuscriptId] = useState(original?.manuscriptId ?? '')
  const [name, setName] = useState(stage?.name ?? (!original?.stages.length ? 'Submitted' : ''))
  const [recordFirst, setRecordFirst] = useState(true)
  const [day, setDay] = useState(stage?.occurredOn ?? localDay())
  const [due, setDue] = useState(original?.revisionDueDate ?? '')
  const [completed, setCompleted] = useState(original?.revisionCompleted ?? false)
  const [ended, setEnded] = useState(original?.ended ?? false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const waiting = useRef<AbortController | null>(null)
  const [message, setMessage] = useState('')
  const [phase, setPhase] = useState<JournalPhase | null>(null)
  useEffect(() => () => waiting.current?.abort(), [])
  const importPage = async () => {
    if (waiting.current) {
      waiting.current.abort()
      return
    }
    const request = new AbortController()
    const id = crypto.randomUUID()
    waiting.current = request
    setBusy(true)
    setError('')
    try {
      const reply = await mobile.pullJournal(
        id,
        request.signal,
        (text, step) => {
          setMessage(text)
          setPhase(step)
        },
        true
      )
      const paper = mobile.getSnapshot().records['submission:' + id] as
        SubmissionProgress | undefined
      if (!request.signal.aborted && paper) saved(paper)
      else setMessage(reply || '已停止等待。电脑保存后可点「更新」查看。')
    } catch (failure) {
      setMessage('')
      setError(formError(failure))
    } finally {
      setBusy(false)
      setPhase(null)
      waiting.current = null
    }
  }
  const heading = !original
    ? '新投稿'
    : action.kind === 'details'
      ? '编辑投稿信息'
      : stage
        ? '编辑进度'
        : '更新进度'
  const save = async (remove = false) => {
    setBusy(true)
    setError('')
    try {
      let stages = [...(original?.stages ?? [])]
      if (remove && stage) stages = stages.filter((s) => s.id !== stage.id)
      else if ((!original && recordFirst) || action.kind === 'stage') {
        const next = { id: stage?.id ?? crypto.randomUUID(), name, occurredOn: day }
        if (stage) stages = stages.map((s) => (s.id === stage.id ? next : s))
        else stages.push(next)
        // Stable sorting lets the user insert an earlier milestone without
        // changing the order of other milestones recorded on the same date.
        stages.sort((a, b) => a.occurredOn.localeCompare(b.occurredOn))
      }
      const item = syncedSubmissionSchema.parse({
        id: original?.id ?? crypto.randomUUID(),
        createdAt: original?.createdAt ?? new Date().toISOString(),
        title,
        journal,
        manuscriptId,
        stages,
        revisionDueDate: remove ? original?.revisionDueDate : due || null,
        revisionCompleted: remove ? original?.revisionCompleted : completed,
        ended: remove ? original?.ended : ended
      })
      await mobile.edit('submission', item.id, item, original)
      saved(item)
    } catch (failure) {
      setError(formError(failure))
      setBusy(false)
    }
  }
  return (
    <Editor title={heading} close={close}>
      <form
        className="edit-form paper-form"
        onSubmit={(event) => {
          event.preventDefault()
          void save()
        }}
      >
        {phase && (
          <JournalTransfer phase={phase} message={message} stop={() => waiting.current?.abort()} />
        )}
        {!phase && !original && (
          <div className="paper-import">
            <button
              data-initial-focus
              className="button full"
              type="button"
              disabled={busy}
              onClick={() => void importPage()}
            >
              <Sparkle size={19} weight="duotone" />
              请电脑 AI 识别期刊网页
            </button>
            <p role="status">
              {message ||
                '电脑工作台需登录同一账号并开启自动同步。识别后，稿件信息和全部进度会传回手机。'}
            </p>
            {!title && !journal && !manuscriptId && <ErrorMessage error={error} />}
          </div>
        )}
        <fieldset disabled={busy} className="paper-manual" hidden={!!phase}>
          {action.kind === 'details' ? (
            <>
              <label>
                论文标题
                <textarea
                  required
                  rows={3}
                  value={title}
                  maxLength={1000}
                  placeholder="论文完整标题"
                  onChange={(e) => setTitle(e.target.value)}
                />
              </label>
              <label>
                期刊或会议
                <input
                  required
                  value={journal}
                  maxLength={500}
                  placeholder="名称"
                  onChange={(e) => setJournal(e.target.value)}
                />
              </label>
              <label>
                稿件编号（选填）
                <input
                  value={manuscriptId}
                  maxLength={200}
                  placeholder="Manuscript ID"
                  onChange={(e) => setManuscriptId(e.target.value)}
                />
              </label>
            </>
          ) : (
            <div className="editing-paper">
              <span>{original?.journal}</span>
              <strong>{original?.title}</strong>
            </div>
          )}
          {!original && (
            <label className="paper-check">
              <input
                type="checkbox"
                checked={recordFirst}
                onChange={(e) => setRecordFirst(e.target.checked)}
              />
              登记首次进度
            </label>
          )}
          {((!original && recordFirst) || action.kind === 'stage') && (
            <>
              <label>
                进度名称
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={160}
                  placeholder="输入自定义状态，或选择下方常用状态"
                />
              </label>
              <div className="stage-choices" role="group" aria-label="常用状态">
                {options.map((value) => (
                  <button
                    type="button"
                    aria-pressed={value === name}
                    key={value}
                    onClick={() => setName(value)}
                  >
                    {value}
                  </button>
                ))}
              </div>
              <label>
                状态日期
                <input type="date" required value={day} onChange={(e) => setDay(e.target.value)} />
              </label>
            </>
          )}
          <label>
            返修截止日（选填）
            <input
              type="date"
              value={due}
              onChange={(e) => {
                setDue(e.target.value)
                if (e.target.value !== original?.revisionDueDate) setCompleted(false)
              }}
            />
          </label>
          {(due || original) && (
            <label className="paper-check">
              <input
                type="checkbox"
                checked={completed}
                onChange={(e) => setCompleted(e.target.checked)}
              />
              返修已完成
            </label>
          )}
          <label className="paper-check">
            <input type="checkbox" checked={ended} onChange={(e) => setEnded(e.target.checked)} />
            已结束
          </label>
          {(original || title || journal || manuscriptId) && <ErrorMessage error={error} />}
          <button type="submit" className="button primary full" disabled={busy}>
            {busy ? '正在保存…' : action.kind === 'stage' ? '保存进度' : '保存投稿'}
          </button>
          {stage &&
            (deleting ? (
              <Confirm
                text="删除这条进度？论文和其他进度会保留。"
                accept={() => void save(true)}
                cancel={() => setDeleting(false)}
                busy={busy}
              />
            ) : (
              <button
                type="button"
                disabled={busy}
                className="button danger full"
                onClick={() => setDeleting(true)}
              >
                删除进度
              </button>
            ))}
          <p className="field-note">保存到本机后，点「更新」同步到电脑。</p>
        </fieldset>
      </form>
    </Editor>
  )
}
