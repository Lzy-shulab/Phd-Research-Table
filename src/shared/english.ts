// The dictionary is packaged separately. Records store only the stable headword
// and its sense numbers so that neither IPC nor cloud updates carry definitions.
export const englishId = 'cet6' as const
export const englishSize = 5407
export const defaultEnglishGoal = 10
export const examHits = 3
export type StudyMode = 'learn' | 'exam' | 'review' | 'errors'

export interface WordProgress {
  seen: number
  hits: number[]
  errors: number
  skipped?: boolean
  learned?: string
  passed?: string
  due?: string
  box?: number
}

export interface PracticeRound {
  mode: StudyMode
  round: number
  pool: string[]
  queue: string[]
  answered: number
  correct: number
  retry: string[]
}

export interface EnglishDay {
  goal: number
  answers: number
  correct: number
  tests: number
}

export interface EnglishProgress {
  id: typeof englishId
  goal: number
  words: Record<string, WordProgress>
  history: Record<string, EnglishDay>
  plan: {
    date: string
    target: number
    ids: string[]
  } | null
  lesson: PracticeRound | null
  exam: PracticeRound | null
  practice: PracticeRound | null
  updatedAt: string
}

export function emptyEnglish(): EnglishProgress {
  return {
    id: englishId,
    goal: defaultEnglishGoal,
    words: {},
    history: {},
    plan: null,
    lesson: null,
    exam: null,
    practice: null,
    updatedAt: '1970-01-01T00:00:00.000Z'
  }
}
export function englishDayInfo(data: EnglishProgress | null, day: string) {
  let learned = 0,
    passed = 0,
    pending = 0,
    skipped = 0,
    known = 0,
    due = 0,
    errors = 0,
    mastered = 0
  for (const card of Object.values(data?.words ?? {})) {
    if (card.skipped) {
      skipped++
      continue
    }
    if (card.errors) errors++
    if (!card.learned) continue
    known++
    if (card.learned === day) learned++
    if (card.passed === day) passed++
    if (!card.passed) pending++
    else {
      mastered++
      if (card.due && card.due <= day) due++
    }
  }
  const stats = data?.history[day]
  const planned =
    data?.plan?.date === day ? data.plan.target : (stats?.goal ?? data?.goal ?? defaultEnglishGoal)
  const target =
    stats && day !== data?.plan?.date
      ? stats.goal
      : Math.min(planned, englishSize - skipped - known + learned)
  return { learned, passed, pending, skipped, known, due, errors, mastered, target, stats }
}
