import { addDays, format } from 'date-fns'
import {
  emptyEnglish,
  englishSize,
  examHits,
  type EnglishProgress,
  type PracticeRound,
  type StudyMode,
  type WordProgress
} from '../shared/english'
import { type Lexicon, shuffle } from './lexicon'

export type Book = EnglishProgress & { plan: NonNullable<EnglishProgress['plan']> }
const newWord = (): WordProgress => ({ seen: 0, hits: [], errors: 0 })
const blankDay = (goal: number) => ({ goal, answers: 0, correct: 0, tests: 0 })
const plusDays = (day: string, delta: number) =>
  format(addDays(new Date(day + 'T12:00:00'), delta), 'yyyy-MM-dd')
export const reviewDays = [1, 3, 7, 14, 30]
export const roundKey = (mode: StudyMode) =>
  mode === 'learn' ? 'lesson' : mode === 'exam' ? 'exam' : 'practice'
export const splitQuestion = (key: string): [string, number] => {
  const [word, index] = key.split(':')
  return [word!, Number(index)]
}

export function answerQuestion(
  book: Book,
  lex: Lexicon,
  mode: StudyMode,
  token: string,
  answer: string | null
): Book {
  const key = roundKey(mode)
  const active = book[key]
  if (active?.mode !== mode || active.queue[0] !== token || !admissible(book, lex, mode, token))
    return book
  const [id, index] = splitQuestion(token)
  const senses = lex.at(id)[2]
  const correct = answer === senses[index]![1]
  const day = book.plan.date
  const stats = book.history[day] ?? blankDay(book.plan.target)
  const old = book.words[id] ?? newWord()
  const card = { ...old, hits: [...old.hits] }
  const mask = 1 << index
  card.errors = correct ? card.errors & ~mask : card.errors | mask
  const queue = active.queue.slice(1)
  const retry = [...active.retry]
  if (!correct) retry.push(token)
  if (correct && mode === 'learn') {
    card.seen++
    if (card.seen === senses.length) {
      card.learned = day
      card.hits = senses.map(() => 0)
    }
  }
  if (correct && mode === 'exam') {
    card.hits[index] = Math.min(examHits, (card.hits[index] ?? 0) + 1)
    if (card.hits.length === senses.length && card.hits.every((n) => n === examHits)) {
      card.passed = day
      card.box = 0
      card.due = plusDays(day, reviewDays[0]!)
    }
  }
  if (mode === 'review') {
    if (!correct) {
      card.box = 0
      card.due = plusDays(day, 1)
    } else if (
      (!old.due || old.due <= day) &&
      ![...queue, ...retry].some((q) => splitQuestion(q)[0] === id)
    ) {
      card.box = active.round > 1 ? 0 : Math.min((card.box ?? 0) + 1, reviewDays.length - 1)
      card.due = plusDays(day, reviewDays[card.box]!)
    }
  }
  const round = {
    ...active,
    queue,
    retry,
    answered: active.answered + 1,
    correct: active.correct + Number(correct)
  }
  return stamp({
    ...book,
    [key]: round,
    words: { ...book.words, [id]: card },
    history: {
      ...book.history,
      [day]: {
        ...stats,
        answers: stats.answers + 1,
        correct: stats.correct + Number(correct),
        tests: stats.tests + Number(mode === 'exam')
      }
    }
  })
}
export function continueRound(book: Book, mode: StudyMode): boolean {
  if (mode === 'learn') return candidates(book, mode).length > 0
  const round = book[roundKey(mode)]
  if (!round || round.mode !== mode) return false
  if (mode === 'review' || mode === 'errors') return round.retry.length > 0
  return round.pool.some(
    (id) => book.words[id]?.learned && !book.words[id]?.passed && !book.words[id]?.skipped
  )
}
const question = (id: string, index: number) => id + ':' + index
function admissible(book: Book, lex: Lexicon, mode: StudyMode, token: string) {
  const [id, i] = splitQuestion(token)
  const word = book.words[id]
  if (word?.skipped || !lex.byId.get(id)?.[2][i]) return false
  if (mode === 'learn')
    return book.plan.ids.includes(id) && !word?.learned && (word?.seen ?? 0) === i
  if (mode === 'errors') return !!((word?.errors ?? 0) & (1 << i))
  if (mode === 'review') return !!word?.passed
  return !!word?.learned && !word.passed && (word.hits[i] ?? 0) < examHits
}

