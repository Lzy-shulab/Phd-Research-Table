import { addDays, addMonths, endOfMonth, endOfWeek, startOfMonth, startOfWeek } from 'date-fns'
import { localDay } from '../shared/arxiv'

const monday = { weekStartsOn: 1 } as const
const noon = (day: string) => new Date(day + 'T12:00:00')
export const weekdays = ['一', '二', '三', '四', '五', '六', '日']

export function changePeriod(day: string, months: boolean, by: number) {
  return localDay(months ? addMonths(noon(day), by) : addDays(noon(day), by * 7))
}

export function daysInView(selected: string, month: boolean) {
  const date = noon(selected)
  const first = startOfWeek(month ? startOfMonth(date) : date, monday)
  const last = endOfWeek(month ? endOfMonth(date) : date, monday)
  const days: string[] = []
  for (let day = first; day <= last; day = addDays(day, 1)) days.push(localDay(day))
  return days
}

export function shortDay(day: string) {
  return `${Number(day.slice(5, 7))}月${Number(day.slice(-2))}日`
}
export function dayHeading(day: string) {
  return `${shortDay(day)} · 周${weekdays[(noon(day).getDay() + 6) % 7]}`
}
export function monthHeading(day: string) {
  return `${day.slice(0, 4)}年${Number(day.slice(5, 7))}月`
}

export function parseMinutes(hours: string, minutes: string) {
  if (![hours, minutes].every((v) => /^\d{0,2}$/.test(v)) || Number(minutes) > 59)
    throw new Error('请填写整小时和 0 到 59 之间的分钟数。')
  const total = Number(hours) * 60 + Number(minutes)
  if (total < 1 || total > 1440) throw new Error('时长应在 1 分钟到 24 小时之间。')
  return total
}
