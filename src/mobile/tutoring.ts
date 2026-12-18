import { Preferences } from '@capacitor/preferences'
import { z } from 'zod'
import { isCalendarDate } from '../domain/validation'
import { openPrivateData } from './privateData'

const lessonSchema = z
  .object({
    id: z.string().uuid(),
    date: z
      .string()
      .refine((date) => isCalendarDate(date.length === 7 ? date + '-01' : date), '请选择日期。'),
    // Zero minutes means an expense or an imported amount with no recorded duration.
    minutes: z.number().int().min(0).max(1440),
    cents: z
      .number()
      .int()
      .min(-999999999)
      .max(999999999)
      .refine((c) => c !== 0),
    note: z.string().max(200).default(''),
    suggestions: z
      .array(z.object({ day: z.number().int().min(1).max(31), cents: z.number().int().positive() }))
      .optional()
  })
  .extend({ createdAt: z.iso.datetime() })
export type Lesson = z.infer<typeof lessonSchema>
const lessonsSchema = z.array(lessonSchema)
const savedData = z.object({ items: lessonsSchema, imported: z.boolean().default(false) })
const localKey = (userId: string) => 'research-tutoring-v1-' + userId

// Older installs kept an array. Keep every existing row, including its optional text.
async function readData(userId: string) {
  const { value } = await Preferences.get({ key: localKey(userId) })
  const data = value ? JSON.parse(value) : []
  return savedData.parse(Array.isArray(data) ? { items: data } : data)
}

async function persist(userId: string, items: Lesson[], imported: boolean) {
  const data = savedData.parse({ items, imported })
  await Preferences.set({ key: localKey(userId), value: JSON.stringify(data) })
}

export function mergeHistory(existing: Lesson[], history: Lesson[]) {
  const ids = new Set(existing.map((item) => item.id))
  const incoming = history.filter((item) => {
    if (ids.has(item.id)) return false
    const sameDay = existing.filter((other) => other.date === item.date)
    return (
      !sameDay.some((other) => other.cents === item.cents) &&
      sameDay.reduce((sum, other) => sum + other.cents, 0) !== item.cents
    )
  })
  // Amounts suggested for a cropped date stay inside the monthly balance until confirmed.
  const imported = incoming.flatMap((item) => {
    if (!item.suggestions?.length) return [item]
    let cents = item.cents
    const suggestions = item.suggestions.filter((suggestion) => {
      const day = item.date + '-' + String(suggestion.day).padStart(2, '0')
      const known = existing
        .filter((other) => other.date === day)
        .reduce((sum, other) => sum + other.cents, 0)
      if (known !== suggestion.cents) return true
      cents -= known
      return false
    })
    return cents ? [{ ...item, cents, suggestions }] : []
  })
  return [...existing, ...imported]
}

export async function readLessons(
  userId: string,
  bundle: string = import.meta.env.VITE_PRIVATE_LEDGER ?? ''
): Promise<Lesson[]> {
  const saved = await readData(userId)
  if (!bundle || saved.imported) return saved.items
  const history = lessonsSchema.parse((await openPrivateData(userId, bundle)) ?? [])
  if (!history.length) return saved.items
  const items = mergeHistory(saved.items, history)
  await persist(userId, items, true)
  return items
}

export async function writeLessons(userId: string, lessons: Lesson[]) {
  const { imported } = await readData(userId)
  await persist(userId, lessons, imported)
}

export function parseCents(input: string) {
  const text = input.trim().replace('。', '.').replace('．', '.')
  if (!/^\d{1,7}(?:\.\d{1,2})?$/.test(text)) throw new Error('请输入金额，最多保留两位小数。')
  const [whole, fraction = ''] = text.split('.')
  const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
  if (cents <= 0) throw new Error('金额需要大于 0 元。')
  return cents
}

const money = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const formatPay = (cents: number) => money.format(cents / 100)
export const signedPay = (cents: number) => (cents > 0 ? '+' : '') + formatPay(cents)
export function cellPay(cents: number) {
  const amount = Math.abs(cents) / 100
  const tiny =
    amount >= 10000 ? (amount / 10000).toFixed(1).replace(/\.0$/, '') + '万' : String(amount)
  return (cents < 0 ? '-' : '') + tiny
}
export const signedCell = (cents: number) => (cents > 0 ? '+' : '') + cellPay(cents)
export const isMonthly = (entry: Lesson) => entry.date.length === 7
export function editLedger(entries: Lesson[], original: Lesson | null, entry: Lesson | null) {
  const rest = original ? entries.filter((item) => item.id !== original.id) : entries
  if (!entry) return rest
  if (original && isMonthly(original) && !isMonthly(entry)) {
    if (
      !entry.date.startsWith(original.date + '-') ||
      Math.sign(entry.cents) !== Math.sign(original.cents) ||
      Math.abs(entry.cents) > Math.abs(original.cents)
    )
      throw new Error('分配日期须在当月，金额不能超过未分日余额。')
    const left = original.cents - entry.cents
    if (left) {
      const suggestions =
        original.suggestions?.filter((item) => item.day !== Number(entry.date.slice(8))) ?? []
      rest.push({
        ...original,
        cents: left,
        suggestions: suggestions.reduce((sum, s) => sum + s.cents, 0) <= left ? suggestions : []
      })
    }
    return [...rest, { ...entry, id: crypto.randomUUID() }]
  }
  return [...rest, entry]
}
function ledgerTotals(items: Lesson[]) {
  let income = 0,
    deduction = 0,
    minutes = 0,
    timed = 0,
    sessions = 0
  for (const item of items) {
    if (item.cents > 0) income += item.cents
    else deduction -= item.cents
    if (!isMonthly(item) && item.minutes > 0 && item.cents > 0) {
      minutes += item.minutes
      timed += item.cents
      sessions++
    }
  }
  return {
    income,
    deduction,
    cents: income - deduction,
    minutes,
    sessions,
    hourly: minutes ? Math.round((timed * 60) / minutes) : null
  }
}

export function yearLedger(lessons: Lesson[], year: number) {
  const items = lessons.filter((entry) => entry.date.startsWith(`${year}-`))
  const months = Array<number>(12).fill(0)
  for (const item of items) {
    const index = Number(item.date.slice(5, 7)) - 1
    months[index] = months[index]! + item.cents
  }
  return { ...ledgerTotals(items), months }
}

export function monthLedger(lessons: Lesson[], date: string) {
  const month = date.slice(0, 7)
  const items = lessons
    .filter((entry) => entry.date.startsWith(month))
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const days = new Map<string, { cents: number; minutes: number; count: number }>()
  for (const item of items) {
    if (isMonthly(item)) continue
    const daily = days.get(item.date) ?? { cents: 0, minutes: 0, count: 0 }
    daily.cents += item.cents
    daily.minutes += item.minutes
    daily.count++
    days.set(item.date, daily)
  }
  return { ...ledgerTotals(items), items, days, pending: items.filter(isMonthly) }
}
