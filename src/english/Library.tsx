import { useState, useMemo } from 'react'
import {
  BookOpenText,
  CaretLeft,
  CaretRight,
  Check,
  CheckCircle,
  Flag,
  Info,
  MagnifyingGlass,
  Minus,
  Plus,
  ArrowCounterClockwise
} from '@phosphor-icons/react'
import { addDays, format } from 'date-fns'
import { englishDayInfo, englishSize, examHits } from '../shared/english'
import { type Lexicon, parts } from './lexicon'
import type { Book } from './engine'
import { Voice } from './Voice'
import license from './ECDICT-LICENSE.txt?raw'

const groups = ['全部', '今日', '已学', '待考试', '已掌握', '错题', '已跳过']
function wordSummary(book: Book, lex: Lexicon, id: string, exam: boolean) {
  const card = book.words[id]
  const senses = lex.at(id)[2].length
  if (card?.skipped) return '已跳过'
  if (card?.passed) return '已掌握'
  if (card?.learned)
    return exam || card.hits.some(Boolean)
      ? '答对 ' + card.hits.reduce((a, b) => a + b, 0) + ' / ' + senses * examHits
      : '已学完'
  return card?.seen ? '学过 ' + card.seen + ' / ' + senses + ' 义' : senses + ' 个词义'
}

