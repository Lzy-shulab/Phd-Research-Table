import { z } from 'zod'
import {
  emptyEnglish,
  englishId,
  englishSize,
  examHits,
  type EnglishProgress,
  type PracticeRound,
  type WordProgress
} from '../shared/english'
import { isCalendarDate } from './validation'
const date = z.string().refine(isCalendarDate, '学习日期无效。')
const count = z.number().int().nonnegative()
const headword = z.string().regex(/^[a-zA-Z.-]{1,44}$/)
const token = z.string().regex(/^[a-zA-Z.-]{1,44}:[0-7]$/)
const tokens = z.array(token).max(englishSize * 8)
const goal = count.min(1).max(englishSize)
const round = z
  .object({
    mode: z.enum(['learn', 'exam', 'review', 'errors']),
    round: count.min(1),
    pool: z.array(headword).max(englishSize),
    queue: tokens,
    answered: count,
    correct: count,
    retry: tokens
  })
  .strict()
const card = z
  .object({
    seen: count.max(8),
    hits: z.array(count.max(examHits)).max(8),
    errors: count.max(255),
    skipped: z.boolean().optional(),
    learned: date.optional(),
    passed: date.optional(),
    due: date.optional(),
    box: count.max(8).optional()
  })
  .strict()
export const englishSchema = z
  .object({
    id: z.literal(englishId),
    goal,
    words: z.record(headword, card),
    history: z.record(
      date,
      z.object({ goal, answers: count, correct: count, tests: count }).strict()
    ),
    plan: z
      .object({ date, target: goal, ids: z.array(headword).max(englishSize) })
      .strict()
      .nullable(),
    lesson: round.nullable(),
    exam: round.nullable(),
    practice: round.nullable(),
    updatedAt: z.iso.datetime()
  })
  .strict()
const firstDate = (a?: string, b?: string) => (!a ? b : !b ? a : a < b ? a : b)
// Parallel attempts at the same meaning may be replays of the same question.
// Never add the two counters together or a single pass could count twice.
function joinCard(
  base: WordProgress | undefined,
  older: WordProgress,
  newer: WordProgress,
  date: string
): WordProgress {
  const r = { ...newer }
  r.seen = Math.max(older.seen, newer.seen)
  r.hits = Array.from({ length: Math.max(older.hits.length, newer.hits.length) }, (_, i) =>
    Math.max(older.hits[i] ?? 0, newer.hits[i] ?? 0)
  )
  const oldChanges = older.errors ^ (base?.errors ?? 0)
  const newChanges = newer.errors ^ (base?.errors ?? 0)
  r.errors =
    (newer.errors & ~(oldChanges & ~newChanges)) | (older.errors & oldChanges & ~newChanges)
  const learned = firstDate(older.learned, newer.learned)
  if (learned) r.learned = learned
  const passed = firstDate(older.passed, newer.passed)
  if (passed) {
    r.passed = passed
    if (older.due && (!r.due || base?.due === newer.due)) {
      r.due = older.due
      r.box = older.box ?? 0
    }
  } else if (
    learned &&
    r.hits.length === r.seen &&
    r.hits.length &&
    r.hits.every((n) => n >= examHits)
  ) {
    r.passed = date
    const next = new Date(date + 'T00:00:00Z')
    next.setUTCDate(next.getUTCDate() + 1)
    r.due = next.toISOString().slice(0, 10)
    r.box = 0
  }
  if (!!newer.skipped === !!base?.skipped && !!older.skipped !== !!base?.skipped) {
    if (older.skipped) r.skipped = true
    else delete r.skipped
  }
  return r
}
function joinRound(older: PracticeRound | null, newer: PracticeRound | null) {
  if (!older || !newer || older.mode !== newer.mode) return newer ?? older
  if (older.pool.length !== newer.pool.length || !older.pool.every((w) => newer.pool.includes(w)))
    return newer
  if (older.round !== newer.round) return newer.round > older.round ? newer : older
  const remaining = new Set(older.queue)
  return {
    ...newer,
    queue: newer.queue.filter((q) => remaining.has(q)),
    answered: Math.max(older.answered, newer.answered),
    correct: Math.max(older.correct, newer.correct),
    retry: [...new Set([...older.retry, ...newer.retry])]
  }
}
export function combineEnglish(
  original: EnglishProgress | null,
  one: EnglishProgress,
  two: EnglishProgress
): EnglishProgress {
  const base = original ?? emptyEnglish()
  const [older, newer] = one.updatedAt > two.updatedAt ? [two, one] : [one, two]
  const words = { ...older.words, ...newer.words }
  for (const [term, word] of Object.entries(older.words)) {
    const recent = newer.words[term]
    if (recent)
      words[term] = joinCard(
        base.words[term],
        word,
        recent,
        newer.plan?.date ?? newer.updatedAt.slice(0, 10)
      )
  }
  const history = { ...older.history, ...newer.history }
  for (const [date, day] of Object.entries(older.history)) {
    const recent = newer.history[date],
      prev = base.history[date]
    if (!recent) continue
    history[date] = {
      goal: recent.goal !== prev?.goal ? recent.goal : day.goal,
      answers: Math.max(
        day.answers,
        recent.answers,
        day.answers + recent.answers - (prev?.answers ?? 0)
      ),
      correct: Math.max(
        day.correct,
        recent.correct,
        day.correct + recent.correct - (prev?.correct ?? 0)
      ),
      tests: Math.max(day.tests, recent.tests, day.tests + recent.tests - (prev?.tests ?? 0))
    }
  }
  const goal = newer.goal !== base.goal ? newer.goal : older.goal
  let plan = newer.plan ?? older.plan
  if (plan && older.plan?.date === plan.date) {
    const oldTarget = base.plan?.date === plan.date ? base.plan.target : base.goal
    const target = plan.target === oldTarget ? older.plan.target : plan.target
    const ids = [...new Set([...plan.ids, ...older.plan.ids])].filter((id) => !words[id]?.skipped)
    plan = { ...plan, ids, target }
  }
  // An independent goal edit should not restart a partly answered round.
  const sameDay = older.plan?.date === newer.plan?.date
  let lesson = sameDay ? joinRound(older.lesson, newer.lesson) : newer.lesson
  if (lesson && plan) {
    const assigned = new Set(lesson.pool)
    const extras = plan.ids.filter(
      (id) => !assigned.has(id) && !words[id]?.learned && !words[id]?.skipped
    )
    lesson = {
      ...lesson,
      pool: [...lesson.pool, ...extras],
      queue: [...lesson.queue, ...extras.map((id) => id + ':' + (words[id]?.seen ?? 0))]
    }
  }
  return {
    ...newer,
    goal,
    words,
    history,
    plan,
    lesson,
    exam: joinRound(older.exam, newer.exam),
    practice: joinRound(older.practice, newer.practice)
  }
}
