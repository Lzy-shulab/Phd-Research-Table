import { useState, type CSSProperties } from 'react'
import {
  ArrowUpRight,
  BookOpenText,
  CalendarClock,
  Check,
  ChevronRight,
  ClipboardList,
  Download,
  FileText,
  Folder,
  MessageSquareText,
  Pencil,
  Plus
} from 'lucide-react'
import type { Submission, RevisionItem } from '../../../shared/types'
import { submissionTiming } from '../../../shared/submission-tracker'
import { groupReviews } from '../../../domain/submission-reviews'
import { useSubmissions } from '../../stores/submissions'
import { useWorkbench } from '../../stores/workbench'
import { useLibrary } from '../../stores/library'
import { openPaperLink } from '../../hooks/use-record-request'
import { submissionStageColor } from '../../lib/submission-color'
import { readDraft } from '../../lib/drafts'
import { Button } from '../ui/button'
import { SubmissionRoute } from './SubmissionRoute'
import { SubmissionWebsite } from './SubmissionWebsite'
import type { SubmissionSection } from './SubmissionDialog'

type Edit = (section: SubmissionSection, reviewId?: string) => void

function ReviewList({ item, edit }: { item: Submission; edit: Edit }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const groups = groupReviews(item.reviewItems)
  const total = item.reviewItems.length
  const done = item.reviewItems.filter((review) => review.completed).length
  const replies = item.reviewItems.filter((review) => review.response?.trim()).length
  const toggle = async (review: RevisionItem) => {
    if (busy) return
    if (readDraft('submission.' + item.id)) {
      edit('reviews', review.id)
      return
    }
    setBusy(true)
    setError('')
    try {
      const result = await window.workbench.setReviewCompleted(
        item.id,
        review.id,
        !review.completed
      )
      if (!result.ok) setError(result.error.message)
      else await useSubmissions.getState().load()
    } catch {
      setError('返修进度未能保存，请重试。')
    } finally {
      setBusy(false)
    }
  }
  const exportLetter = async () => {
    setBusy(true)
    setError('')
    try {
      const result = await window.workbench.exportResponseLetter(item.id)
      if (!result.ok) setError(result.error.message)
      else if (result.data) useWorkbench.getState().notify('回复信已导出', 'info')
    } catch {
      setError('回复信未能导出，请重试。')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="detail-block submission-reviews">
      <div className="detail-section-heading">
        <h3>审稿意见</h3>
        {total > 0 && (
          <span className="review-ratio">
            <progress aria-label="返修完成进度" max={total} value={done} />
            {done}/{total} 已完成
          </span>
        )}
        <div className="detail-actions">
          <button onClick={() => edit('reviews')}>
            <Plus size={15} />
            {total ? '管理意见' : '添加审稿意见'}
          </button>
          {total > 0 && (
            <button
              disabled={busy}
              onClick={() => void exportLetter()}
              title="按审稿人导出已保存的意见和回复，未写回复的位置会保留占位文字"
            >
              <Download size={15} />
              {replies < total ? '导出回复信草稿' : '导出回复信'}
            </button>
          )}
        </div>
      </div>
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      {groups.map((group) => (
        <details key={group.reviewer} className="review-group" open>
          <summary>
            <ChevronRight size={15} />
            <strong>{group.reviewer || '未分组'}</strong>
            <span>
              {group.items.filter((review) => review.completed).length}/{group.items.length}
            </span>
          </summary>
          <ul>
            {group.items.map((review) => (
              <li key={review.id} data-done={review.completed}>
                <label className="review-check">
                  <input
                    type="checkbox"
                    checked={review.completed}
                    disabled={busy}
                    aria-label={'完成返修 ' + review.content}
                    onChange={() => void toggle(review)}
                  />
                  <span aria-hidden="true">
                    {review.completed && <Check size={13} strokeWidth={3} />}
                  </span>
                </label>
                <button className="review-read" onClick={() => edit('reviews', review.id)}>
                  <span>{review.content}</span>
                  <small>
                    {review.taskId && <ClipboardList size={14} />}
                    <MessageSquareText size={14} />
                    {review.response?.trim() ? '查看回复' : '写回复'}
                  </small>
                </button>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </section>
  )
}

export function SubmissionDetail({
  item,
  today,
  edit,
  reveal
}: {
  item: Submission
  today: string
  edit: Edit
  reveal: (id: string) => void
}) {
  const { current, start, startLabel, totalText, ageText, deadline, dueText, days } =
    submissionTiming(item, today)
  const project = useWorkbench((state) => state.projects.find((p) => p.id === item.projectId))
  const paper = useLibrary((state) => state.papers.find((p) => p.id === item.manuscriptPaperId))
  const others = useSubmissions((state) => state.submissions)
    .filter((entry) => entry.manuscriptGroupId === item.manuscriptGroupId && entry.id !== item.id)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const addPublication = () =>
    useWorkbench.getState().openRecord({
      section: 'outputs',
      id: 'new',
      seed: {
        sourceSubmissionId: item.id,
        values: {
          title: item.title,
          journal: item.journal,
          notes: '来源投稿：' + item.journal + (item.manuscriptId ? ' · ' + item.manuscriptId : '')
        }
      }
    })
  return (
    <article className="submission-detail" data-testid="submission-card" aria-label="稿件详情">
      <div className="submission-detail-inner">
        <div className="detail-heading">
          <div className="detail-state">
            <span
              className="submission-status"
              style={{ '--stage-color': submissionStageColor(item.currentStage) } as CSSProperties}
            >
              <i className="submission-status-dot" aria-hidden="true" />
              {item.currentStage || '暂无状态'}
            </span>
            {ageText && (
              <span className="stage-age" title={current?.occurredOn}>
                {ageText}
              </span>
            )}
            {item.ended ? (
              <span>投稿已结束</span>
            ) : (
              item.revisionCompleted && <span>返修已完成</span>
            )}
          </div>
          <Button
            variant="default"
            onClick={() => edit('stages')}
            aria-label={'更新投稿 ' + item.title}
          >
            <Pencil size={15} />
            更新进展
          </Button>
        </div>
        <h2 className="submission-title">{item.title}</h2>
        <div className="detail-venue">
          <BookOpenText size={16} />
          <span>{item.journal}</span>
          <button type="button" onClick={() => edit('info')} title="编辑稿件信息">
            <Pencil size={14} />
            编辑信息
          </button>
        </div>
        <dl className="submission-details">
          <div className="submission-key-detail">
            <dt>{start ? startLabel : '投稿时间'}</dt>
            <dd>
              <strong>
                {start ? <time dateTime={start.occurredOn}>{start.occurredOn}</time> : '尚未投稿'}
              </strong>
              {totalText && <span>{totalText}</span>}
            </dd>
          </div>
          <div className="submission-key-detail submission-manuscript">
            <dt>稿号</dt>
            <dd>
              <strong>{item.manuscriptId || '未填写'}</strong>
            </dd>
          </div>
          {project && (
            <div className="submission-key-detail">
              <dt>所属项目</dt>
              <dd>
                <Folder size={15} />
                {project.name}
              </dd>
            </div>
          )}
        </dl>
        {deadline && (
          <button
            className="submission-deadline"
            data-late={days! < 0}
            onClick={() => edit('stages')}
          >
            <CalendarClock size={18} />
            <span>返修截止</span>
            <time dateTime={deadline}>{deadline}</time>
            <small>
              {item.reminderEnabled
                ? item.reminderDays
                  ? '提前 ' + item.reminderDays + ' 天提醒'
                  : '当天提醒'
                : '未开启提醒'}
            </small>
            <strong>{dueText}</strong>
            <ChevronRight size={15} />
          </button>
        )}
        <section className="detail-block detail-history">
          <div className="detail-section-heading">
            <h3>投稿历程</h3>
            <span>{item.stages.length} 条进度</span>
            {current && (
              <time className="last-event" dateTime={current.occurredOn}>
                最近进展 {current.occurredOn}
              </time>
            )}
            <div className="submission-tools" data-connected={!!item.connection}>
              <SubmissionWebsite submission={item} reload={useSubmissions.getState().load} />
            </div>
          </div>
          {current ? (
            <SubmissionRoute submission={item} today={today} />
          ) : (
            <p className="submission-empty-stage">暂无状态记录</p>
          )}
        </section>
        <ReviewList item={item} edit={edit} />
        {item.notes && (
          <section className="detail-block">
            <div className="detail-section-heading">
              <h3>备注</h3>
              <div className="detail-actions">
                <button onClick={() => edit('info')}>
                  <Pencil size={14} />
                  编辑
                </button>
              </div>
            </div>
            <p className="submission-notes">{item.notes}</p>
          </section>
        )}
        {(paper || others.length > 0 || item.ended) && (
          <section className="detail-block related-submissions">
            <h3>关联记录</h3>
            {paper && (
              <button onClick={() => openPaperLink(paper)}>
                <FileText size={16} />
                <span>{paper.title}</span>
                <ArrowUpRight size={15} />
              </button>
            )}
            {others.map((record) => (
              <button key={record.id} onClick={() => reveal(record.id)}>
                <ArrowUpRight size={15} />
                <span>
                  {record.journal} · {record.currentStage || '暂无状态'}
                </span>
                <time>{record.submittedDate}</time>
              </button>
            ))}
            {item.ended && (
              <button onClick={addPublication}>
                <Plus size={16} />
                带入信息登记成果
              </button>
            )}
          </section>
        )}
      </div>
    </article>
  )
}