export function StudyHistory({
  book,
  initial,
  goToday
}: {
  book: Book
  initial: string
  goToday: () => void
}) {
  const [date, select] = useState(initial)
  const info = englishDayInfo(book, date)
  const today = book.plan.date
  const shift = (n: number) => format(addDays(new Date(date + 'T12:00:00'), n), 'yyyy-MM-dd')
  const answers = info.stats?.answers ?? 0
  const studied = Object.keys(book.words).filter(
    (word) => book.words[word]?.learned === date && !book.words[word]?.skipped
  )
  return (
    <section className="en-narrow en-history">
      <div className="en-select-date">
        <button className="en-icon" aria-label="前一天" onClick={() => select(shift(-1))}>
          <CaretLeft size={21} />
        </button>
        <input
          type="date"
          value={date}
          aria-label="学习记录日期"
          onChange={(e) => {
            if (e.target.value) select(e.target.value)
          }}
        />
        <button className="en-icon" aria-label="后一天" onClick={() => select(shift(1))}>
          <CaretRight size={21} />
        </button>
      </div>
      {date > today ? (
        <div className="en-empty">
          <b>计划学习 {book.goal} 词</b>
          <p>届时会优先安排还没学完的词。</p>
        </div>
      ) : (
        <>
          <div className="en-results">
            <div>
              <strong>{info.learned}</strong>
              <span>学完单词</span>
            </div>
            <div>
              <strong>{answers}</strong>
              <span>答题次数</span>
            </div>
            <div>
              <strong>
                {answers ? Math.round(((info.stats?.correct ?? 0) * 100) / answers) + '%' : '—'}
              </strong>
              <span>正确率</span>
            </div>
          </div>
          <h2>近七天学习</h2>
          <div className="en-week">
            {Array.from({ length: 7 }, (_, i) => {
              const day = shift(i - 6)
              const { learned, target } = englishDayInfo(book, day)
              return (
                <button
                  key={day}
                  onClick={() => select(day)}
                  aria-label={day + ' 学完 ' + learned + ' 词'}
                >
                  <span>{learned}</span>
                  <i>
                    <i
                      style={{
                        height:
                          Math.max(2, Math.min(100, (100 * learned) / Math.max(1, target))) + '%'
                      }}
                    />
                  </i>
                  <small>{day === today ? '今天' : day.slice(5).replace('-', '/')}</small>
                </button>
              )
            })}
          </div>
          <h2>当日学完</h2>
          <p className="en-history-words">
            {studied.length ? studied.join(' · ') : '这天没有学完的单词。'}
          </p>
          <p className="en-hint">
            当日完成 {info.stats?.tests ?? 0} 道考试题，掌握 {info.passed} 个单词。
          </p>
        </>
      )}
      <button className="en-primary" onClick={goToday}>
        回到今日学习
      </button>
    </section>
  )
}
export function About() {
  return (
    <div className="en-narrow en-about">
      <h2>大学英语六级 · {englishSize.toLocaleString()} 词</h2>
      <p>
        本词库依据 ECDICT 的 CET-6
        标记整理，优先学习常用学术词。相近的译法合并为一个选项，多义词按常用语境或词性分开练习。音标和搭配可在单词详情中查看。
      </p>
      <h3>学习与考试</h3>
      <p>
        每轮每词练一个词义。选对后，下一轮学习它的其他词义。答错或选「暂时不会」，下一轮会再练。跳过的词可在词库恢复。
      </p>
      <p>
        学完全部词义才能参加考试。考试每组最多 10
        词，每个词义各答对三次即掌握。答错不扣减已答对次数，错题重练不计入考试。
      </p>
      <p>
        通过考试后，复习间隔依次为 1、3、7、14 和 30
        天。答错后隔天重练。答题时手机不自动同步，点日程页的「更新」才会收发学习记录。
      </p>
      <h3>词库来源</h3>
      <p>ECDICT · github.com/skywind3000/ECDICT</p>
      <pre>{license}</pre>
    </div>
  )
}
interface ListProps {
  book: Book
  lex: Lexicon
  detail: (id: string) => void
}
export function WordList({
  words,
  book,
  lex,
  detail,
  exam = false
}: ListProps & { words: string[]; exam?: boolean }) {
  return (
    <ul className="en-word-list">
      {words.map((id, i) => {
        const card = book.words[id]
        return (
          <li key={id}>
            <button onClick={() => detail(id)} aria-label={'查看 ' + id}>
              <span className="en-list-number">
                {card?.skipped ? (
                  '—'
                ) : card?.learned ? (
                  <CheckCircle weight={card.passed ? 'fill' : 'regular'} size={19} />
                ) : (
                  String(i + 1).padStart(2, '0')
                )}
              </span>
              <strong>{id}</strong>
              {!!card?.errors && !card.skipped && (
                <Flag className="en-flag" weight="fill" size={14} aria-label="错题" />
              )}
              <small data-done={!!card?.learned && !card.skipped}>
                {wordSummary(book, lex, id, exam)}
              </small>
              <CaretRight size={15} />
            </button>
          </li>
        )
      })}
    </ul>
  )
}
export function Catalog({
  book,
  lex,
  search,
  setSearch,
  filter,
  setFilter,
  detail,
  about
}: ListProps & {
  search: string
  setSearch: (text: string) => void
  filter: string
  setFilter: (group: string) => void
  about: () => void
}) {
  const [count, setCount] = useState(60)
  const filtered = useMemo(() => {
    const query = search.toLowerCase().trim()
    const words = (filter === '今日' ? book.plan.ids : lex.ids).filter((id) => {
      const row = lex.at(id)
      const memory = book.words[id]
      if (query && !id.toLowerCase().includes(query) && !row[2].some((s) => s[1].includes(query)))
        return false
      if (filter === '全部') return true
      if (filter === '已跳过') return !!memory?.skipped
      if (memory?.skipped) return false
      if (filter === '已学') return !!memory?.learned
      if (filter === '错题') return !!memory?.errors
      if (filter === '已掌握') return !!memory?.passed
      if (filter === '待考试') return !!memory?.learned && !memory.passed
      return true
    })
    if (query)
      words.sort(
        (a, b) =>
          Number(b.toLowerCase() === query) - Number(a.toLowerCase() === query) ||
          Number(b.toLowerCase().startsWith(query)) - Number(a.toLowerCase().startsWith(query))
      )
    return words
  }, [book, lex, filter, search])
  return (
    <section className="en-catalog">
      <div className="en-search">
        <MagnifyingGlass size={20} />
        <input
          type="search"
          value={search}
          aria-label="搜索单词或中文"
          placeholder="搜索英文单词或中文释义"
          onChange={(event) => {
            setSearch(event.target.value)
            setCount(60)
          }}
        />
      </div>
      <div className="en-filters" role="group" aria-label="词库筛选">
        {groups.map((group) => (
          <button
            key={group}
            aria-pressed={filter === group}
            onClick={() => {
              setFilter(group)
              setCount(60)
            }}
          >
            {group}
          </button>
        ))}
      </div>
      <div className="en-section">
        <h2>
          {filter} · {filtered.length.toLocaleString()} 词
        </h2>
        <button onClick={about}>
          词库说明
          <Info size={17} />
        </button>
      </div>
      {filtered.length ? (
        <WordList
          book={book}
          lex={lex}
          words={filtered.slice(0, count)}
          detail={detail}
          exam={filter === '待考试'}
        />
      ) : (
        <div className="en-empty">
          <BookOpenText size={32} />
          <b>{search ? '没有匹配的词' : '这里还没有单词'}</b>
          <p>
            {search
              ? '可以尝试缩短搜索内容或切换到「全部」。'
              : '学过的词会按进度出现在对应分组里。'}
          </p>
        </div>
      )}
      {count < filtered.length && (
        <button className="en-more" onClick={() => setCount(count + 60)}>
          显示更多
        </button>
      )}
    </section>
  )
}

