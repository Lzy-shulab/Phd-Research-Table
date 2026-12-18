import type { Task, Project, Result, Submission, SubmissionStage } from './types'
import type { CheckinEntry, CheckinAbsenceEntry, StipendEntry } from './reports'
import type { CodexUsageSnapshot } from './codex-usage'
import type { GpuMonitorSnapshot } from './gpu'
import type { EnglishProgress } from './english'

export const cloudConfig = {
  url: 'https://ddaetdqyownwtsoyazsf.supabase.co',
  publishableKey: 'sb_publishable_R1NZ-KhMY4O2NBU_ixR6PQ_HqAw1ziq'
}
export const syncKinds = [
  'project',
  'task',
  'checkin',
  'absence',
  'stipend',
  'submission',
  'english',
  'gpu',
  'codex'
] as const
export type SyncKind = (typeof syncKinds)[number]
export type SubmissionProgress = Pick<
  Submission,
  | 'id'
  | 'title'
  | 'journal'
  | 'manuscriptId'
  | 'revisionDueDate'
  | 'revisionCompleted'
  | 'ended'
  | 'createdAt'
> & { stages: Pick<SubmissionStage, 'id' | 'name' | 'occurredOn'>[] }
export interface SyncPayloads {
  project: Project
  task: Task
  checkin: CheckinEntry
  absence: CheckinAbsenceEntry
  stipend: StipendEntry
  submission: SubmissionProgress
  english: EnglishProgress
  gpu: Pick<
    GpuMonitorSnapshot,
    'auth' | 'error' | 'updatedAt' | 'servers' | 'total' | 'idle' | 'busy' | 'unknown'
  >
  codex: CodexUsageSnapshot
}
export type SyncPayload = SyncPayloads[SyncKind]
export interface CloudRecord {
  kind: SyncKind
  record_id: string
  payload: SyncPayload | null
  revision: number
  updated_at: string
}
export interface SyncConflict {
  key: string
  kind: SyncKind
  id: string
  label: string
  local: SyncPayload | null
  remote: CloudRecord
  reason?: string
}
export interface SyncStatus {
  mobileChatEnabled?: boolean
  email: string | null
  userId: string | null
  enabled: boolean
  busy: boolean
  lastSyncedAt: string | null
  error: string | null
  pending: number
  research?: { stipends: number; submissions: number }
  conflicts: SyncConflict[]
}
export const emptySyncStatus: SyncStatus = {
  mobileChatEnabled: true,
  email: null,
  userId: null,
  enabled: true,
  busy: false,
  lastSyncedAt: null,
  error: null,
  pending: 0,
  conflicts: []
}
export interface CloudSyncApi {
  cloudSyncStatus(): Promise<Result<SyncStatus>>
  cloudSyncLogin(input: { email: string; password: string }): Promise<Result<SyncStatus>>
  cloudSyncLogout(): Promise<Result<SyncStatus>>
  cloudSyncNow(): Promise<Result<SyncStatus>>
  cloudSyncEnabled(enabled: boolean): Promise<Result<SyncStatus>>
  mobileChatEnabled(enabled: boolean): Promise<Result<SyncStatus>>
  cloudSyncResolve(key: string, choice: 'local' | 'remote'): Promise<Result<SyncStatus>>
  onCloudSyncChanged(handler: (status: SyncStatus) => void): () => void
}
export const recordKey = (kind: SyncKind, id: string) => `${kind}:${id}`
export const kindLabels: Record<SyncKind, string> = {
  project: '项目',
  task: '任务',
  checkin: '打卡',
  absence: '出差与请假',
  stipend: '科研津贴',
  submission: '论文投稿',
  english: '英语学习',
  gpu: 'GPU',
  codex: 'Codex 额度'
}
