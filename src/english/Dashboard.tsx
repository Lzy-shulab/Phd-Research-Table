import {
  ArrowRight,
  ArrowClockwise,
  BookOpenText,
  CaretRight,
  CheckCircle,
  Flag,
  GearSix,
  GraduationCap,
  Plus,
  Target,
  Timer
} from '@phosphor-icons/react'
import { englishDayInfo, englishSize, type StudyMode } from '../shared/english'
import { candidates, type Book } from './engine'
import type { Lexicon } from './lexicon'
import { BookArt } from './BookArt'
import { WordList } from './Library'

export type Hub = 'today' | 'test' | 'words'
export function Dashboard({
  book,
  info,
  lex,
  hub,
  busy,
  start,
  words,
  openGoal,
  add,
  detail,
  history,
  test
}: {
  book: Book
  info: ReturnType<typeof englishDayInfo>
  lex: Lexicon
  hub: Exclude<Hub, 'words'>
  busy: boolean
  start: (mode: StudyMode) => void
  words: (filter: string) => void
  openGoal: () => void
  add: () => void
  detail: (word: string) => void
  history: () => void
  test: () => void
}) {
  const learning = hub === 'today'
  const items = learning ? book.plan.ids : candidates(book, 'exam')
  const done = info.learned >= info.target
  const spare = englishSize - info.known - info.skipped
  const sensed = items.reduce((n, id) => n + lex.at(id)[2].length, 0)
  const practiced = items.reduce((n, id) => n + (book.words[id]?.seen ?? 0), 0)
  const tested = Object.values(book.words).filter((card) => card.learned && !card.skipped)
  const examPoints = tested.reduce((n, card) => n + card.hits.reduce((a, b) => a + b, 0), 0)
  const currentProgress = learning ? practiced : examPoints
  const progressTarget = learning ? sensed : tested.reduce((n, card) => n + card.hits.length * 3, 0)
  const continuing = learning ? book.lesson?.queue.length : book.exam?.queue.length
  const active = learning ? book.lesson : book.exam
  const due = info.due
  const first = items.slice(0, learning ? Math.max(10, Math.min(20, items.length)) : 10)
  return (
    <div className="en-board" data-cover={learning ? 'study' : 'exam'}>
      <div className="en-overview">
        <section className="en-cover">
          <BookArt exam={!learning} />
          <div className="en-cover-content">
            <span className="en-cover-kicker">
              {learning ? '六级词汇 · 今日已学' : '六级词汇 · 待考试'}
            </span>
            <div className="en-cover-num">
              <strong>{learning ? info.learned : info.pending}</strong>
              {learning && <span>/ {info.target}</span>}
              <small>词</small>
            </div>
            {learning ? (
              <div className="en-cover-note">
                {done
                  ? spare
                    ? '今天的目标已达成'
                    : '这一册已学完'
                  : '已学 ' + practiced + ' / ' + sensed + ' 个词义'}
              </div>
            ) : (
              <div className="en-cover-note">
                {examPoints && info.pending
                  ? '已答对 ' + examPoints + ' / ' + progressTarget + ' 次'
                  : '已掌握 ' + info.mastered + ' 词'}
              </div>
            )}
          </div>
          <div
            className="en-track"
            role="progressbar"
            aria-label={learning ? '今日学习进度' : '已学词掌握进度'}
            aria-valuenow={currentProgress}
            aria-valuemin={0}
            aria-valuemax={Math.max(1, progressTarget)}
          >
            <i
              style={{
                width: 100 * Math.min(1, currentProgress / Math.max(1, progressTarget)) + '%'
              }}
            />
          </div>
          {learning ? (
            <div className="en-goal-actions">
              <button disabled={busy} onClick={openGoal}>
                <GearSix size={18} />
                每日目标 {book.goal} 词
              </button>
              <button disabled={busy || book.plan.ids.length >= spare + info.learned} onClick={add}>
                <Plus size={17} weight="bold" />
                加词
              </button>
            </div>
          ) : (
            <p className="en-exam-note">每个词义分别答对 3 次，才算掌握这个词。</p>
          )}
        </section>
        {learning && done ? (
          <button disabled={busy} className="en-primary" onClick={test}>
            <GraduationCap weight="duotone" size={22} />
            进入单词考试
            <ArrowRight size={18} />
          </button>
        ) : (
          <button
            className="en-primary"
            disabled={busy || !items.length}
            onClick={() => start(learning ? 'learn' : 'exam')}
          >
            {learning ? (
              <BookOpenText size={22} weight="duotone" />
            ) : (
              <GraduationCap size={23} weight="duotone" />
            )}
            {continuing
              ? '继续第 ' + active?.round + ' 轮'
              : learning
                ? active
                  ? '学习下一轮'
                  : '开始学习'
                : !info.pending
                  ? '暂无待考单词'
                  : active && active.pool.some((id) => items.includes(id))
                    ? '继续下一遍'
                    : '开始考试'}
            <ArrowRight size={18} />
          </button>
        )}
        {learning ? (
          <div className="en-metrics">
            <button onClick={() => words('已学')}>
              <strong>{info.known}</strong>
              <span>累计已学</span>
            </button>
            <button onClick={test}>
              <strong>{info.pending}</strong>
              <span>待考试</span>
            </button>
            <button onClick={() => words('已掌握')}>
              <strong>{info.mastered}</strong>
              <span>已掌握</span>
            </button>
          </div>
        ) : (
          <div className="en-exam-modes">
            <button disabled={!info.mastered || busy} onClick={() => start('review')}>
              <span className="en-mini-icon">
                <ArrowClockwise size={21} />
              </span>
              <span>
                <b>间隔复习</b>
                <small>
                  {info.mastered
                    ? due
                      ? due + ' 词到期'
                      : '今天已复习完，可自由练习'
                    : '通过考试后开启'}
                </small>
              </span>
              <CaretRight size={17} />
            </button>
            <button disabled={!info.errors || busy} onClick={() => start('errors')}>
              <span className="en-mini-icon en-coral">
                <Flag size={20} weight="duotone" />
              </span>
              <span>
                <b>错题重练</b>
                <small>{info.errors ? info.errors + ' 个词需要巩固' : '暂时没有错题'}</small>
              </span>
              <CaretRight size={17} />
            </button>
          </div>
        )}
        <div className="en-overview-foot">
          <button onClick={history}>
            <Timer size={16} />
            今日答题 {info.stats?.answers ?? 0} 次<CaretRight size={14} />
          </button>
          {learning && info.errors > 0 && (
            <button onClick={() => start('errors')}>
              <Flag size={15} weight="fill" />
              错题 {info.errors} 词
            </button>
          )}
        </div>
      </div>
      <div className="en-list-pane">
        <div className="en-section">
          <h2>{learning ? '今日词单' : '待考单词'}</h2>
          <button disabled={!items.length} onClick={() => words(learning ? '今日' : '待考试')}>
            全部 {items.length} 词<CaretRight size={14} />
          </button>
        </div>
        {first.length ? (
          <WordList words={first} book={book} lex={lex} detail={detail} exam={!learning} />
        ) : (
          <div className="en-empty">
            <Target size={35} weight="duotone" />
            <b>
              {learning
                ? '当前词单已完成'
                : info.known
                  ? '已学单词全部通过'
                  : '先学完一个词的全部释义'}
            </b>
            <p>
              {learning
                ? '去词库查看或恢复跳过的单词。'
                : info.known
                  ? '可以在间隔复习里巩固记忆。'
                  : '学完的词会自动加入考试。新词练习不计入考试次数。'}
            </p>
          </div>
        )}
        {items.length > first.length && (
          <button className="en-more" onClick={() => words(learning ? '今日' : '待考试')}>
            查看剩余 {items.length - first.length} 词
          </button>
        )}
        {learning && done && info.learned > 0 && (
          <p className="en-hint">
            <CheckCircle size={17} weight="fill" />
            学完的词已经加入考试。
          </p>
        )}
      </div>
    </div>
  )
}