export function Definition({
  book,
  lex,
  term,
  busy,
  skip,
  restore,
  include
}: {
  book: Book
  lex: Lexicon
  term: string
  busy: boolean
  skip: () => void
  restore: () => void
  include: () => void
}) {
  const [, ipa, senses] = lex.at(term)
  const item = book.words[term]
  const included = book.plan.ids.includes(term)
  return (
    <div className="en-narrow en-definition">
      <section className="en-detail-title">
        <h2>{term}</h2>
        <div className="en-ipa">
          <span>/{ipa}/</span>
          <Voice text={term} />
        </div>
        <small>
          {wordSummary(book, lex, term, true)}
          {item?.due && !item.skipped ? ' · 下次复习 ' + item.due : ''}
        </small>
      </section>
      <ol className="en-senses">
        {senses.map(([pos, cn, phrase, ipa], i) => (
          <li key={i}>
            <div className="en-sense-first">
              <span>
                {i + 1} · {parts[pos]}
              </span>
              {!!((item?.errors ?? 0) & (1 << i)) && <small>待巩固</small>}
              <span className="en-stamps" aria-label={'答对 ' + (item?.hits[i] ?? 0) + ' 次'}>
                {[1, 2, 3].map((n) => (
                  <i key={n} data-filled={n <= (item?.hits[i] ?? 0)}>
                    {n <= (item?.hits[i] ?? 0) && <Check size={14} weight="bold" />}
                  </i>
                ))}
              </span>
            </div>
            <strong>{cn}</strong>
            {ipa && <span className="en-alt-ipa">/{ipa}/</span>}
            {phrase && (
              <div className="en-example">
                <span>{phrase}</span>
                <Voice text={phrase} />
              </div>
            )}
          </li>
        ))}
      </ol>
      <p className="en-hint">每个圆点代表一次考试答对。单词释义全部通过后，进入间隔复习。</p>
      {item?.skipped ? (
        <button className="en-primary" onClick={restore} disabled={busy}>
          <ArrowCounterClockwise size={19} />
          恢复学习
        </button>
      ) : (
        <>
          {!item?.learned && !included && (
            <button className="en-primary" onClick={include} disabled={busy}>
              <Plus size={18} />
              加入今天
            </button>
          )}
          <button className="en-secondary" onClick={skip} disabled={busy}>
            跳过此词
          </button>
          <p className="en-hint">跳过后不再出题。可到词库的「已跳过」中恢复。</p>
        </>
      )}
    </div>
  )
}

export function Goal({
  book,
  add,
  busy,
  submit
}: {
  book: Book
  add: boolean
  busy: boolean
  submit: (value: number) => void
}) {
  const [input, setInput] = useState(add ? '1' : String(book.goal))
  const value = Number(input)
  const remaining =
    englishSize -
    Object.values(book.words).filter(
      (card) => card.skipped || (card.learned && card.learned !== book.plan.date)
    ).length
  const max = add ? Math.max(0, remaining - book.plan.ids.length) : englishSize
  const valid = /^\d+$/.test(input) && value >= 1 && value <= max
  const next = add ? book.plan.ids.length + value : value
  const shift = (delta: number) =>
    setInput(String(Math.max(1, Math.min(max, (Number.isInteger(value) ? value : 0) + delta))))
  return (
    <form
      className="en-narrow en-goal-form"
      onSubmit={(e) => {
        e.preventDefault()
        if (valid) submit(next)
      }}
    >
      <h2>{add ? '今天还想加几个词？' : '每天学几个新词？'}</h2>
      <p>
        {add
          ? '只调整今天，明天仍按每天 ' + book.goal + ' 词安排。'
          : '今天起生效。调低目标会保留已学进度。'}
      </p>
      <div className="en-adjust">
        <button type="button" disabled={value <= 1} aria-label="减少一个" onClick={() => shift(-1)}>
          <Minus size={24} />
        </button>
        <input
          aria-label={add ? '追加数量' : '每日新词数'}
          inputMode="numeric"
          pattern="[0-9]*"
          value={input}
          maxLength={4}
          onFocus={(e) => e.target.select()}
          onChange={(e) => setInput(e.target.value)}
        />
        <button
          type="button"
          disabled={value >= max}
          aria-label="增加一个"
          onClick={() => shift(1)}
        >
          <Plus size={24} />
        </button>
      </div>
      <div className="en-presets">
        {(add ? [1, 5, 10, 20] : [5, 10, 15, 20]).map((n) => (
          <button
            type="button"
            key={n}
            aria-pressed={value === n}
            disabled={n > max}
            onClick={() => setInput(String(n))}
          >
            {add ? '+' : ''}
            {n}
          </button>
        ))}
      </div>
      <p className="en-goal-info" role="status">
        {valid
          ? add
            ? '今日词单 ' + book.plan.ids.length + ' → ' + next + ' 词'
            : '每天 ' + next + ' 词'
          : '请输入 1 到 ' + max + ' 之间的整数。'}
      </p>
      <button className="en-primary" disabled={!valid || busy}>
        {add ? '确认加词' : '保存目标'}
      </button>
    </form>
  )
}