function validRound(book: Book, lex: Lexicon, round: PracticeRound | null) {
  if (!round) return null
  const keep = (q: string) => admissible(book, lex, round.mode, q)
  return { ...round, queue: round.queue.filter(keep), retry: round.retry.filter(keep) }
}

// A word counts toward today's goal only after all of its senses are learned.
// Keep unfinished words first on rollover and refill vacancies after skipping.
function fillPlan(book: Book, lex: Lexicon, preferred: string[] = []): Book {
  const { words, plan } = book
  const ids = new Set<string>()
  for (const [id, item] of Object.entries(words)) {
    if (!item.skipped && item.learned === plan.date && lex.byId.has(id)) ids.add(id)
  }
  const fill = (source: Iterable<string>) => {
    for (const id of source) {
      if (ids.size >= plan.target) break
      const card = words[id]
      if (lex.byId.has(id) && !card?.skipped && !card?.learned) ids.add(id)
    }
  }
  fill(preferred)
  fill(plan.ids)
  if (ids.size < plan.target)
    fill(Object.keys(words).filter((id) => words[id]!.seen > 0 || words[id]!.errors))
  fill(lex.ids)
  const next = { ...book, plan: { ...plan, ids: [...ids] } }
  return {
    ...next,
    lesson: validRound(next, lex, next.lesson),
    exam: validRound(next, lex, next.exam),
    practice: validRound(next, lex, next.practice)
  }
}
export function openBook(saved: EnglishProgress | null, lex: Lexicon, today: string): Book {
  const state = saved ?? emptyEnglish()
  const same = state.plan?.date === today
  const plan = same ? state.plan! : { date: today, target: state.goal, ids: state.plan?.ids ?? [] }
  const book = { ...state, plan, lesson: same ? state.lesson : null }
  return fillPlan(book, lex)
}
function stamp(book: Book): Book {
  const date = book.plan.date
  const days = {
    ...book.history,
    [date]: { ...(book.history[date] ?? blankDay(book.plan.target)), goal: book.plan.target }
  }
  return { ...book, history: days, updatedAt: new Date().toISOString() }
}
export function setGoal(book: Book, lex: Lexicon, goal: number, todayOnly = false): Book {
  if (!Number.isSafeInteger(goal) || goal < 1 || goal > englishSize)
    throw new Error('请填写 1 至 ' + englishSize + ' 之间的整数。')
  const updated: Book = {
    ...book,
    goal: todayOnly ? book.goal : goal,
    plan: { ...book.plan, target: goal }
  }
  const next = fillPlan(updated, lex)
  if (!candidates(book, 'learn').length) next.lesson = null
  if (next.lesson) {
    const extra = next.plan.ids.filter(
      (id) => !book.plan.ids.includes(id) && !next.words[id]?.learned
    )
    const appended = extra.map((id) => question(id, next.words[id]?.seen ?? 0))
    next.lesson = {
      ...next.lesson,
      pool: [...next.plan.ids],
      queue: [...next.lesson.queue, ...appended]
    }
  }
  return stamp(next)
}
export function addToToday(book: Book, lex: Lexicon, id: string): Book {
  const item = book.words[id]
  if (item?.skipped || item?.learned || book.plan.ids.includes(id)) return book
  const next = fillPlan(
    { ...book, plan: { ...book.plan, target: Math.min(englishSize, book.plan.target + 1) } },
    lex,
    [...book.plan.ids, id]
  )
  if (!candidates(book, 'learn').length) next.lesson = null
  if (next.lesson)
    next.lesson = {
      ...next.lesson,
      pool: [...next.plan.ids],
      queue: [...next.lesson.queue, question(id, item?.seen ?? 0)]
    }
  return stamp(next)
}
export function skipTerm(book: Book, lex: Lexicon, id: string): Book {
  const card = book.words[id] ?? newWord()
  const next = fillPlan(
    { ...book, words: { ...book.words, [id]: { ...card, skipped: true } } },
    lex
  )
  if (!candidates(book, 'learn').length) next.lesson = null
  const added = next.plan.ids.filter((word) => !book.plan.ids.includes(word))
  if (next.lesson)
    next.lesson = {
      ...next.lesson,
      pool: [...next.plan.ids],
      queue: [...next.lesson.queue, ...added.map((w) => question(w, next.words[w]?.seen ?? 0))]
    }
  return stamp(next)
}
export function restoreTerm(book: Book, lex: Lexicon, id: string): Book {
  const item = book.words[id]
  if (!item?.skipped) return book
  const card = { ...item }
  delete card.skipped
  const next = fillPlan({ ...book, words: { ...book.words, [id]: card } }, lex, [id])
  if (!candidates(book, 'learn').length) next.lesson = null
  if (next.lesson && !card.learned && next.plan.ids.includes(id)) {
    next.lesson = {
      ...next.lesson,
      pool: [...next.plan.ids],
      queue: [question(id, card.seen), ...next.lesson.queue]
    }
  }
  return stamp(next)
}
export function candidates(book: Book, mode: StudyMode) {
  if (mode === 'learn')
    return book.plan.ids.filter((id) => !book.words[id]?.learned && !book.words[id]?.skipped)
  const list = Object.entries(book.words).filter(
    ([, card]) =>
      !card.skipped &&
      (mode === 'exam'
        ? card.learned && !card.passed
        : mode === 'errors'
          ? !!card.errors
          : !!card.passed)
  )
  list.sort(([, a], [, b]) =>
    mode === 'review'
      ? (a.due ?? '').localeCompare(b.due ?? '')
      : Number(Boolean(b.errors)) - Number(Boolean(a.errors)) ||
        (a.learned ?? '').localeCompare(b.learned ?? '')
  )
  return list.map(([id]) => id)
}

