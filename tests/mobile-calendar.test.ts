import { describe, expect, it, vi } from 'vitest'
import { changePeriod, daysInView, parseMinutes } from '../src/mobile/dates'
import {
  cellPay,
  editLedger,
  mergeHistory,
  signedCell,
  monthLedger,
  yearLedger,
  parseCents,
  readLessons,
  writeLessons,
  type Lesson
} from '../src/mobile/tutoring'

const memory = vi.hoisted(() => new Map<string, string>())
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: memory.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => {
      memory.set(key, value)
    }
  }
}))
const lesson = (date: string, minutes: number, cents: number): Lesson => ({
  id: crypto.randomUUID(),
  createdAt: new Date().toISOString(),
  date,
  minutes,
  cents,
  note: ''
})
describe('mobile date selection and tuition', () => {
  it('starts on Monday and clamps month changes at the last day', () => {
    expect(daysInView('2027-01-01', false)[0]).toBe('2026-12-28')
    expect(daysInView('2026-11-01', true)).toHaveLength(42)
    expect(changePeriod('2028-01-31', true, 1)).toBe('2028-02-29')
    expect(changePeriod('2026-12-28', false, 1)).toBe('2027-01-04')
  })
  it('adds per-lesson fees in cents and calculates a weighted hourly rate', () => {
    const date = '2026-12-14'
    const result = monthLedger(
      [
        lesson(date, parseMinutes('1', '30'), parseCents('150.2')),
        lesson(date, 120, parseCents('200.05')),
        lesson('2027-01-01', 60, 9900)
      ],
      date
    )
    expect(result.days.get(date)).toEqual({ minutes: 210, cents: 35025, count: 2 })
    expect(result.hourly).toBe(10007)
    expect(cellPay(15000)).toBe('150')
    expect(cellPay(15035)).toBe('150.35')
    expect(() => parseCents('10.005')).toThrow()
    expect(() => parseMinutes('1', '60')).toThrow()
    expect(() => parseMinutes('0', '0')).toThrow()
  })
  it('shows the net on a mixed day and excludes undated receipts and fees from hours', () => {
    const day = '2026-11-01'
    const known = lesson(day, 90, 18000)
    const fee = lesson(day, 0, -6000)
    const prior = lesson('2026-11-03', 0, 25000)
    const monthly = {
      ...lesson('2026-11', 0, 50000),
      suggestions: [
        { day: 5, cents: 20000 },
        { day: 6, cents: 30000 }
      ]
    }
    const result = monthLedger([known, fee, prior, monthly], day)
    expect(result).toMatchObject({
      income: 93000,
      deduction: 6000,
      cents: 87000,
      minutes: 90,
      sessions: 1,
      hourly: 12000
    })
    expect(result.days.get(day)?.cents).toBe(12000)
    expect(result.days.has('2026-11-05')).toBe(false)
    expect(signedCell(12000)).toBe('+120')
    expect(signedCell(-6050)).toBe('-60.5')
    const split = editLedger(result.items, monthly, lesson('2026-11-05', 0, 20000))
    const updated = monthLedger(split, day)
    expect(updated.cents).toBe(result.cents)
    expect(updated.pending[0]).toMatchObject({
      cents: 30000,
      suggestions: [{ day: 6, cents: 30000 }]
    })
    expect(() => editLedger(result.items, monthly, lesson('2026-10-01', 0, 40000))).toThrow('当月')
    expect(() => editLedger(result.items, monthly, lesson(day, 0, 52000))).toThrow('不能超过')
  })
  it('keeps previous hours and notes when an imported daily net is already accounted for', () => {
    const saved = { ...lesson('2026-09-03', 90, 15000), note: '已有记录' }
    const fee = lesson(saved.date, 0, -2000)
    const same = lesson(saved.date, 0, 13000)
    const other = lesson('2026-09-10', 0, 20000)
    const month = {
      ...lesson('2026-09', 0, 30000),
      suggestions: [
        { day: 9, cents: 10000 },
        { day: 10, cents: 20000 }
      ]
    }
    const rows = mergeHistory([saved, fee, other], [same, month])
    expect(rows).toHaveLength(4)
    expect(rows[0]).toEqual(saved)
    expect(rows[3]).toMatchObject({ cents: 10000, suggestions: [{ day: 9, cents: 10000 }] })
  })
  it('totals the calendar year once, including unsplit balances and deductions', () => {
    const balance = {
      ...lesson('2026-06', 0, 30000),
      suggestions: [{ day: 5, cents: 15000 }]
    }
    const items = [
      lesson('2025-12-31', 60, 5000),
      lesson('2026-01-01', 90, 15035),
      balance,
      lesson('2026-07-02', 0, -7035),
      lesson('2026-12-31', 120, 20000),
      lesson('2027-01-01', 60, 9000)
    ]
    const result = yearLedger(items, 2026)
    expect(result).toMatchObject({
      income: 65035,
      deduction: 7035,
      cents: 58000,
      months: [15035, 0, 0, 0, 0, 30000, -7035, 0, 0, 0, 0, 20000]
    })
    const split = editLedger(items, balance, lesson('2026-06-05', 0, 15000))
    expect(yearLedger(split, 2026)).toEqual(result)
  })
  it('keeps the ledger on this phone and separate from all synced records and other accounts', async () => {
    const item = lesson('2026-12-14', 90, 15000)
    await writeLessons('a', [item])
    expect(await readLessons('a')).toEqual([item])
    expect(await readLessons('b')).toEqual([])
    expect([...memory.keys()]).toEqual(['research-tutoring-v1-a'])
  })
})
