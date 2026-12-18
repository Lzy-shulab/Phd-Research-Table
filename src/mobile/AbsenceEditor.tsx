import { useState } from 'react'
import { differenceInCalendarDays, parseISO } from 'date-fns'
import { checkinAbsenceInputSchema } from '../domain/reports'
import {
  checkinAbsenceMinutes,
  type CheckinAbsenceEntry,
  type CheckinAbsenceKind
} from '../shared/reports'
import { Confirm, Editor, ErrorMessage, formError } from './ui'
import { mobile } from './controller'

export function AbsenceEditor({
  entry,
  initialDate,
  initialKind,
  close,
  saved
}: {
  entry: CheckinAbsenceEntry | null
  initialDate: string
  initialKind: CheckinAbsenceKind
  close: () => void
  saved: (day: string) => void
}) {
  const [kind, setKind] = useState(entry?.kind ?? initialKind)
  const [start, setStart] = useState(entry?.startDate ?? initialDate)
  const [end, setEnd] = useState(entry?.endDate ?? initialDate)
  const [notes, setNotes] = useState(entry?.notes ?? '')
  const [busy, setBusy] = useState(false),
    [deleting, setDeleting] = useState(false),
    [error, setError] = useState('')
  const days =
    start && end ? Math.max(0, differenceInCalendarDays(parseISO(end), parseISO(start)) + 1) : 0
  const label = kind === 'trip' ? '出差' : '请假'
  const save = async (remove: boolean) => {
    setBusy(true)
    setError('')
    try {
      const id = entry?.id ?? crypto.randomUUID()
      const item = remove
        ? null
        : {
            ...checkinAbsenceInputSchema.parse({ startDate: start, endDate: end, kind, notes }),
            id,
            createdAt: entry?.createdAt ?? new Date().toISOString()
          }
      await mobile.edit('absence', id, item, entry)
      saved(remove ? initialDate : start)
    } catch (e) {
      setError(formError(e))
      setBusy(false)
    }
  }
  return (
    <Editor title={(entry ? '编辑' : '登记') + label} close={close}>
      <form
        className="edit-form"
        onSubmit={(e) => {
          e.preventDefault()
          void save(false)
        }}
      >
        <div className="segments two" role="group" aria-label="登记类型">
          <button type="button" aria-pressed={kind === 'trip'} onClick={() => setKind('trip')}>
            出差
          </button>
          <button type="button" aria-pressed={kind === 'leave'} onClick={() => setKind('leave')}>
            请假
          </button>
        </div>
        <div className="form-pair">
          <label>
            开始日期
            <input
              type="date"
              required
              value={start}
              onChange={(e) => {
                const next = e.target.value
                if (start === end || end < next) setEnd(next)
                setStart(next)
              }}
            />
          </label>
          <label>
            结束日期
            <input type="date" required value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
        </div>
        <div className="absence-summary">
          <strong>
            {label} {days} 天
          </strong>
          <span>目标扣减 {(days * checkinAbsenceMinutes) / 60} 小时</span>
          <p>
            包含起止日，按每天 {checkinAbsenceMinutes / 60}{' '}
            小时扣减，最低为零。期间的打卡保留，不计入累计时长。
          </p>
        </div>
        <label>
          备注（选填）
          <textarea
            maxLength={1000}
            value={notes}
            rows={3}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <ErrorMessage error={error} />
        <button type="submit" disabled={busy} className="button primary full">
          保存{label}
        </button>
        {entry && !deleting && (
          <button type="button" className="button text-danger" onClick={() => setDeleting(true)}>
            移除登记
          </button>
        )}
        {deleting && (
          <Confirm
            text="移除后将恢复这些日期的目标和原有打卡时长。"
            busy={busy}
            accept={() => void save(true)}
            cancel={() => setDeleting(false)}
          />
        )}
      </form>
    </Editor>
  )
}
