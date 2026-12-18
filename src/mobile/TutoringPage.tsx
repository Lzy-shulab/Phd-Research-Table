import { useEffect, useMemo, useState } from 'react'
import {
  ArrowUpRight,
  CaretLeft,
  CaretRight,
  Clock,
  PencilSimple,
  Plus,
  Receipt
} from '@phosphor-icons/react'
import { formatDuration, stipendYear } from '../domain/reports'
import { localDay } from '../shared/arxiv'
import type { StipendEntry } from '../shared/reports'
import { DateStrip, type DateMark } from './DateStrip'
import { DurationFields, useDuration } from './DurationFields'
import { shortDay } from './dates'
import {
  editLedger,
  formatPay,
  monthLedger,
  yearLedger,
  parseCents,
  readLessons,
  writeLessons,
  signedCell,
  signedPay,
  isMonthly,
  type Lesson
} from './tutoring'
import { Confirm, Editor, ErrorMessage, formError } from './ui'

function IncomeFigure({ cents }: { cents: number }) {
  const [whole, fraction] = formatPay(Math.abs(cents)).split('.')
  return (
    <strong
      className="income-figure"
      data-digits={whole!.length > 8 ? 'long' : whole!.length > 6 ? 'medium' : 'short'}
    >
      <small>{cents < 0 ? '-¥' : '¥'}</small>
      {whole}
      <small>.{fraction}</small>
    </strong>
  )
}

function Earnings({
  ledger,
  date,
  annualCents,
  openYear,
  add
}: {
  ledger: ReturnType<typeof monthLedger>
  date: string
  annualCents: number
  openYear: () => void
  add: () => void
}) {
  return (
    <section className="earnings tutoring-total" aria-label="家教收支汇总">
      <svg
        className="security-lines"
        viewBox="0 0 360 185"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {Array.from({ length: 27 }, (_, i) => (
          <path
            key={i}
            d={`M ${110 + i * 6} -15 C ${248 + i * 4} ${5 + 2 * i}, ${170 + 7 * i} ${182 - i * 6}, 380 ${120 - i * 2}`}
          />
        ))}
      </svg>
      <header>
        <span>
          {Number(date.slice(5, 7))} 月净收入<span className="local-tag">仅本机</span>
        </span>
        <button type="button" onClick={add}>
          <Plus weight="bold" size={16} />
          记一笔
        </button>
      </header>
      <IncomeFigure cents={ledger.cents} />
      <dl className="earnings-totals">
        <div>
          <dt>收入</dt>
          <dd className="credit-total">+{formatPay(ledger.income)}</dd>
        </div>
        <div>
          <dt>扣款</dt>
          <dd className="expense-total">
            {ledger.deduction ? '-' : ''}
            {formatPay(ledger.deduction)}
          </dd>
        </div>
        <div>
          <dt>已记课时</dt>
          <dd>{ledger.sessions ? formatDuration(ledger.minutes) : '—'}</dd>
        </div>
      </dl>
      <button className="year-link" type="button" aria-haspopup="dialog" onClick={openYear}>
        <span>{date.slice(0, 4)} 年家教净收入</span>
        <strong>
          {annualCents < 0 ? '-¥' : '¥'}
          {formatPay(Math.abs(annualCents))}
          <CaretRight size={15} weight="bold" />
        </strong>
      </button>
    </section>
  )
}

