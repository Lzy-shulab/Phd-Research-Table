import { useState } from 'react'
import {
  CalendarBlank,
  CaretLeft,
  CaretRight,
  GraduationCap,
  Notebook,
  PencilSimple,
  Plus
} from '@phosphor-icons/react'
import { stipendInputSchema, stipendYear } from '../domain/reports'
import { localDay } from '../shared/arxiv'
import type { StipendEntry } from '../shared/reports'
import { mobile } from './controller'
import { changePeriod, monthHeading, shortDay } from './dates'
import { formatPay, parseCents, signedPay } from './tutoring'
import { TutoringPage } from './TutoringPage'
import { Confirm, Editor, ErrorMessage, formError } from './ui'

export function AllowancePage({
  userId,
  stipends,
  research,
  setResearch
}: {
  userId: string
  stipends: StipendEntry[]
  research: boolean
  setResearch: (active: boolean) => void
}) {
  return (
    <>
      <div className="segments two allowance-switch" role="group" aria-label="津贴类型">
        <button aria-pressed={!research} onClick={() => setResearch(false)}>
          <GraduationCap size={19} />
          家教
        </button>
        <button aria-pressed={research} onClick={() => setResearch(true)}>
          <Notebook size={18} />
          科研津贴
        </button>
      </div>
      <div hidden={research} className="tutoring-pane split-pane" data-direction="previous">
        <TutoringPage userId={userId} stipends={stipends} />
      </div>
      <div hidden={!research} className="split-pane" data-direction="next">
        <ResearchStipends entries={stipends} />
      </div>
    </>
  )
}

