import { useEffect, useRef, useState } from 'react'
import { ChevronDown, FileText, Link, Plus, Trash2, Upload } from 'lucide-react'
import type { RevisionItem, SubmissionInput } from '../../../shared/types'
import { splitReviews } from '../../../domain/submission-reviews'
import { useWorkbench } from '../../stores/workbench'
import { Button } from '../ui/button'

export type SubmissionDraft = SubmissionInput & { reviewImport?: string; taskReviews?: string[] }

export function ReviewEditor({
  draft,
  focusId,
  update
}: {
  draft: SubmissionDraft
  focusId?: string
  update: (fields: Partial<SubmissionDraft>) => void
}) {
  const text = draft.reviewImport ?? ''
  const taskReviews = draft.taskReviews ?? []
  const change = (reviewItems: RevisionItem[]) => update({ reviewItems })
  const items = draft.reviewItems ?? []
  const tasks = useWorkbench((state) => state.tasks)
  const [target, setTarget] = useState(focusId)
  const [importing, setImporting] = useState(!!text)
  const [error, setError] = useState('')
  const file = useRef<HTMLInputElement>(null)
  const selected = useRef<HTMLTextAreaElement>(null)
  const parsed = splitReviews(text)

  useEffect(() => {
    if (!target || !selected.current) return
    selected.current.focus({ preventScroll: true })
    selected.current.closest('.submission-review-row')?.scrollIntoView({ block: 'nearest' })
  }, [target])

  const patch = (id: string, fields: Partial<RevisionItem>) =>
    change(items.map((review) => (review.id === id ? { ...review, ...fields } : review)))
  const append = (comments: { reviewer: string; content: string }[], imported = false) => {
    const additions = comments.map((comment) => ({
      ...comment,
      id: crypto.randomUUID(),
      completed: false,
      materialLink: '',
      taskId: null
    }))
    update({
      reviewItems: [...items, ...additions],
      ...(imported ? { reviewImport: undefined } : {})
    })
    setTarget(additions[0]?.id)
  }
  return (
    <fieldset className="submission-review-editor">
      <legend>返修事项</legend>
      <div className="review-editor-tools">
        <Button
          disabled={items.length >= 100}
          onClick={() => append([{ reviewer: items.at(-1)?.reviewer ?? '', content: '' }])}
        >
          <Plus size={15} />
          添加返修事项
        </Button>
        <Button
          variant="ghost"
          aria-expanded={importing || !!text}
          onClick={() => setImporting(!importing)}
          disabled={!!text}
        >
          <FileText size={15} />
          批量导入意见
        </Button>
        <span>
          {items.filter((review) => review.completed).length}/{items.length} 已完成
        </span>
      </div>
      {(importing || !!text) && (
        <div className="review-import">
          <label className="field">
            粘贴审稿意见
            <textarea
              value={text}
              rows={6}
              onChange={(e) => {
                update({ reviewImport: e.target.value || undefined })
                setError('')
              }}
              placeholder={
                'Reviewer 1\n1. 请补充对比实验。\n2. 请说明采样方法。\n\n审稿人 2\n1. 解释图 3 的标记。'
              }
            />
          </label>
          <p className="field-hint">
            可用 Reviewer 1 或审稿人 1 分组，按编号、项目符号或空行拆分。添加后可逐条编辑。
          </p>
          <input
            type="file"
            hidden
            ref={file}
            accept=".md,.txt,text/plain,text/markdown"
            onChange={async (e) => {
              const source = e.currentTarget.files?.[0]
              e.currentTarget.value = ''
              if (!source) return
              try {
                const content = await source.text()
                update({ reviewImport: text ? text + '\n\n' + content : content })
                setError('')
              } catch {
                setError('未能读取文件，请粘贴审稿意见。')
              }
            }}
          />
          <div className="review-editor-tools">
            <Button onClick={() => file.current?.click()}>
              <Upload size={15} />
              选择 TXT 或 MD
            </Button>
            <Button
              variant="primary"
              disabled={!parsed.length || parsed.length + items.length > 100}
              onClick={() => {
                append(parsed, true)
                setError('')
                setImporting(false)
              }}
            >
              添加 {parsed.length} 条意见
            </Button>
          </div>
          {parsed.length + items.length > 100 && (
            <p className="field-error">每篇最多 100 条，当前还可添加 {100 - items.length} 条。</p>
          )}
          {error && (
            <p role="alert" className="field-error">
              {error}
            </p>
          )}
        </div>
      )}
      {!items.length && !importing && (
        <p className="field-hint">逐条记录审稿意见和回复，保存后可按审稿人导出回复信。</p>
      )}
      {items.map((review, index) => {
        const task = tasks.find((t) => t.id === review.taskId)
        const pending = taskReviews.includes(review.id)
        const expanded = review.id === target || (!target && index === 0)
        return (
          <div className="submission-review-row" data-expanded={expanded} key={review.id}>
            <div className="review-row-header">
              <label>
                <input
                  aria-label={'返修事项 ' + (index + 1) + ' 完成状态'}
                  type="checkbox"
                  checked={review.completed}
                  onChange={(e) => patch(review.id, { completed: e.target.checked })}
                />
                事项 {index + 1}
              </label>
              <button
                type="button"
                className="review-fold"
                aria-expanded={expanded}
                aria-label={'编辑返修事项 ' + (index + 1)}
                onClick={() => setTarget(expanded ? 'closed' : review.id)}
              >
                <span>
                  {expanded
                    ? review.reviewer || '审稿意见'
                    : [review.reviewer, review.content].filter(Boolean).join(' · ') || '填写意见'}
                </span>
                <ChevronDown size={15} />
              </button>
              <Button
                variant="ghost"
                className="danger-text"
                aria-label={'移除返修事项 ' + (index + 1)}
                onClick={() =>
                  update({
                    reviewItems: items.filter((entry) => entry.id !== review.id),
                    taskReviews: taskReviews.filter((id) => id !== review.id)
                  })
                }
              >
                <Trash2 size={14} />
                移除
              </Button>
            </div>
            <div className="review-fields" hidden={!expanded}>
              <label className="field">
                审稿人
                <input
                  maxLength={100}
                  value={review.reviewer}
                  placeholder="例如 Reviewer 2"
                  onChange={(e) => patch(review.id, { reviewer: e.target.value })}
                />
              </label>
              <label className="field review-link">
                <span>
                  <Link size={13} />
                  材料链接
                </span>
                <input
                  maxLength={2000}
                  value={review.materialLink}
                  placeholder="文件路径或网址"
                  onChange={(e) => patch(review.id, { materialLink: e.target.value })}
                />
              </label>
              <label className="field review-content">
                待办内容
                <textarea
                  rows={2}
                  maxLength={5000}
                  value={review.content}
                  ref={review.id === target && !review.content ? selected : undefined}
                  placeholder="审稿意见或待修改内容"
                  onChange={(e) => patch(review.id, { content: e.target.value })}
                />
              </label>
              <label className="field review-response">
                回复
                <textarea
                  rows={3}
                  maxLength={20000}
                  value={review.response ?? ''}
                  ref={review.id === target && !!review.content ? selected : undefined}
                  placeholder="写下修改说明和对应页码，导出时会与意见配对。"
                  onChange={(e) => patch(review.id, { response: e.target.value })}
                />
              </label>
              <div className="submission-review-actions">
                {task ? (
                  <span>{task.status === 'completed' ? '关联任务已完成' : '已关联研究任务'}</span>
                ) : (
                  <label>
                    <input
                      type="checkbox"
                      checked={pending}
                      disabled={!pending && !draft.projectId}
                      onChange={(e) =>
                        update({
                          taskReviews: e.target.checked
                            ? [...taskReviews, review.id]
                            : taskReviews.filter((id) => id !== review.id)
                        })
                      }
                    />
                    保存时同步为任务
                  </label>
                )}
                {!task && !draft.projectId && <span>先在稿件信息中选择研究项目</span>}
              </div>
            </div>
          </div>
        )
      })}
      {items.length > 1 && (
        <Button
          disabled={items.length >= 100}
          onClick={() => append([{ reviewer: items.at(-1)?.reviewer ?? '', content: '' }])}
        >
          <Plus size={15} />
          继续添加
        </Button>
      )}
    </fieldset>
  )
}
