import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Bell, CheckCircle2, Plus, Trash2 } from 'lucide-react'
import type { Submission, SubmissionInput, SubmissionStageInput } from '../../../shared/types'
import { submissionSchema } from '../../../domain/submissions'
import { localDay } from '../../../shared/arxiv'
import { useSubmissions } from '../../stores/submissions'
import { Button } from '../ui/button'
import { ConfirmDialog, Dialog } from '../ui/dialog'
import { DraftCloseDialog } from '../ui/DraftCloseDialog'
import { clearDraft, readDraft, writeDraft } from '../../lib/drafts'
import { useWorkbench } from '../../stores/workbench'
import { useLibrary } from '../../stores/library'

import { SegmentedControl } from '../ui/SegmentedControl'
import { ReviewEditor, type SubmissionDraft } from './ReviewEditor'

const sections = { info: '稿件信息', stages: '投稿进度', reviews: '审稿与回复' } as const
export type SubmissionSection = keyof typeof sections

export function SubmissionDialog({
  submission,
  onClose,
  onSaved,
  initialSection = 'info',
  reviewId
}: {
  submission?: Submission
  onClose: () => void
  onSaved?: (item: Submission) => void
  initialSection?: SubmissionSection
  reviewId?: string
}) {
  const [section, setSection] = useState<SubmissionSection>(initialSection)
  const body = useRef<HTMLDivElement>(null)
  const choose = (next: SubmissionSection) => {
    setSection(next)
    if (body.current) body.current.scrollTop = 0
  }
  const draftKey = `submission.${submission?.id ?? 'new'}`
  const initialDraft = useRef<SubmissionInput>(
    submission
      ? {
          title: submission.title,
          journal: submission.journal,
          manuscriptId: submission.manuscriptId,
          stages: submission.stages.map(({ id, name, occurredOn }) => ({ id, name, occurredOn })),
          revisionDueDate: submission.revisionDueDate,
          reminderEnabled: submission.reminderEnabled,
          reminderDays: submission.reminderDays,
          notes: submission.notes,
          revisionCompleted: submission.revisionCompleted,
          ended: submission.ended,
          projectId: submission.projectId,
          manuscriptPaperId: submission.manuscriptPaperId,
          manuscriptGroupId: submission.manuscriptGroupId,
          sourceSubmissionId: submission.sourceSubmissionId,
          reviewItems: submission.reviewItems
        }
      : {
          title: '',
          journal: '',
          manuscriptId: '',
          stages: [],
          revisionDueDate: null,
          reminderEnabled: true,
          reminderDays: 3,
          notes: '',
          revisionCompleted: false,
          ended: false,
          projectId: null,
          manuscriptPaperId: null,
          sourceSubmissionId: null,
          reviewItems: []
        }
  )
  const [draft, setDraft] = useState<SubmissionDraft>(
    () => readDraft<SubmissionDraft>(draftKey)?.value ?? initialDraft.current
  )
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [remove, setRemove] = useState(false)
  const [closePrompt, setClosePrompt] = useState(false)
  const allProjects = useWorkbench((state) => state.projects)
  const projects = allProjects.filter((project) => !project.archivedAt)
  const allPapers = useLibrary((state) => state.papers)
  const papers = allPapers.filter((paper) => paper.collection !== 'arxiv')
  const submissions = useSubmissions((state) => state.submissions)
  const dirty = JSON.stringify(draft) !== JSON.stringify(initialDraft.current)
  useEffect(() => {
    if (dirty) writeDraft(draftKey, draft)
    else clearDraft(draftKey)
  }, [draft, draftKey, dirty])
  const requestClose = () => {
    if (busy) return
    if (dirty) setClosePrompt(true)
    else onClose()
  }
  const patch = (input: Partial<SubmissionDraft>) =>
    setDraft((current) => ({ ...current, ...input }))
  const patchStage = (index: number, input: Partial<SubmissionStageInput>) =>
    patch({
      stages: draft.stages.map((stage, own) => (own === index ? { ...stage, ...input } : stage))
    })
  const appendStage = () => {
    const today = localDay()
    const latest = draft.stages.at(-1)?.occurredOn ?? ''
    patch({ stages: [...draft.stages, { name: '', occurredOn: latest > today ? latest : today }] })
    requestAnimationFrame(() => {
      const row = body.current?.querySelector('.submission-stage-row:last-child')
      row?.scrollIntoView({ block: 'nearest' })
      row?.querySelector('input')?.focus({ preventScroll: true })
    })
  }
  const moveStage = (index: number, offset: -1 | 1) => {
    const stages = [...draft.stages],
      target = index + offset
    if (!stages[index] || !stages[target]) return
    ;[stages[index], stages[target]] = [stages[target]!, stages[index]!]
    patch({ stages })
  }
  return (
    <>
      <Dialog
        open
        className="submission-dialog"
        title={submission ? '更新投稿记录' : '新增投稿记录'}
        onOpenChange={(open) => {
          if (!open) requestClose()
        }}
      >
        {submission && (
          <p className="submission-form-title" title={submission.title}>
            {submission.title}
          </p>
        )}
        <SegmentedControl label="投稿编辑分区" value={section}>
          {(Object.keys(sections) as SubmissionSection[]).map((key) => (
            <button
              type="button"
              key={key}
              aria-pressed={section === key}
              onClick={() => choose(key)}
            >
              {sections[key]}
            </button>
          ))}
        </SegmentedControl>
        <form
          className="project-form"
          noValidate
          onSubmit={async (event) => {
            event.preventDefault()
            if (busy) return
            const { taskReviews, reviewImport, ...input } = draft
            if (reviewImport?.trim()) {
              choose('reviews')
              setError('请将导入内容添加到返修事项，或清空导入框。')
              return
            }
            if (taskReviews?.length && !draft.projectId) {
              choose('info')
              setError('请选择关联研究项目，以便保存返修任务。')
              return
            }
            const parsed = submissionSchema.safeParse(input)
            if (!parsed.success) {
              const issue = parsed.error.issues[0]
              const key = issue?.path[0]
              choose(
                key === 'reviewItems'
                  ? 'reviews'
                  : key === 'stages' || key === 'revisionDueDate'
                    ? 'stages'
                    : 'info'
              )
              setError(issue?.message ?? '请检查填写内容。')
              requestAnimationFrame(() => {
                const index = issue?.path[1]
                const invalid =
                  typeof index === 'number'
                    ? body.current?.querySelectorAll<HTMLElement>(
                        key === 'reviewItems' ? '.submission-review-row' : '.submission-stage-row'
                      )[index]
                    : null
                invalid
                  ?.querySelector<HTMLButtonElement>('.review-fold[aria-expanded="false"]')
                  ?.click()
                invalid?.scrollIntoView({ block: 'nearest' })
              })
              return
            }
            setBusy(true)
            setError('')
            try {
              const result = submission
                ? await window.workbench.updateSubmission(submission.id, parsed.data, taskReviews)
                : await window.workbench.createSubmission(parsed.data, taskReviews)
              if (!result.ok) {
                setError(result.error.message)
                return
              }
              clearDraft(draftKey)
              await useSubmissions.getState().load()
              onSaved?.(result.data)
              onClose()
            } catch {
              setError('投稿记录未能保存，请重试。')
            } finally {
              setBusy(false)
            }
          }}
        >
          <div className="submission-edit-body" ref={body}>
            <div className="submission-edit-section" hidden={section !== 'info'}>
              {' '}
              <label className="field">
                论文标题
                <textarea
                  aria-label="投稿论文标题"
                  value={draft.title}
                  rows={2}
                  required
                  maxLength={1000}
                  onChange={(event) => patch({ title: event.target.value })}
                />
              </label>
              <div className="field-pair">
                <label className="field">
                  期刊 / 会议
                  <input
                    aria-label="投稿期刊或会议"
                    value={draft.journal}
                    required
                    maxLength={500}
                    placeholder="填写本次投稿的期刊或会议"
                    onChange={(event) => patch({ journal: event.target.value })}
                  />
                </label>
                <label className="field">
                  稿件编号
                  <input
                    aria-label="稿件编号"
                    value={draft.manuscriptId}
                    maxLength={200}
                    placeholder="可选，例如期刊系统分配的编号"
                    onChange={(event) => patch({ manuscriptId: event.target.value })}
                  />
                </label>
              </div>
              {!submission && (
                <div className="first-progress">
                  <label>
                    <input
                      type="checkbox"
                      checked={draft.stages.length > 0}
                      disabled={draft.stages.length > 1}
                      onChange={(event) =>
                        patch({
                          stages: event.target.checked
                            ? [{ name: 'Submitted', occurredOn: localDay() }]
                            : []
                        })
                      }
                    />
                    登记首次进度
                  </label>
                  {draft.stages[0] && (
                    <div className="field-pair">
                      <label className="field">
                        状态名称
                        <input
                          aria-label="首条进度名称"
                          list="submission-suggestions"
                          maxLength={160}
                          value={draft.stages[0].name}
                          onChange={(event) => patchStage(0, { name: event.target.value })}
                        />
                      </label>
                      <label className="field">
                        状态日期
                        <input
                          aria-label="首条进度日期"
                          type="date"
                          value={draft.stages[0].occurredOn}
                          onChange={(event) => patchStage(0, { occurredOn: event.target.value })}
                        />
                      </label>
                    </div>
                  )}
                </div>
              )}
              {!submission && submissions.length > 0 && (
                <label className="field">
                  沿用已有稿件信息
                  <select
                    aria-label="转投来源"
                    value={draft.sourceSubmissionId ?? ''}
                    onChange={(event) => {
                      const source = submissions.find((item) => item.id === event.target.value)
                      if (!source) {
                        patch({ sourceSubmissionId: null, manuscriptGroupId: undefined })
                        return
                      }
                      patch({
                        sourceSubmissionId: source.id,
                        manuscriptGroupId: source.manuscriptGroupId,
                        title: source.title,
                        projectId: source.projectId,
                        manuscriptPaperId: source.manuscriptPaperId
                      })
                    }}
                  >
                    <option value="">新稿件</option>
                    {submissions.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.title} · {item.journal}
                      </option>
                    ))}
                  </select>
                  <small>仅复用稿件信息，本轮进展单独记录。</small>
                </label>
              )}
              <div className="field-pair">
                <label className="field">
                  关联研究项目
                  <select
                    value={draft.projectId ?? ''}
                    onChange={(event) => patch({ projectId: event.target.value || null })}
                  >
                    <option value="">暂不关联</option>
                    {projects.map((project) => (
                      <option key={project.id} value={project.id}>
                        {project.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="field">
                  关联稿件 / 文献
                  <select
                    value={draft.manuscriptPaperId ?? ''}
                    onChange={(event) => patch({ manuscriptPaperId: event.target.value || null })}
                  >
                    <option value="">暂不关联</option>
                    {papers.map((paper) => (
                      <option key={paper.id} value={paper.id}>
                        {paper.title}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <label className="field">
                备注
                <textarea
                  aria-label="投稿备注"
                  rows={2}
                  value={draft.notes}
                  maxLength={50000}
                  placeholder="记录审稿意见、返修重点或转投原因…"
                  onChange={(event) => patch({ notes: event.target.value })}
                />
              </label>
            </div>
            <div className="submission-edit-section" hidden={section !== 'stages'}>
              {' '}
              <fieldset className="submission-stage-editor">
                <legend>投稿状态</legend>
                <div className="stage-editor-head">
                  <p className="field-hint">按日期先后填写。同一天的状态可用箭头调整顺序。</p>
                  <Button onClick={appendStage}>
                    <Plus size={15} />
                    添加状态
                  </Button>
                </div>
                {draft.stages.length ? (
                  <div className="submission-stage-rows">
                    {draft.stages.map((stage, index) => (
                      <div className="submission-stage-row" key={stage.id ?? `new-${index}`}>
                        <span className="submission-stage-number">{index + 1}</span>
                        <label className="field">
                          状态名称
                          <input
                            aria-label={`状态 ${index + 1} 名称`}
                            value={stage.name}
                            list="submission-suggestions"
                            required
                            maxLength={160}
                            placeholder={
                              index === 0 ? '例如 Submitted to Journal' : '例如 With editor'
                            }
                            onChange={(event) => patchStage(index, { name: event.target.value })}
                          />
                        </label>
                        <label className="field submission-stage-date">
                          状态日期
                          <input
                            aria-label={`状态 ${index + 1} 日期`}
                            type="date"
                            required
                            value={stage.occurredOn}
                            onChange={(event) =>
                              patchStage(index, { occurredOn: event.target.value })
                            }
                          />
                        </label>
                        <div className="submission-stage-row-actions">
                          <Button
                            variant="ghost"
                            className="icon-button"
                            aria-label={`上移状态 ${index + 1}`}
                            title="上移"
                            disabled={index === 0}
                            onClick={() => moveStage(index, -1)}
                          >
                            <ArrowUp size={15} />
                          </Button>
                          <Button
                            variant="ghost"
                            className="icon-button"
                            aria-label={`下移状态 ${index + 1}`}
                            title="下移"
                            disabled={index === draft.stages.length - 1}
                            onClick={() => moveStage(index, 1)}
                          >
                            <ArrowDown size={15} />
                          </Button>
                          <Button
                            variant="ghost"
                            className="icon-button danger-text"
                            aria-label={`删除状态 ${index + 1}`}
                            title="删除状态"
                            onClick={() =>
                              patch({ stages: draft.stages.filter((_, own) => own !== index) })
                            }
                          >
                            <Trash2 size={15} />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="submission-stage-empty">暂无状态</p>
                )}
                <datalist id="submission-suggestions">
                  {[
                    'Submitted',
                    'With editor',
                    'Under review',
                    'Major revision',
                    'Minor revision',
                    'Resubmitted',
                    'Accepted',
                    'Rejected'
                  ].map((label) => (
                    <option value={label} key={label} />
                  ))}
                </datalist>
              </fieldset>
              <div className="submission-reminder-fields">
                <label className="field">
                  返修截止日期
                  <input
                    aria-label="返修截止日期"
                    type="date"
                    value={draft.revisionDueDate ?? ''}
                    onChange={(event) =>
                      patch({
                        revisionDueDate: event.target.value || null,
                        revisionCompleted: false
                      })
                    }
                  />
                </label>
                <div className="submission-reminder-options">
                  <label>
                    <Bell size={15} />
                    <span>返修提醒</span>
                    <input
                      aria-label="启用返修提醒"
                      type="checkbox"
                      role="switch"
                      checked={draft.reminderEnabled}
                      onChange={(event) => patch({ reminderEnabled: event.target.checked })}
                    />
                  </label>
                  <select
                    aria-label="返修提前提醒天数"
                    disabled={!draft.reminderEnabled}
                    value={draft.reminderDays}
                    onChange={(event) => patch({ reminderDays: Number(event.target.value) })}
                  >
                    <option value={0}>截止当天</option>
                    <option value={1}>提前 1 天</option>
                    <option value={3}>提前 3 天</option>
                    <option value={7}>提前 7 天</option>
                    {![0, 1, 3, 7].includes(draft.reminderDays) && (
                      <option value={draft.reminderDays}>提前 {draft.reminderDays} 天</option>
                    )}
                  </select>
                </div>
                <p className="field-hint">应用运行时发送提醒。</p>
              </div>
              <div className="submission-state-switches">
                <label>
                  <input
                    type="checkbox"
                    checked={draft.revisionCompleted ?? false}
                    onChange={(event) => patch({ revisionCompleted: event.target.checked })}
                  />
                  <span>
                    <CheckCircle2 size={15} />
                    本轮返修已完成<small>停止本轮返修提醒</small>
                  </span>
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={draft.ended ?? false}
                    onChange={(event) => patch({ ended: event.target.checked })}
                  />
                  <span>
                    <CheckCircle2 size={15} />
                    投稿已结束
                  </span>
                </label>
              </div>
            </div>
            <div className="submission-edit-section" hidden={section !== 'reviews'}>
              <ReviewEditor draft={draft} focusId={reviewId} update={patch} />
            </div>
          </div>
          {error && (
            <p className="field-error" role="alert">
              {error}
            </p>
          )}
          <div className="dialog-actions">
            {submission && (
              <Button
                variant="ghost"
                className="danger-text push-right"
                disabled={busy}
                onClick={() => setRemove(true)}
              >
                <Trash2 size={14} />
                删除记录
              </Button>
            )}
            <Button disabled={busy} onClick={requestClose}>
              取消
            </Button>
            <Button variant="primary" type="submit" disabled={busy}>
              {busy ? '正在保存…' : '保存投稿记录'}
            </Button>
          </div>
        </form>
      </Dialog>
      <DraftCloseDialog
        open={closePrompt}
        onContinue={() => setClosePrompt(false)}
        onKeep={() => {
          writeDraft(draftKey, draft)
          setClosePrompt(false)
          onClose()
        }}
        onDiscard={() => {
          clearDraft(draftKey)
          setClosePrompt(false)
          onClose()
        }}
      />
      <ConfirmDialog
        open={remove}
        busy={busy}
        title="删除这条投稿记录？"
        description="该记录及阶段变更时间线将一起删除。已发表成果和文献库中的 PDF 不受影响。"
        onClose={() => setRemove(false)}
        onConfirm={async () => {
          if (!submission) return
          setBusy(true)
          try {
            const result = await window.workbench.deleteSubmission(submission.id)
            if (!result.ok) {
              setError(result.error.message)
              setRemove(false)
              return
            }
            await useSubmissions.getState().load()
            onClose()
          } catch {
            setError('删除未完成，请重试。')
            setRemove(false)
          } finally {
            setBusy(false)
          }
        }}
      />
    </>
  )
}
