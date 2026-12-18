import { useEffect, useMemo, useRef } from 'react'
import {
  ArrowRight,
  Check,
  CheckCircle,
  FastForward,
  Flag,
  GraduationCap,
  Trophy,
  X
} from '@phosphor-icons/react'
import type { PracticeRound, StudyMode } from '../shared/english'
import type { ResponseInfo } from './Classroom'
import { type Book, continueRound, splitQuestion, candidates } from './engine'
import { parts, type Lexicon } from './lexicon'
import { contextFor } from './contexts'
import { Voice } from './Voice'

interface QuizProps {
  book: Book
  lex: Lexicon
  mode: StudyMode
  active: PracticeRound
  feedback: ResponseInfo | null
  busy: boolean
  next: () => void
  answer: (result: ResponseInfo) => void
  skip: (term: string) => void
  begin: (mode: StudyMode) => void
  leave: () => void
  openExam: () => void
}
function Summary({ book, mode, active, busy, begin, leave, openExam }: QuizProps) {
  const more = continueRound(book, mode)
  const waiting = candidates(book, 'exam').length
  const missed = active.answered - active.correct
  const learn = mode === 'learn'
  const main = more
    ? learn
      ? '开始下一轮'
      : '继续练习'
    : learn
      ? '今日学习完成'
      : mode === 'exam'
        ? '本组考试通过'
        : '本组练习完成'
  const message = more
    ? learn
      ? '下一轮学习剩余词义，答错的词义会再次出现。'
      : mode === 'exam'
        ? '已答对的次数会保留，只再考未满三次的词义。'
        : '再练一次刚才答错的词义。'
    : learn
      ? '每个学完的词都可以参加考试。'
      : mode === 'exam'
        ? '本组每个词义都已答对三次，明天开始间隔复习。'
        : '已完成这一组的全部词义。'
  return (
    <section className="en-summary" aria-live="polite">
      <div className="en-medal">
        <Trophy size={49} weight="duotone" />
      </div>
      <span>第 {active.round} 轮结束</span>
      <h2>{more ? '本轮完成' : main}</h2>
      <p>{message}</p>
      <div className="en-results">
        <div>
          <strong>{active.answered}</strong>
          <span>已答题</span>
        </div>
        <div>
          <strong>{active.correct}</strong>
          <span>答对</span>
        </div>
        <div>
          <strong>{missed}</strong>
          <span>答错</span>
        </div>
      </div>
      {more ? (
        <button className="en-primary" disabled={busy} onClick={() => begin(mode)}>
          {learn ? '开始下一轮' : mode === 'exam' ? '继续下一遍' : '再练错题'}
          <ArrowRight size={19} />
        </button>
      ) : waiting > 0 && (learn || mode === 'exam') ? (
        <button className="en-primary" onClick={() => (learn ? openExam() : begin('exam'))}>
          <GraduationCap size={22} />
          {learn ? '进入单词考试' : '考试下一组'}
        </button>
      ) : null}
      <button className="en-secondary" onClick={leave}>
        {learn ? '返回今日学习' : '返回练习页'}
      </button>
    </section>
  )
}
function Highlight({ phrase, word }: { phrase: string; word: string }) {
  const index = phrase.toLowerCase().indexOf(word.toLowerCase())
  if (index < 0) return <>{phrase}</>
  return (
    <>
      {phrase.slice(0, index)}
      <b>{phrase.slice(index, index + word.length)}</b>
      {phrase.slice(index + word.length)}
    </>
  )
}
export function Flashcards(props: QuizProps) {
  const { book, mode, lex, active, feedback, busy, next, answer, skip } = props
  const token = feedback?.token ?? active.queue[0]
  const [word, index] = splitQuestion(token ?? ':0')
  const options = useMemo(
    () => (word ? lex.choices(word, index) : []),
    [lex, word, index, active.round]
  )
  const choices = feedback?.options ?? options
  const feedbackAction = useRef<HTMLButtonElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const choose = (selected: string | null) => {
    if (!feedback && token && !busy) answer({ token, selected, options: choices })
  }
  useEffect(() => {
    if (!feedback) return
    const node = feedbackAction.current
    if (node && node.getBoundingClientRect().bottom > window.innerHeight - 12)
      node.scrollIntoView({ block: 'nearest' })
  }, [feedback])
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (!token || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
      if (event.key === 'Enter' && feedback) {
        event.preventDefault()
        next()
        return
      }
      if (!feedback && /^[1-4a-d]$/i.test(event.key)) {
        const index = '1234abcd'.indexOf(event.key.toLowerCase()) % 4
        event.preventDefault()
        choose(choices[index]!)
      }
    }
    window.addEventListener('keydown', press, true)
    return () => window.removeEventListener('keydown', press, true)
  })
  if (!token) return <Summary {...props} />
  const [, ipa, senses] = lex.at(word)
  const [pos, correct, phrase, pronunciation] = senses[index]!
  const usage = contextFor(word, index, mode === 'exam' ? active.round : 0, phrase)
  const score = book.words[word]?.hits[index] ?? 0
  const exam = mode === 'exam'
  const right = feedback?.selected === correct
  const size = active.answered + active.queue.length
  const order = active.answered + (feedback ? 0 : 1)
  const finish = !active.queue.length
  const label = exam ? '这轮考试' : mode === 'learn' ? '这一轮' : '这次练习'
  return (
    <div className="en-quiz" ref={content}>
      <header className="en-quiz-progress">
        <div>
          <b>第 {active.round} 轮</b>
          <span>
            <strong>{order}</strong> / {size}
          </span>
        </div>
        <div
          className="en-track"
          role="progressbar"
          aria-label={label + '的答题进度'}
          aria-valuenow={active.answered}
          aria-valuemin={0}
          aria-valuemax={size}
        >
          <i style={{ width: (active.answered / Math.max(1, size)) * 100 + '%' }} />
        </div>
      </header>
      <section className="en-paper" key={token} aria-label="当前单词">
        <div className="en-paper-top">
          <span>
            {parts[pos]} · 词义 {index + 1}/{senses.length}
          </span>
          {mode === 'learn' ? (
            <button
              disabled={busy || !!feedback}
              onClick={() => skip(word)}
              title="跳过后不再学习或考试，可在词库恢复"
            >
              <FastForward size={15} weight="fill" />
              跳过此词
            </button>
          ) : exam ? (
            <span className="en-stamps" aria-label={'这个词义已答对 ' + score + ' 次'}>
              {[1, 2, 3].map((step) => (
                <i key={step} data-filled={step <= score}>
                  {step <= score && <Check weight="bold" size={13} />}
                </i>
              ))}
            </span>
          ) : (
            <span>复习</span>
          )}
        </div>
        <div className="en-prompt">
          <h2
            className="en-term"
            data-size={word.length > 14 ? 'xl' : word.length >= 11 ? 'long' : 'short'}
          >
            {word}
          </h2>
          <div className="en-ipa">
            <span>/{pronunciation || ipa}/</span>
            <Voice key={word} text={word} />
          </div>
        </div>
        {usage && (
          <div className="en-context">
            <span>
              <Highlight word={word} phrase={usage} />
            </span>
            <Voice text={usage} />
          </div>
        )}
      </section>
      <div className="en-selection">
        <div className="en-select-label">
          <h3>选择中文释义</h3>
          {exam ? (
            <span>这个词义答对 {score} / 3 次</span>
          ) : (
            <span className="en-key-info">按 1–4 选择</span>
          )}
        </div>
        <div className="en-answers">
          {choices.map((cn, i) => {
            const selected = feedback?.selected === cn
            const status = !feedback
              ? 'ready'
              : cn === correct
                ? 'right'
                : selected
                  ? 'wrong'
                  : 'other'
            return (
              <button
                type="button"
                disabled={!!feedback || busy}
                key={i}
                data-mark={status}
                onClick={() => choose(cn)}
                aria-label={'选项 ' + (i + 1) + ' ' + cn}
              >
                <span className="en-letter">{String.fromCharCode(65 + i)}</span>
                <span>{cn}</span>
                {status === 'right' ? (
                  <CheckCircle size={21} weight="fill" />
                ) : status === 'wrong' ? (
                  <X size={20} weight="bold" />
                ) : null}
              </button>
            )
          })}
        </div>
        {!feedback ? (
          <button disabled={busy} className="en-unknown" onClick={() => choose(null)}>
            暂时不会
          </button>
        ) : (
          <div className="en-follow" data-right={right}>
            <p role="status">
              {right ? <CheckCircle size={19} weight="fill" /> : <Flag size={18} weight="fill" />}
              <span>
                {right
                  ? exam && score === 3
                    ? '这个词义已通过'
                    : mode === 'learn' && book.words[word]?.learned
                      ? '这个词已学完'
                      : '答对了'
                  : '正确释义是「' + correct + '」'}
              </span>
            </p>
            <button className="en-primary" ref={feedbackAction} onClick={next}>
              {finish ? '查看本轮结果' : '下一词'}
              <ArrowRight size={19} />
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
