import { z } from 'zod'
import { syncedSubmissionSchema } from '../domain/submissions'
import { englishSchema } from '../domain/english-progress'
import { projectCreateSchema, taskPatchSchema, validateSchedule } from '../domain/validation'
import {
  stipendListSchema,
  checkinListSchema,
  checkinAbsenceListSchema,
  checkinEndAt,
  isOpenCheckin,
  checkinDayParts
} from '../domain/reports'
import type { SyncKind, SyncPayload } from '../shared/cloud-sync'
import type { CheckinEntry } from '../shared/reports'

const timestamp = z.iso.datetime()
const task = taskPatchSchema
  .required()
  .extend({
    id: z.string().uuid(),
    status: z.enum(['inbox', 'planned', 'completed']),
    seriesId: z.string().uuid().nullable(),
    recurrence: z.literal('weekly').nullable(),
    occurrenceDate: z.string().nullable(),
    sourceType: z.enum(['manual', 'paper', 'submission', 'template']),
    sourceId: z.string().uuid().nullable(),
    order: z.number().int(),
    createdAt: timestamp,
    updatedAt: timestamp,
    completedAt: timestamp.nullable()
  })
  .strict()
  .superRefine((value, ctx) => {
    if ((value.status === 'completed') !== Boolean(value.completedAt))
      ctx.addIssue({ code: 'custom', message: '任务完成状态与完成时间不一致。' })
    if (
      value.status !== 'completed' &&
      value.status !== (value.scheduledDate ? 'planned' : 'inbox')
    )
      ctx.addIssue({ code: 'custom', message: '任务日期与状态不一致。' })
    try {
      validateSchedule(value)
    } catch (error) {
      ctx.addIssue({ code: 'custom', message: (error as Error).message })
    }
  })
const project = projectCreateSchema
  .extend({
    id: z.string().uuid(),
    createdAt: timestamp,
    updatedAt: timestamp,
    archivedAt: timestamp.nullable()
  })
  .strict()
const nullableNumber = z.number().finite().nullable()
const codex = z.object({
  windows: z.array(
    z.object({
      label: z.string(),
      durationMinutes: nullableNumber,
      remainingPercent: z.number().min(0).max(100).nullable(),
      resetsAt: nullableNumber
    })
  ),
  availableResetCredits: nullableNumber,
  resetExpirations: z.array(nullableNumber).nullable(),
  updatedAt: nullableNumber,
  error: z.string().nullable()
})
const gpu = z.object({
  auth: z.enum(['unknown', 'required', 'ready']),
  error: z.string().nullable(),
  updatedAt: z.string().nullable(),
  total: z.number(),
  idle: z.number(),
  busy: z.number(),
  unknown: z.number(),
  servers: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      collectedAt: z.string(),
      fresh: z.boolean(),
      warning: z.string(),
      devices: z.array(
        z.object({
          id: z.string(),
          key: z.string(),
          index: z.number(),
          name: z.string(),
          state: z.enum(['idle', 'busy', 'unknown']),
          utilization: nullableNumber,
          memoryUsedMb: nullableNumber,
          memoryTotalMb: nullableNumber,
          owners: z.array(z.string()),
          workloads: z.number()
        })
      )
    })
  )
})
export function parsePayload(kind: SyncKind, id: string, input: unknown): SyncPayload {
  const schemas = {
    project,
    task,
    checkin: checkinListSchema.element,
    absence: checkinAbsenceListSchema.element,
    stipend: stipendListSchema.element,
    submission: syncedSubmissionSchema,
    english: englishSchema,
    gpu,
    codex
  }
  const parsed = schemas[kind].parse(input)
  if ('id' in parsed && parsed.id !== id) throw new Error('同步记录标识不一致。')
  return parsed
}
export function validateCheckinCollection(entries: CheckinEntry[]) {
  checkinListSchema.parse(entries)
  if (entries.filter(isOpenCheckin).length > 1)
    throw new Error('另一台设备也开始了打卡，请先结束或移除重复的打卡。')
  const timed = entries
    .filter((item) => item.startTime)
    .sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`))
  for (let i = 1; i < timed.length; i++) {
    const previous = timed[i - 1]!,
      current = timed[i]!
    if (
      (checkinEndAt(previous) ?? Infinity) >
      new Date(`${current.date}T${current.startTime}:00`).getTime()
    )
      throw new Error('两台设备的打卡时段重叠，请在打卡页调整对应记录。')
  }
  const minutes: Record<string, number> = {}
  for (const entry of entries)
    for (const part of checkinDayParts(entry))
      minutes[part.date] = (minutes[part.date] ?? 0) + part.minutes
  if (Object.values(minutes).some((value) => value > 1440))
    throw new Error('同一天累计打卡时长不能超过 24 小时。')
}

export function validateAbsences(entries: unknown[]) {
  const ordered = checkinAbsenceListSchema
    .parse(entries)
    .sort((a, b) => a.startDate.localeCompare(b.startDate))
  for (let i = 1; i < ordered.length; i++) {
    if (ordered[i]!.startDate <= ordered[i - 1]!.endDate)
      throw new Error('所选日期已有出差或请假，请编辑原记录或调整日期。')
  }
}
