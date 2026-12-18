import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { practiceVariant, contextFor } from '../src/english/contexts'
import { Lexicon, type Entry } from '../src/english/lexicon'
import {
  openBook,
  nextRound,
  answerQuestion,
  skipTerm,
  restoreTerm,
  setGoal,
  addToToday,
  splitQuestion,
  roundKey,
  candidates,
  type Book
} from '../src/english/engine'
import { englishSchema, combineEnglish } from '../src/domain/english-progress'
import { englishDayInfo, englishSize, type StudyMode } from '../src/shared/english'
import { mergeRecord } from '../src/sync/engine'
const lex = new Lexicon(JSON.parse(readFileSync('src/english/cet6.json', 'utf8')) as Entry[])
const date = '2026-12-14'
const initial = (n = 10) => setGoal(openBook(null, lex, date), lex, n)
const next = (b: Book, mode: StudyMode = 'learn') => nextRound(b, lex, mode, () => 0.27)
const answer = (book: Book, mode: StudyMode = 'learn', ok = true) => {
  const token = book[roundKey(mode)]!.queue[0]!
  const [word, index] = splitQuestion(token)
  return answerQuestion(book, lex, mode, token, ok ? lex.at(word)[2][index]![1] : null)
}
const complete = (book: Book, mode: StudyMode = 'learn') => {
  let updated = next(book, mode)
  const count = updated[roundKey(mode)]!.queue.length
  for (let i = 0; i < count; i++) updated = answer(updated, mode)
  return updated
}
const learn = (n: number) => {
  let book = initial(n)
  for (let i = 0; i < 8 && candidates(book, 'learn').length; i++) book = complete(book)
  return book
}
describe('CET-6 study and testing', () => {
  it('rotates exam contexts without making another sense a distractor for the first batch', () => {
    for (const id of initial().plan.ids) {
      const senses = lex.at(id)[2]
      for (const [i, sense] of senses.entries()) {
        const optionSet = practiceVariant(id, i)!
        const prompts = [0, 1, 2, 3].map((r) => contextFor(id, i, r, sense[2]))
        expect(new Set(prompts).size).toBe(4)
        expect(optionSet.slice(3).some((item) => senses.some((other) => item === other[1]))).toBe(
          false
        )
        expect(new Set(optionSet.slice(3)).size).toBeGreaterThanOrEqual(4)
      }
    }
  })
  it('keeps the current meaning while the other device extends a plan, and retains over a year of daily history', () => {
    const start = initial(2)
    const studied = answer(next(start))
    const changed = setGoal(start, lex, 4, true)
    const joined = openBook(combineEnglish(start, studied, changed), lex, date)
    expect(joined.lesson?.queue).toEqual(['novel:0', 'yield:0', 'discipline:0'])
    const old = { goal: 2, answers: 6, tests: 0, correct: 5 }
    for (let n = 0; n < 450; n++) {
      joined.history[new Date(Date.UTC(2025, 0, n + 1)).toISOString().slice(0, 10)] = old
    }
    const saved = answer(joined)
    expect(saved.history['2025-01-01']).toEqual(old)
  })
  it('takes the full ten-word cohort through every learning sense and three distinct exam passes with a mid-pass restart', () => {
    let book = initial()
    const first = book.plan.ids
    const count = first.reduce((n, word) => n + lex.at(word)[2].length, 0)
    expect(count).toBe(30)
    for (let i = 0; i < 4; i++) {
      book = next(book)
      expect(new Set(book.lesson!.queue.map((q) => q.split(':')[0])).size).toBe(
        book.lesson!.queue.length
      )
      expect(book.lesson!.queue.every((q) => q.endsWith(':' + i))).toBe(true)
      book = complete(book)
    }
    expect(englishDayInfo(book, date)).toMatchObject({
      learned: 10,
      known: 10,
      pending: 10,
      mastered: 0
    })
    for (let pass = 1; pass <= 3; pass++) {
      book = next(book, 'exam')
      expect(book.exam!.queue).toHaveLength(count)
      expect(new Set(book.exam!.queue).size).toBe(count)
      for (let i = 0; i < count; i++) {
        book = answer(book, 'exam')
        if (i === 16)
          book = openBook(englishSchema.parse(JSON.parse(JSON.stringify(book))), lex, date)
      }
      expect(Object.values(book.words).every((w) => w.hits.every((n) => n === pass))).toBe(true)
      if (pass < 3) expect(englishDayInfo(book, date).mastered).toBe(0)
    }
    expect(englishDayInfo(book, date)).toMatchObject({
      mastered: 10,
      pending: 0,
      stats: { tests: 90, answers: 120 }
    })
    const tomorrow = openBook(book, lex, '2026-12-15')
    expect(tomorrow.plan.ids).toHaveLength(10)
    expect(tomorrow.plan.ids.every((id) => !first.includes(id))).toBe(true)
    expect(englishDayInfo(tomorrow, '2026-12-15').due).toBe(10)
    expect(complete(book, 'review').words.address?.due).toBe('2026-12-15')
  })
  it('starts at round one for additional words after the previous batch is complete', () => {
    const book = learn(2)
    const extra = next(setGoal(book, lex, 3, true))
    expect(extra.lesson).toMatchObject({ round: 1, answered: 0, correct: 0, queue: ['yield:0'] })
    expect(next(addToToday(book, lex, 'scale')).lesson?.queue).toEqual(['scale:0'])
  })
  it('offers four different options with exactly one matching sense across the entire offline dictionary', () => {
    expect(lex.ids).toHaveLength(englishSize)
    expect(lex.byId.size).toBe(englishSize)
    let defects = 0,
      total = 0
    for (const [id, ipa, senses] of lex.entries) {
      if (!ipa || !senses.length || !/^[a-zA-Z.-]+$/.test(id)) defects++
      for (let i = 0; i < senses.length; i++) {
        const options = lex.choices(id, i, () => 0.381)
        total++
        if (
          options.length !== 4 ||
          new Set(options).size !== 4 ||
          !options.includes(senses[i]![1]) ||
          options.some((cn) => !/[一-龥]/.test(cn)) ||
          options.filter((cn) => senses.some((s) => s[1] === cn)).length !== 1
        )
          defects++
      }
    }
    expect(total).toBeGreaterThan(7700)
    expect(defects).toBe(0)
  }, 15000)
  it('starts with ten unique words, drills one meaning per round and retries a miss without granting credit', () => {
    const fresh = openBook(null, lex, date)
    expect(fresh.plan.ids).toHaveLength(10)
    const round = next(fresh),
      original = round.lesson!.queue
    expect(new Set(original.map((q) => splitQuestion(q)[0])).size).toBe(10)
    expect(original.every((q) => q.endsWith(':0'))).toBe(true)
    expect(candidates(round, 'exam')).toEqual([])
    let board = answer(round, 'learn', false)
    expect(answerQuestion(board, lex, 'learn', original[0]!, null)).toBe(board)
    for (let i = 1; i < 10; i++) board = answer(board)
    expect(board.lesson).toMatchObject({ answered: 10, correct: 9, queue: [] })
    board = next(board)
    expect(board.lesson!.queue[0]).toBe('address:0')
    expect(board.lesson!.queue[1]).toBe('novel:1')
    expect(board.words.address!.errors).toBe(1)
    board = answer(board)
    expect(board.words.address!.errors).toBe(0)
    board = answer(board)
    expect(candidates(board, 'exam')).toEqual(['novel'])
    expect(englishSchema.parse(board)).toEqual(board)
  })
  it('persists manual goals and temporary additions, can include a specific word, and rolls unfinished words into the next day', () => {
    let book = next(initial(3))
    book = answer(book)
    book = setGoal(book, lex, 5, true)
    expect(book.lesson!.queue).toHaveLength(4)
    book = addToToday(book, lex, 'verify')
    expect(book.plan.ids).toHaveLength(6)
    expect(book.lesson!.queue.at(-1)).toBe('verify:0')
    const reloaded = openBook(englishSchema.parse(JSON.parse(JSON.stringify(book))), lex, date)
    expect(reloaded.lesson?.queue).toEqual(book.lesson?.queue)
    expect(reloaded.plan.target).toBe(6)
    const tomorrow = openBook(reloaded, lex, '2026-12-15')
    expect(tomorrow.plan.ids).toHaveLength(3)
    expect(tomorrow.goal).toBe(3)
    expect(next(tomorrow).lesson!.queue[0]).toBe('address:1')
    expect(englishDayInfo(tomorrow, date).stats?.answers).toBe(1)
    expect(() => setGoal(tomorrow, lex, 0)).toThrow()
    expect(() => setGoal(tomorrow, lex, 2.2)).toThrow()
  })
  it('skips without reducing quota, removes from future drills and permits restoring', () => {
    let book = next(initial())
    book = skipTerm(book, lex, 'address')
    expect(book.plan.ids).toHaveLength(10)
    expect(book.plan.ids).not.toContain('address')
    expect(book.lesson!.queue).toHaveLength(10)
    expect(book.lesson!.queue).not.toContain('address:0')
    const tomorrow = openBook(book, lex, '2026-12-15')
    expect(tomorrow.plan.ids).not.toContain('address')
    expect(restoreTerm(tomorrow, lex, 'address').plan.ids).toContain('address')
    book = next(learn(1), 'exam')
    book = skipTerm(book, lex, 'address')
    expect(candidates(book, 'exam')).toHaveLength(0)
    expect(book.exam?.queue).toHaveLength(0)
    expect(book.plan.ids).toEqual(['novel'])
  })
  it('requires three independent exam hits per sense, retains credit for other senses and schedules review', () => {
    let book = learn(1)
    expect(book.words.address!.hits).toEqual([0, 0, 0])
    book = complete(book, 'exam')
    expect(book.words.address!.hits).toEqual([1, 1, 1])
    book = next(book, 'exam')
    const miss = splitQuestion(book.exam!.queue[0]!)[1]
    book = answer(book, 'exam', false)
    book = answer(answer(book, 'exam'), 'exam')
    book = complete(book, 'exam')
    expect(book.words.address!.passed).toBeUndefined()
    expect(book.words.address!.hits[miss]).toBe(2)
    expect(next(book, 'exam').exam!.queue).toHaveLength(1)
    book = complete(book, 'exam')
    expect(book.words.address).toMatchObject({ hits: [3, 3, 3], passed: date, due: '2026-12-15' })
    expect(candidates(book, 'exam')).toHaveLength(0)
    book = complete(openBook(book, lex, '2026-12-15'), 'review')
    expect(book.words.address!.due).toBe('2026-12-18')
    expect(englishDayInfo(book, date).stats?.tests).toBe(10)
  })
  it('includes previously learned words, lets an interrupted test resume after error practice and never treats practice as exam credit', () => {
    let book = next(openBook(learn(2), lex, '2026-12-17'), 'exam')
    expect(book.exam?.pool).toHaveLength(2)
    const wrong = book.exam!.queue[0]!
    book = answer(book, 'exam', false)
    const waiting = book.exam!.queue
    book = complete(book, 'errors')
    expect(book.words[splitQuestion(wrong)[0]]!.hits.every((x) => x === 0)).toBe(true)
    expect(book.exam!.queue).toEqual(waiting)
    expect(candidates(book, 'errors')).toHaveLength(0)
    expect(next(book, 'exam').exam!.queue).toEqual(waiting)
  })
  it('keeps independent progress on two devices without counting a shared question twice', () => {
    const original = learn(2)
    const a = answer(next(original, 'exam'), 'exam')
    const b = skipTerm(a, lex, 'verify')
    const c = combineEnglish(original, b, a)
    expect(c.words.verify?.skipped).toBe(true)
    expect(
      Object.values(c.words)
        .flatMap((w) => w.hits)
        .reduce((s, n) => s + n, 0)
    ).toBe(1)
    expect(mergeRecord(null, a, b).conflict).toBe(false)
    expect(englishSchema.parse(c)).toEqual(c)
  })
})