function ResearchStipends({ entries }: { entries: StipendEntry[] }) {
  const [chosen, setChosen] = useState<string | null>(null)
  const [editing, setEditing] = useState<StipendEntry | 'new' | null>(null)
  const today = localDay()
  const latest = entries.reduce(
    (date, entry) => (entry.receivedOn > date ? entry.receivedOn : date),
    ''
  )
  const date =
    chosen ??
    (latest && !entries.some((item) => item.receivedOn.startsWith(today.slice(0, 7)))
      ? latest
      : today)
  const year = Number(date.slice(0, 4)),
    month = Number(date.slice(5, 7))
  const annual = stipendYear(entries, year)
  const highest = Math.max(1, ...annual.months.map((item) => item.amountCents))
  const selected = annual.months[month - 1]!
  const visible = annual.receipts
    .filter((item) => item.receivedOn.startsWith(date.slice(0, 7)))
    .sort((a, b) => b.receivedOn.localeCompare(a.receivedOn))
  const selectMonth = (m: number) =>
    setChosen(
      m === Number(today.slice(5, 7)) && year === Number(today.slice(0, 4))
        ? today
        : year + '-' + String(m).padStart(2, '0') + '-01'
    )
  return (
    <>
      <section className="earnings research-total" aria-label="科研津贴年度汇总">
        <header>
          <span>
            {year} 年到账 · {annual.receipts.length} 笔
          </span>
          <button onClick={() => setEditing('new')}>
            <Plus size={16} weight="bold" />
            记津贴
          </button>
        </header>
        <strong
          className="income-figure"
          data-digits={annual.amountCents >= 100000000 ? 'long' : 'short'}
        >
          <small>¥</small>
          {formatPay(annual.amountCents)}
        </strong>
        <div className="stipend-plot" role="group" aria-label="每月到账">
          {annual.months.map((item, i) => (
            <button
              key={i}
              aria-label={item.label + '到账 ' + formatPay(item.amountCents) + ' 元'}
              aria-pressed={month === i + 1}
              onClick={() => selectMonth(i + 1)}
            >
              <span>
                <i
                  style={{
                    height:
                      Math.max(item.amountCents ? 9 : 0, (100 * item.amountCents) / highest) + '%'
                  }}
                />
              </span>
              {i + 1}
            </button>
          ))}
        </div>
      </section>
      <section className="date-strip stipend-month">
        <header className="date-tools">
          <label className="jump-date">
            <CalendarBlank size={18} />
            {monthHeading(date)}
            <input
              aria-label="科研津贴月份"
              type="month"
              value={date.slice(0, 7)}
              onClick={(e) => e.currentTarget.showPicker?.()}
              onChange={(e) => {
                if (e.target.value) setChosen(e.target.value + '-01')
              }}
            />
          </label>
          <button className="today-link" onClick={() => setChosen(today)}>
            本月
          </button>
          <button aria-label="上一月" onClick={() => setChosen(changePeriod(date, true, -1))}>
            <CaretLeft size={18} />
          </button>
          <button aria-label="下一月" onClick={() => setChosen(changePeriod(date, true, 1))}>
            <CaretRight size={18} />
          </button>
        </header>
        <div className="stipend-subtotal">
          <span>{visible.length} 笔到账</span>
          <strong>¥{formatPay(selected.amountCents)}</strong>
        </div>
      </section>
      <div className="section-title ledger-heading">
        <h2>到账明细</h2>
      </div>
      {visible.length ? (
        <ul className="lesson-list">
          {visible.map((item) => (
            <li key={item.id}>
              <button
                aria-label={`编辑科研津贴 ${item.receivedOn} ${item.source}`}
                onClick={() => setEditing(item)}
              >
                <span className="lesson-date">
                  <b>{Number(item.receivedOn.slice(-2))}</b>
                  {month} 月
                </span>
                <span className="lesson-info">
                  <strong>{item.source}</strong>
                  <span>{item.notes || shortDay(item.receivedOn) + '到账'}</span>
                </span>
                <strong data-flow="credit">{signedPay(item.amountCents)}</strong>
                <PencilSimple size={17} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <button className="empty-action" onClick={() => setEditing('new')}>
          <Notebook size={21} />
          <span>本月没有到账记录</span>
          <b>记津贴</b>
        </button>
      )}
      <p className="source-note">
        {entries.length
          ? '点「更新」与电脑的研究报表同步科研津贴。'
          : '尚未收到科研津贴。请先在电脑「设置 → 手机同步」确认已同步的笔数，再点右上角「更新」。'}
      </p>
      {editing && (
        <StipendEditor
          item={editing === 'new' ? null : editing}
          initialDate={chosen ?? today}
          close={() => setEditing(null)}
          saved={(received) => {
            if (received) setChosen(received)
            setEditing(null)
          }}
        />
      )}
    </>
  )
}

function StipendEditor({
  item,
  initialDate,
  close,
  saved
}: {
  item: StipendEntry | null
  initialDate: string
  close: () => void
  saved: (date?: string) => void
}) {
  const [receivedOn, setDate] = useState(item?.receivedOn ?? initialDate)
  const [source, setSource] = useState(item?.source ?? '')
  const [notes, setNotes] = useState(item?.notes ?? '')
  const [cash, setCash] = useState(item ? (item.amountCents / 100).toFixed(2) : '')
  const [deleting, setDeleting] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('')
  const save = async (remove: boolean) => {
    setError('')
    setBusy(true)
    try {
      const id = item?.id ?? crypto.randomUUID()
      const next = remove
        ? null
        : {
            ...stipendInputSchema.parse({
              receivedOn,
              source: source.trim() || '科研津贴',
              amountCents: parseCents(cash),
              notes
            }),
            id,
            createdAt: item?.createdAt ?? new Date().toISOString()
          }
      await mobile.edit('stipend', id, next, item)
      saved(next?.receivedOn)
    } catch (e) {
      setError(formError(e))
      setBusy(false)
    }
  }
  return (
    <Editor title={item ? '编辑科研津贴' : '新增科研津贴'} close={close}>
      <form
        className="edit-form"
        onSubmit={(e) => {
          e.preventDefault()
          void save(false)
        }}
      >
        <label className="pay-field">
          到账金额（元）
          <span>
            <b>¥</b>
            <input
              aria-label="到账金额（元）"
              inputMode="decimal"
              required
              value={cash}
              onChange={(e) => setCash(e.target.value)}
              placeholder="0.00"
            />
          </span>
        </label>
        <label>
          到账日期
          <input
            type="date"
            required
            value={receivedOn}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label>
          来源（选填）
          <input
            maxLength={120}
            value={source}
            placeholder="科研津贴"
            onChange={(e) => setSource(e.target.value)}
          />
        </label>
        <label>
          备注（选填）
          <textarea
            rows={2}
            value={notes}
            maxLength={1000}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>
        <ErrorMessage error={error} />
        <button className="button primary full" disabled={busy}>
          保存津贴
        </button>
        {item && !deleting && (
          <button
            type="button"
            className="button text-danger"
            disabled={busy}
            onClick={() => setDeleting(true)}
          >
            删除津贴
          </button>
        )}
        {deleting && (
          <Confirm
            text="下次点更新时会同步删除电脑上的这笔津贴。"
            busy={busy}
            accept={() => void save(true)}
            cancel={() => setDeleting(false)}
          />
        )}
      </form>
    </Editor>
  )
}
