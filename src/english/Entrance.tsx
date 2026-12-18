import { lazy, Suspense, useState, useEffect } from 'react'
import { Books, CaretRight } from '@phosphor-icons/react'
import { englishDayInfo, type EnglishProgress } from '../shared/english'
import { localDay } from '../shared/arxiv'
import './entrance.css'
const Classroom = lazy(() => import('./Classroom'))
export interface EnglishProps {
  day: string
  data: EnglishProgress | null
  mobile?: boolean
  save: (next: EnglishProgress, previous: EnglishProgress | null) => Promise<void>
}
export function EnglishEntry(props: EnglishProps) {
  const [open, setOpen] = useState(false)
  const info = englishDayInfo(props.data, props.day)
  const today = localDay()
  const ratio = info.target ? Math.min(info.learned / info.target, 1) : 1
  return (
    <>
      <button
        type="button"
        className="en-entry"
        data-form={props.mobile ? 'row' : 'compact'}
        aria-label="英语学习"
        title="英语学习 · 六级词汇"
        onClick={() => setOpen(true)}
      >
        <span className="en-entry-art" aria-hidden="true">
          <Books weight="duotone" size={props.mobile ? 24 : 18} />
        </span>
        <span className="en-entry-copy">
          <b>英语学习</b>
          {props.mobile && (
            <small>
              {props.day < today ? '学习记录' : props.day > today ? '六级词汇计划' : '六级词汇'}
            </small>
          )}
        </span>
        <span className="en-entry-progress">
          <span>
            {props.day > today
              ? '计划 ' + info.target
              : props.day < today && !info.stats
                ? '未记录'
                : info.target === 0
                  ? '已学完'
                  : info.learned + ' / ' + info.target}
            {props.mobile && info.target > 0 && (props.day >= today || info.stats) ? ' 词' : ''}
          </span>
          {props.mobile && props.day >= today && (
            <i>
              <i style={{ width: ratio * 100 + '%' }} />
            </i>
          )}
        </span>
        {props.mobile && <CaretRight size={16} weight="bold" />}
      </button>
      {open && (
        <Suspense
          fallback={
            <span className="en-loading" role="status">
              正在打开六级词库…
            </span>
          }
        >
          <Classroom {...props} close={() => setOpen(false)} />
        </Suspense>
      )}
    </>
  )
}

export function DesktopEnglish({ day }: { day: string }) {
  const [data, setData] = useState<EnglishProgress | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let live = true
    const refresh = async () => {
      const result = await window.workbench.englishProgress()
      if (!live) return
      if (!result.ok) {
        setError(result.error.message)
        return
      }
      setError('')
      setData(result.data)
    }
    void refresh()
    const cancel = window.workbench.onReportsChanged(() => void refresh())
    return () => {
      live = false
      cancel()
    }
  }, [])
  if (error)
    return (
      <span className="en-load-failed" role="alert">
        {error}
      </span>
    )
  return (
    <EnglishEntry
      day={day}
      data={data}
      save={async (next, prior) => {
        const result = await window.workbench.saveEnglishProgress(next, prior)
        if (!result.ok) throw new Error(result.error.message)
        setData(result.data)
      }}
    />
  )
}