function AnnualAllowance({
  initialYear,
  items,
  stipends,
  close
}: {
  initialYear: number
  items: Lesson[]
  stipends: StipendEntry[]
  close: () => void
}) {
  const [year, setYear] = useState(initialYear)
  const tutoring = yearLedger(items, year)
  const research = stipendYear(stipends, year)
  const total = tutoring.cents + research.amountCents
  return (
    <Editor title="年度津贴" close={close}>
      <section className="earnings allowance-year" aria-label="年度津贴汇总">
        <header>
          <button aria-label="上一年" onClick={() => setYear(year - 1)}>
            <CaretLeft size={18} />
          </button>
          <span>{year} 年净收入</span>
          <button aria-label="下一年" onClick={() => setYear(year + 1)}>
            <CaretRight size={18} />
          </button>
        </header>
        <IncomeFigure cents={total} />
        <dl className="earnings-totals">
          <div>
            <dt>家教收入</dt>
            <dd className="credit-total">{signedPay(tutoring.income)}</dd>
          </div>
          <div>
            <dt>家教扣款</dt>
            <dd className="expense-total">
              {tutoring.deduction ? '-' : ''}
              {formatPay(tutoring.deduction)}
            </dd>
          </div>
          <div>
            <dt>科研津贴</dt>
            <dd className="credit-total">{signedPay(research.amountCents)}</dd>
          </div>
        </dl>
      </section>
      <div className="allowance-months">
        <table aria-label={year + ' 年每月津贴（元）'}>
          <thead>
            <tr>
              <th scope="col">月份</th>
              <th scope="col">家教净收入</th>
              <th scope="col">科研津贴</th>
              <th scope="col">合计（元）</th>
            </tr>
          </thead>
          <tbody>
            {research.months.map(({ label, amountCents }, index) => {
              const net = tutoring.months[index]!
              return (
                <tr key={label}>
                  <th scope="row">{label}</th>
                  <td>{formatPay(net)}</td>
                  <td>{formatPay(amountCents)}</td>
                  <td>{formatPay(net + amountCents)}</td>
                </tr>
              )
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row">全年</th>
              <td>{formatPay(tutoring.cents)}</td>
              <td>{formatPay(research.amountCents)}</td>
              <td>{formatPay(total)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="source-note">家教按本机记账日期统计，科研津贴按到账日期统计。</p>
    </Editor>
  )
}

export function TutoringPage({ userId, stipends }: { userId: string; stipends: StipendEntry[] }) {
  const [items, setItems] = useState<Lesson[] | null>(null)
  const [date, setDate] = useState(() => localDay())
  const [daily, setDaily] = useState(false)
  const [showYear, setShowYear] = useState(false)
  const [editing, setEditing] = useState<Lesson | 'new' | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    readLessons(userId)
      .then((values) => {
        if (live) setItems(values)
      })
      .catch(() => {
        if (live) setError('暂时无法读取本机的家教记录，请重新打开家教页。')
      })
    return () => {
      live = false
    }
  }, [userId])
  const ledger = useMemo(() => monthLedger(items ?? [], date), [items, date])
  const year = Number(date.slice(0, 4))
  const annual = useMemo(() => yearLedger(items ?? [], year), [items, year])
  const marks = new Map<string, DateMark>()
  for (const [key, value] of ledger.days) {
    marks.set(key, {
      label: `${value.count} 笔，净额 ${signedPay(value.cents)} 元`,
      text: signedCell(value.cents),
      tone: value.cents > 0 ? 'credit' : value.cents < 0 ? 'expense' : 'muted'
    })
  }
  for (const row of ledger.pending)
    for (const hint of row.suggestions ?? []) {
      const key = row.date + '-' + String(hint.day).padStart(2, '0')
      if (!marks.has(key))
        marks.set(key, {
          label: '待核对，预计 ' + signedPay(hint.cents) + ' 元',
          text: signedCell(hint.cents),
          tone: 'tentative'
        })
    }
  if (error) return <ErrorMessage error={error} />
  if (!items) return <p role="status">正在读取家教记录…</p>
  const visible = ledger.items.filter((item) => !isMonthly(item) && (!daily || item.date === date))
  const add = () => setEditing('new')
  const commit = async (entry: Lesson | null) => {
    const original = editing === 'new' ? null : editing
    const next = editLedger(items, original, entry)
    await writeLessons(userId, next)
    setItems(next)
    if (entry) {
      setDate(entry.date)
      setDaily(true)
    }
    setEditing(null)
  }
  const selected = ledger.days.get(date)?.cents ?? 0
  const provisional = marks.get(date)?.tone === 'tentative'
  const pending = ledger.pending.filter(
    (item) => !daily || item.suggestions?.some((s) => s.day === Number(date.slice(-2)))
  )
  return (
    <>
      <Earnings
        ledger={ledger}
        date={date}
        annualCents={annual.cents}
        openYear={() => setShowYear(true)}
        add={add}
      />
      {showYear && (
        <AnnualAllowance
          initialYear={year}
          items={items}
          stipends={stipends}
          close={() => setShowYear(false)}
        />
      )}
      <DateStrip
        value={date}
        month
        name="家教日历"
        marks={marks}
        onPeriod={(key) => {
          setDaily(false)
          setDate(key)
        }}
        onChange={(key, fromGrid) => {
          setDaily(true)
          setDate(key)
          if (fromGrid && marks.get(key)?.tone === 'tentative') {
            const balance = ledger.pending.find((item) =>
              item.suggestions?.some((s) => s.day === Number(key.slice(-2)))
            )
            if (balance) setEditing(balance)
          }
        }}
      />
      {ledger.pending.some((row) => row.suggestions?.length) && (
        <p className="tentative-note">虚线日期为截图推定金额，点日期可核对。</p>
      )}
      <div className="section-title ledger-heading">
        <h2>{daily ? shortDay(date) : '本月明细'}</h2>
        {daily && (
          <span className="daily-sum" data-flow={selected < 0 ? 'expense' : 'credit'}>
            {provisional ? '待核对' : signedPay(selected)}
          </span>
        )}
        <button className="inline-link" onClick={() => setDaily(!daily)}>
          {daily ? '本月明细' : shortDay(date)}
          <ArrowUpRight size={15} />
        </button>
      </div>
      {pending.length > 0 && (
        <section className="unallocated" aria-label="未分日金额">
          <p>未分日金额已计入月合计。选一笔可分配到具体日期。</p>
          {pending.map((item) => (
            <button key={item.id} onClick={() => setEditing(item)}>
              <span>{daily ? '核对当日收入' : item.cents < 0 ? '未分日扣款' : '未分日收入'}</span>
              <b data-flow={item.cents < 0 ? 'expense' : 'credit'}>
                {signedPay(
                  daily
                    ? (item.suggestions?.find((s) => s.day === Number(date.slice(-2)))?.cents ??
                        item.cents)
                    : item.cents
                )}
              </b>
              <ArrowUpRight size={16} />
            </button>
          ))}
        </section>
      )}
      {visible.length ? (
        <ul className="lesson-list">
          {visible.map((item) => (
            <li key={item.id}>
              <button
                aria-label={`编辑 ${item.date} ${item.cents < 0 ? '扣款' : '收入'} ${signedPay(item.cents)} 元`}
                onClick={() => setEditing(item)}
              >
                <span className="lesson-date">
                  <b>{Number(item.date.slice(-2))}</b>
                  {Number(item.date.slice(5, 7))} 月
                </span>
                <span className="lesson-info">
                  <strong>{item.note || (item.cents < 0 ? '家教扣款' : '家教收入')}</strong>
                  {item.minutes > 0 && (
                    <span>
                      <Clock size={14} />
                      {formatDuration(item.minutes)}
                    </span>
                  )}
                </span>
                <strong className="lesson-amount" data-flow={item.cents < 0 ? 'expense' : 'credit'}>
                  {signedPay(item.cents)}
                </strong>
                <PencilSimple size={17} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        !pending.length && (
          <button className="empty-action" onClick={add}>
            <Receipt size={21} />
            <span>{daily ? '这天还没有记录' : '本月还没有记录'}</span>
            <b>记一笔</b>
          </button>
        )
      )}
      <div className="ledger-summary">
        <span>家教收支仅存本机</span>
        {ledger.hourly !== null && (
          <span>
            已记时长的 {ledger.sessions} 节课 · 时薪 ¥{formatPay(ledger.hourly)}
          </span>
        )}
      </div>
      {editing && (
        <LessonEditor
          lesson={editing === 'new' ? null : editing}
          initialDate={date}
          selected={daily}
          close={() => setEditing(null)}
          commit={commit}
        />
      )}
    </>
  )
}

function LessonEditor({
  lesson,
  initialDate,
  selected,
  close,
  commit
}: {
  lesson: Lesson | null
  initialDate: string
  selected: boolean
  close: () => void
  commit: (entry: Lesson | null) => Promise<void>
}) {
  const split = !!lesson && isMonthly(lesson)
  const [date, setDate] = useState(
    split ? (selected ? initialDate : '') : (lesson?.date ?? initialDate)
  )
  const [expense, setExpense] = useState(Boolean(lesson && lesson.cents < 0))
  const suggestion =
    selected && split
      ? lesson?.suggestions?.find((s) => s.day === Number(initialDate.slice(-2)))
      : undefined
  const [pay, setPay] = useState(
    lesson ? (Math.abs(suggestion?.cents ?? lesson.cents) / 100).toFixed(2) : ''
  )
  const [timed, setTimed] = useState(lesson ? lesson.minutes > 0 : true)
  const duration = useDuration(lesson?.minutes || 90)
  const [busy, setBusy] = useState(false),
    [deleting, setDeleting] = useState(false),
    [error, setError] = useState('')
  const save = async (remove: boolean) => {
    if (busy) return
    setError('')
    setBusy(true)
    try {
      const value: Lesson | null = remove
        ? null
        : {
            id: lesson?.id ?? crypto.randomUUID(),
            createdAt: lesson?.createdAt ?? new Date().toISOString(),
            date,
            minutes: !expense && timed ? duration.read() : 0,
            cents: (expense ? -1 : 1) * parseCents(pay),
            note: lesson?.note ?? ''
          }
      await commit(value)
    } catch (failure) {
      setError(formError(failure))
      setBusy(false)
    }
  }
  return (
    <Editor title={split ? '分配到日期' : lesson ? '编辑家教收支' : '记一笔家教收支'} close={close}>
      <form
        className="edit-form lesson-editor"
        data-flow={expense ? 'expense' : 'credit'}
        onSubmit={(e) => {
          e.preventDefault()
          void save(false)
        }}
      >
        {!split ? (
          <div className="segments two flow-select" aria-label="收支类型">
            <button type="button" aria-pressed={!expense} onClick={() => setExpense(false)}>
              ＋ 收入
            </button>
            <button type="button" aria-pressed={expense} onClick={() => setExpense(true)}>
              － 扣款
            </button>
          </div>
        ) : (
          <p className="field-note">
            {suggestion && '截图中的金额未完全显示，请核对后确认。'}本月未分日
            {expense ? '扣款' : '收入'} {signedPay(lesson!.cents)} 元。可分次分配，月合计保持不变。
          </p>
        )}
        <label className="pay-field">
          {expense ? '扣款金额（元）' : '收入金额（元）'}
          <span>
            <b>{expense ? '-' : '+'}</b>
            <input
              aria-label="金额（元）"
              inputMode="decimal"
              maxLength={10}
              required
              placeholder="0.00"
              value={pay}
              onChange={(e) => {
                const input = e.target.value.trim()
                if (!split && /^[+＋\-−－]/.test(input)) setExpense(/^[-−－]/.test(input))
                setPay(input.replace(/^[+＋\-−－]/, ''))
              }}
            />
          </span>
        </label>
        <label>
          记账日期
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {!expense && (
          <>
            <label className="check-label">
              <input type="checkbox" checked={timed} onChange={(e) => setTimed(e.target.checked)} />
              记录课时
            </label>
            {timed && <DurationFields duration={duration} shortcuts />}
          </>
        )}
        <ErrorMessage error={error} />
        <button type="submit" className="button primary full" disabled={busy}>
          {busy ? '正在保存…' : split ? '确认分配' : '保存记录'}
        </button>
        {lesson && !suggestion && !deleting && (
          <button
            type="button"
            className="button text-danger"
            disabled={busy}
            onClick={() => setDeleting(true)}
          >
            {split ? '移除未分日金额' : '删除记录'}
          </button>
        )}
        {deleting && (
          <Confirm
            text={
              split
                ? '确认移除未分日金额 ' + signedPay(lesson!.cents) + ' 元吗？当月合计也会改变。'
                : '要删除这笔收支吗？'
            }
            busy={busy}
            accept={() => void save(true)}
            cancel={() => setDeleting(false)}
          />
        )}
      </form>
    </Editor>
  )
}
