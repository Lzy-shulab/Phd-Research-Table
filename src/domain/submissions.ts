import { z } from 'zod'
import { isCalendarDate } from './validation'

const date = z.string().refine(isCalendarDate, '请填写有效日期。').nullable()
const stage = z
  .object({
    id: z.uuid().optional(),
    name: z.string().trim().min(1, '请填写状态名称。').max(160, '状态名称不能超过 160 个字符。'),
    occurredOn: z.string().refine(isCalendarDate, '请填写有效的状态日期。')
  })
  .strict()
const reviewItem = z
  .object({
    id: z.uuid(),
    reviewer: z.string().trim().max(100),
    content: z.string().trim().min(1, '请填写返修待办内容。').max(5000),
    response: z.string().trim().max(20000, '单条回复请控制在 20000 字以内。').optional(),
    completed: z.boolean(),
    materialLink: z.string().trim().max(2000),
    taskId: z.uuid().nullable()
  })
  .strict()
const submissionFields = z
  .object({
    title: z.string().trim().min(1, '请填写论文标题。').max(1000),
    journal: z.string().trim().min(1, '请填写投稿期刊或会议。').max(500),
    manuscriptId: z.string().trim().max(200),
    stages: z.array(stage),
    revisionDueDate: date,
    reminderEnabled: z.boolean(),
    reminderDays: z.number().int().min(0).max(30),
    notes: z.string().max(50000),
    revisionCompleted: z.boolean().optional(),
    ended: z.boolean().optional(),
    projectId: z.uuid().nullable().optional(),
    manuscriptPaperId: z.uuid().nullable().optional(),
    manuscriptGroupId: z.uuid().optional(),
    sourceSubmissionId: z.uuid().nullable().optional(),
    reviewItems: z.array(reviewItem).max(100, '每条投稿最多保存 100 条返修事项。').optional()
  })
  .strict()
export const submissionProgressPatchSchema = submissionFields
  .pick({
    title: true,
    journal: true,
    manuscriptId: true,
    stages: true,
    revisionDueDate: true,
    reminderEnabled: true,
    reminderDays: true,
    notes: true,
    revisionCompleted: true,
    ended: true
  })
  .partial()
function validateTimeline(
  input: Pick<z.infer<typeof submissionFields>, 'stages' | 'revisionDueDate'>,
  context: z.RefinementCtx
) {
  const ids = input.stages.flatMap((item) => (item.id ? [item.id] : []))
  if (new Set(ids).size !== ids.length)
    context.addIssue({ code: 'custom', path: ['stages'], message: '投稿状态记录不能重复。' })
  for (let index = 1; index < input.stages.length; index += 1) {
    if (input.stages[index]!.occurredOn < input.stages[index - 1]!.occurredOn)
      context.addIssue({
        code: 'custom',
        path: ['stages', index, 'occurredOn'],
        message: '状态日期需按先后顺序填写。'
      })
  }
  const submittedDate = input.stages[0]?.occurredOn
  if (submittedDate && input.revisionDueDate && input.revisionDueDate < submittedDate)
    context.addIssue({
      code: 'custom',
      path: ['revisionDueDate'],
      message: '返修截止日期不能早于投稿日期。'
    })
}
export const submissionSchema = submissionFields.superRefine(validateTimeline)

// Only progress fields are shared. Website sessions, manuscripts, notes, local links
// and reviewer material stay in the desktop repository.
export const syncedSubmissionSchema = submissionFields
  .pick({
    title: true,
    journal: true,
    manuscriptId: true,
    revisionDueDate: true
  })
  .extend({
    id: z.uuid(),
    stages: z.array(stage.required()),
    revisionCompleted: z.boolean(),
    ended: z.boolean(),
    createdAt: z.iso.datetime()
  })
  .strict()
  .superRefine(validateTimeline)
