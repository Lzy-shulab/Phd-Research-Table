import { useEffect, useRef, useState, useMemo } from 'react'
import { createPortal } from 'react-dom'
import { CompactCompanion } from '../interface/CompactCompanion'
import {
  ArrowLeft,
  Books,
  CheckCircle,
  ClockCounterClockwise,
  GraduationCap,
  Notebook,
  X,
  XCircle
} from '@phosphor-icons/react'
import type { EnglishProps } from './Entrance'
import type { EnglishProgress, StudyMode } from '../shared/english'
import { englishDayInfo } from '../shared/english'
import { localDay } from '../shared/arxiv'
import { type Entry, Lexicon } from './lexicon'
import { Dashboard, type Hub } from './Dashboard'
import { Flashcards } from './Flashcards'
import { stopReading } from './Voice'
import { Catalog, Definition, Goal, StudyHistory, About } from './Library'
import {
  type Book,
  openBook,
  nextRound,
  setGoal,
  answerQuestion,
  restoreTerm,
  skipTerm,
  candidates,
  roundKey,
  addToToday
} from './engine'
import raw from './cet6.json?raw'
import './classroom.css'
import './practice.css'
import './library.css'

const lex = new Lexicon(JSON.parse(raw) as Entry[])
const tabs = [
  ['today', '今日学习', Notebook],
  ['test', '单词考试', GraduationCap],
  ['words', '词库', Books]
] as const
const modeNames: Record<StudyMode, string> = {
  learn: '新词学习',
  exam: '单词考试',
  errors: '错题重练',
  review: '间隔复习'
}
type Panel = 'goal' | 'add' | 'history' | 'detail' | 'about'
const headings: Record<Panel, string> = {
  goal: '每日目标',
  add: '今天加词',
  history: '学习记录',
  detail: '单词详情',
  about: '词库说明'
}
export interface ResponseInfo {
  token: string
  selected: string | null
  options: string[]
}
export default function Classroom({
  data,
  day,
  mobile,
  save,
  close
}: EnglishProps & { close: () => void }) {
  const [today, setToday] = useState(() => localDay())
  const [hub, setHub] = useState<Hub>('today')
  const [panel, setPanel] = useState<Panel | null>(day !== today ? 'history' : null)
  const [term, setTerm] = useState('')
  const [practice, setPractice] = useState<StudyMode | null>(null)
  const [feedback, setFeedback] = useState<ResponseInfo | null>(null)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [undo, setUndo] = useState<{ prior: Book; term: string; when: string } | null>(null)
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('全部')
  const dialog = useRef<HTMLDialogElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const locked = useRef(false)
  const book = useMemo(() => openBook(data, lex, today), [data, today])
  const info = englishDayInfo(book, today)
  const active = practice ? book[roundKey(practice)] : null
  const focus = practice && active?.mode === practice ? practice : null

  const back = () => {
    if (locked.current) return
    setMessage('')
    setUndo(null)
    if (panel) setPanel(null)
    else if (practice) {
      setPractice(null)
      setFeedback(null)
    } else close()
  }
  useEffect(() => {
    const el = dialog.current!
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    el.showModal()
    el.focus({ preventScroll: true })
    const tick = window.setInterval(() => {
      const day = localDay()
      if (day !== today) {
        setToday(day)
        setPractice(null)
        setFeedback(null)
        setUndo(null)
      }
    }, 15000)
    return () => {
      window.clearInterval(tick)
      document.body.style.overflow = prev
      el.close()
      stopReading()
    }
  }, [today])
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (document.querySelector('dialog.xiaoyan-chat[open]')) return
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopImmediatePropagation()
        back()
      }
    }
    window.addEventListener('keydown', escape, true)
    return () => window.removeEventListener('keydown', escape, true)
  })
  useEffect(() => {
    if (viewport.current) viewport.current.scrollTop = 0
  }, [panel, hub, practice])
  useEffect(() => {
    if (!undo) return
    const timer = window.setTimeout(() => setUndo(null), 6500)
    return () => window.clearTimeout(timer)
  }, [undo])
  const commit = async (next: EnglishProgress, after?: () => void) => {
    if (locked.current) return
    locked.current = true
    setBusy(true)
    setMessage('')
    setUndo(null)
    try {
      await save(next, data)
      after?.()
    } catch (e) {
      setMessage(e instanceof Error ? e.message : '暂时没能保存，请重试。')
    } finally {
      locked.current = false
      setBusy(false)
    }
  }
  const start = (mode: StudyMode) => {
    if (!candidates(book, mode).length) return
    const next = nextRound(book, lex, mode)
    const enter = () => {
      setFeedback(null)
      setPractice(mode)
      setPanel(null)
      setUndo(null)
      if (viewport.current) viewport.current.scrollTop = 0
    }
    if (next === book) enter()
    else void commit(next, enter)
  }
  const skip = (id: string) => {
    const next = skipTerm(book, lex, id)
    void commit(next, () => {
      setPanel(null)
      setFeedback(null)
      setUndo({ prior: book, term: id, when: next.updatedAt })
    })
  }
  const detail = (word: string) => {
    setUndo(null)
    setTerm(word)
    setPanel('detail')
  }
  const showWords = (group: string) => {
    setSearch('')
    setFilter(group)
    setHub('words')
  }
  const title = panel ? headings[panel] : focus ? modeNames[focus] : '英语学习'
  return createPortal(
    <dialog
      ref={dialog}
      role="dialog"
      aria-label="英语学习"
      data-format={mobile ? 'mobile' : 'desktop'}
      className="en-room"
      onCancel={(event) => {
        event.preventDefault()
        back()
      }}
    >
      <div className="en-shell">
        <header className="en-top">
          {(panel || focus) && (
            <button className="en-icon" onClick={back} aria-label="返回上一级">
              <ArrowLeft size={23} />
            </button>
          )}
          <CompactCompanion />
          <h1>{title}</h1>
          <div className="en-top-tools">
            {!panel && !focus && (
              <button
                className="en-icon"
                aria-label="学习记录"
                title="学习记录"
                onClick={() => setPanel('history')}
              >
                <ClockCounterClockwise size={22} />
              </button>
            )}
            <button className="en-icon" disabled={busy} onClick={close} aria-label="关闭英语学习">
              <X size={21} />
            </button>
          </div>
        </header>
        {!focus && !panel && (
          <nav className="en-tabs" aria-label="英语学习功能">
            {tabs.map(([key, label, Icon]) => (
              <button
                key={key}
                aria-pressed={hub === key}
                onClick={() => {
                  setHub(key)
                  setMessage('')
                  setUndo(null)
                }}
              >
                <Icon weight={key === hub ? 'fill' : 'regular'} size={18} />
                {label}
              </button>
            ))}
          </nav>
        )}
        <div className="en-scroll" ref={viewport}>
          {message && (
            <div role="alert" className="en-alert">
              <XCircle size={19} />
              {message}
            </div>
          )}
          {panel === 'goal' || panel === 'add' ? (
            <Goal
              book={book}
              add={panel === 'add'}
              busy={busy}
              submit={(n) =>
                void commit(setGoal(book, lex, n, panel === 'add'), () => {
                  setPanel(null)
                  setHub('today')
                })
              }
            />
          ) : panel === 'detail' ? (
            <Definition
              book={book}
              lex={lex}
              term={term}
              busy={busy}
              skip={() => skip(term)}
              restore={() => void commit(restoreTerm(book, lex, term), () => setPanel(null))}
              include={() =>
                void commit(addToToday(book, lex, term), () => {
                  setPanel(null)
                  setHub('today')
                })
              }
            />
          ) : panel === 'history' ? (
            <StudyHistory
              book={book}
              initial={day}
              goToday={() => {
                setPanel(null)
                setHub('today')
              }}
            />
          ) : panel === 'about' ? (
            <About />
          ) : focus && active ? (
            <Flashcards
              book={book}
              lex={lex}
              mode={focus}
              active={active}
              feedback={feedback}
              busy={busy}
              next={() => {
                setFeedback(null)
                setUndo(null)
                if (viewport.current) viewport.current.scrollTop = 0
              }}
              answer={(result) => {
                const next = answerQuestion(book, lex, focus, result.token, result.selected)
                if (next !== book) void commit(next, () => setFeedback(result))
              }}
              skip={skip}
              begin={start}
              leave={back}
              openExam={() => {
                setPractice(null)
                setFeedback(null)
                setHub('test')
              }}
            />
          ) : hub === 'words' ? (
            <Catalog
              book={book}
              lex={lex}
              search={search}
              filter={filter}
              setSearch={setSearch}
              setFilter={setFilter}
              detail={detail}
              about={() => setPanel('about')}
            />
          ) : (
            <Dashboard
              book={book}
              info={info}
              lex={lex}
              hub={hub}
              busy={busy}
              start={start}
              words={showWords}
              openGoal={() => setPanel('goal')}
              add={() => setPanel('add')}
              detail={detail}
              history={() => setPanel('history')}
              test={() => setHub('test')}
            />
          )}
        </div>
        {undo && undo.when === book.updatedAt && (
          <div className="en-undo" role="status">
            <CheckCircle size={19} weight="fill" />
            <span>已跳过 {undo.term}</span>
            <button
              onClick={() => void commit({ ...undo.prior, updatedAt: new Date().toISOString() })}
            >
              撤销
            </button>
          </div>
        )}
      </div>
    </dialog>,
    document.body
  )
}