// Interleave meanings horizontally across the cohort before cycling back to
// the same word. Each exam pass can increment a given sense at most once.
function makeQueue(
  book: Book,
  lex: Lexicon,
  mode: StudyMode,
  pool: string[],
  random: () => number
) {
  if (mode === 'learn') return pool.map((id) => question(id, book.words[id]?.seen ?? 0))
  const sets = shuffle(pool, random).map((id) =>
    shuffle(
      lex
        .at(id)[2]
        .map((_, index) => question(id, index))
        .filter((q) => admissible(book, lex, mode, q)),
      random
    )
  )
  const queue: string[] = []
  for (let slot = 0; sets.some((row) => row[slot]); slot++)
    for (const row of sets) if (row[slot]) queue.push(row[slot]!)
  return queue
}
export function nextRound(book: Book, lex: Lexicon, mode: StudyMode, random = Math.random): Book {
  const key = roundKey(mode)
  const prev = book[key]?.mode === mode ? book[key] : null
  if (prev?.queue.length) return book
  const available = candidates(book, mode)
  if (!available.length) return book
  let pool: string[] = [],
    queue: string[] = [],
    round = 1
  if (mode === 'learn') {
    pool = available
    round = (prev?.round ?? 0) + 1
    queue = makeQueue(book, lex, mode, pool, random)
  } else if (mode === 'review' && prev?.retry.length) {
    pool = prev.pool
    queue = shuffle(prev.retry, random)
    round = prev.round + 1
  } else {
    if (prev && (mode === 'exam' || mode === 'errors'))
      pool = prev.pool.filter((id) => available.includes(id))
    if (pool.length) round = prev!.round + 1
    else if (mode === 'review') {
      const due = available.filter((id) => (book.words[id]?.due ?? '') <= book.plan.date)
      pool = (due.length ? due : available).slice(0, 10)
    } else pool = available.slice(0, 10)
    queue = makeQueue(book, lex, mode, pool, random)
  }
  return stamp({ ...book, [key]: { mode, round, pool, queue, answered: 0, correct: 0, retry: [] } })
}
