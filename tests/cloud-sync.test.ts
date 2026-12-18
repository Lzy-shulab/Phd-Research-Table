import { afterEach, describe, expect, it, vi } from 'vitest'
import { createCipheriv, randomBytes } from 'node:crypto'
import { resolve } from 'node:path'
import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { openDatabase, type DatabaseConnection } from '../src/main/database/db'
import { ProjectRepository } from '../src/main/database/repositories/projects'
import { TaskRepository } from '../src/main/database/repositories/tasks'
import { ReportsRepository } from '../src/main/database/repositories/reports'
import { SubmissionRepository } from '../src/main/database/repositories/submissions'
import { backfillResearch, researchCounts } from '../src/sync/research'
import { asCloudRecord } from '../src/sync/client'
import type { SubmissionProgress } from '../src/shared/cloud-sync'
import { MobileStore } from '../src/mobile/store'
import { DesktopSyncStore } from '../src/main/sync/store'
import { SyncEngine, type SyncRemote } from '../src/sync/engine'
import {
  recordKey,
  type CloudRecord,
  type SyncKind,
  type SyncPayload
} from '../src/shared/cloud-sync'

const storage = vi.hoisted(() => new Map<string, string>())
vi.mock('@capacitor/preferences', () => ({
  Preferences: {
    get: async ({ key }: { key: string }) => ({ value: storage.get(key) ?? null }),
    set: async ({ key, value }: { key: string; value: string }) => {
      storage.set(key, value)
    }
  }
}))

const account = '10000000-0000-4000-8000-000000000001'
const connections: DatabaseConnection[] = []
afterEach(() => {
  storage.clear()
  for (const db of connections.splice(0)) db.close()
})
class Remote implements SyncRemote {
  rows: Record<string, CloudRecord> = {}
  beforeWrite?: () => Promise<void>
  async list() {
    return structuredClone(Object.values(this.rows))
  }
  async write(kind: SyncKind, id: string, revision: number, payload: SyncPayload | null) {
    const hook = this.beforeWrite
    this.beforeWrite = undefined
    if (hook) await hook()
    const key = recordKey(kind, id),
      previous = this.rows[key]
    if ((previous?.revision ?? 0) !== revision) return { applied: false, record: previous ?? null }
    const record = {
      kind,
      record_id: id,
      revision: revision + 1,
      payload: structuredClone(payload),
      updated_at: new Date().toISOString()
    }
    this.rows[key] = record
    return { applied: true, record }
  }
}
function device(remote: Remote) {
  const db = openDatabase(':memory:', resolve('src/main/database/migrations'))
  connections.push(db)
  const store = new DesktopSyncStore(db, account, () => ({}))
  return {
    db,
    store,
    engine: new SyncEngine(store, remote),
    tasks: new TaskRepository(db.db),
    submissions: new SubmissionRepository(db.db),
    projects: new ProjectRepository(db.db),
    reports: new ReportsRepository(db.db)
  }
}
async function paired() {
  const remote = new Remote(),
    computer = device(remote),
    phone = device(remote)
  const project = computer.projects.create({ name: '研究计划', description: '', colorKey: 'sage' })
  const task = computer.tasks.create({
    title: '原始任务',
    projectId: project.id,
    scheduledDate: '2026-11-19'
  })
  await computer.engine.run()
  await phone.engine.run()
  return { remote, computer, phone, project, task }
}
describe('two-device cloud synchronization', () => {
  it('imports a private transfer once for the matching user and does not revive tombstones or replace phone edits', async () => {
    const remote = new Remote(),
      pc = device(remote)
    const grants = Array.from({ length: 4 }, (_, i) =>
      pc.reports.saveStipend({
        receivedOn: '2026-11-0' + (i + 1),
        amountCents: 110000 + i,
        source: '助教',
        notes: ''
      })
    )
    const doc = pc.submissions.create(input)
    const item = pc.store.researchRecords()['submission:' + doc.id] as SubmissionProgress
    const iv = randomBytes(12)
    const cipher = createCipheriv(
      'aes-128-gcm',
      Buffer.from(account.replaceAll('-', ''), 'hex'),
      iv
    )
    const data = JSON.stringify({ stipends: grants, submissions: [item] })
    const bundle = Buffer.concat([
      iv,
      cipher.update(data),
      cipher.final(),
      cipher.getAuthTag()
    ]).toString('base64')
    const other = new MobileStore(crypto.randomUUID(), () => {})
    expect(await other.importMissingResearch([], bundle)).toBe(0)
    const phone = new MobileStore(account, () => {})
    const updated = { ...grants[0]!, amountCents: 115678 }
    const pending = { ...grants[2]!, amountCents: 200000 }
    await remote.write('stipend', updated.id, 0, updated)
    await remote.write('stipend', grants[1]!.id, 0, null)
    await phone.edit('stipend', pending.id, pending)
    expect(await phone.importMissingResearch(await remote.list(), bundle)).toBe(2)
    const engine = new SyncEngine(phone, remote)
    expect(await engine.run()).toEqual([])
    expect(phone.records()['stipend:' + updated.id]).toEqual(updated)
    expect(phone.records()['stipend:' + grants[1]!.id]).toBeUndefined()
    expect(phone.records()['stipend:' + pending.id]).toEqual(pending)
    expect(phone.records()['submission:' + doc.id]).toEqual(item)
    await phone.edit('stipend', grants[3]!.id, null)
    const reopened = new MobileStore(account, () => {})
    await reopened.load()
    expect(await reopened.importMissingResearch([], bundle)).toBe(0)
    expect(reopened.records()['stipend:' + grants[3]!.id]).toBeUndefined()
  })
  const input = {
    title: 'Weakly supervised retrieval',
    journal: 'Pattern Recognition',
    manuscriptId: 'PR-2026-0203',
    stages: [
      { name: 'Submitted', occurredOn: '2026-08-12' },
      { name: 'Technical check', occurredOn: '2026-08-12' }
    ],
    reminderEnabled: false,
    reminderDays: 7,
    notes: '仅在电脑保留的备注',
    revisionDueDate: null,
    reviewItems: [
      {
        id: crypto.randomUUID(),
        reviewer: '审稿人',
        content: '本地返修记录',
        completed: false,
        materialLink: 'local-only',
        taskId: null
      }
    ]
  }
  it('backfills existing stipends and submission progress once, skipping other records and existing remote changes', async () => {
    const remote = new Remote(),
      computer = device(remote)
    const project = computer.projects.create({
      name: '本机项目',
      colorKey: 'blue',
      description: ''
    })
    computer.tasks.create({ title: '未同步的任务', projectId: project.id })
    const { id } = computer.submissions.create(input)
    const grants = Array.from({ length: 9 }, (_, i) =>
      computer.reports.saveStipend({
        source: '助研',
        amountCents: 152088,
        receivedOn: '2026-11-0' + (i + 1),
        notes: ''
      })
    )
    const first = await backfillResearch(computer.store, remote)
    expect(first).toEqual({ stipends: 9, submissions: 1, stages: 2, inserted: 10, skipped: 0 })
    expect(researchCounts(computer.store)).toEqual({ stipends: 9, submissions: 1 })
    expect(Object.keys(remote.rows)).toHaveLength(10)
    expect(remote.rows['submission:' + id]!.payload).not.toHaveProperty('notes')
    expect(remote.rows['submission:' + id]!.payload).not.toHaveProperty('reviewItems')
    expect((await backfillResearch(computer.store, remote)).inserted).toBe(0)
    const changed = { ...grants[0]!, amountCents: 2000 }
    await remote.write('stipend', changed.id, 1, changed)
    await remote.write('stipend', grants[1]!.id, 1, null)
    expect(await backfillResearch(computer.store, remote)).toMatchObject({
      stipends: 7,
      skipped: 2,
      inserted: 0
    })
    expect(remote.rows['stipend:' + changed.id]!.payload).toEqual(changed)
    expect(remote.rows['stipend:' + grants[1]!.id]!.payload).toBeNull()
    const raw = remote.rows['submission:' + id]!
    const key = 'submission.' + id
    expect(
      asCloudRecord({
        ...raw,
        kind: 'checkin',
        record_id: key,
        payload: { ...raw.payload, id: key }
      })
    ).toEqual(raw)
    expect(asCloudRecord({ ...raw, kind: 'checkin', record_id: key, payload: null })).toEqual({
      ...raw,
      payload: null
    })
  })
  it('preserves linked reviews and stage IDs, merges independent website progress and resolves an overlapping edit', async () => {
    const remote = new Remote(),
      pc = device(remote)
    const saved = pc.submissions.create(input)
    await pc.engine.run()
    const store = new MobileStore(account, () => {})
    const mobile = new SyncEngine(store, remote)
    await mobile.run()
    const record = () => store.records()['submission:' + saved.id] as SubmissionProgress
    const original = record()
    const review = { id: crypto.randomUUID(), name: 'Peer review', occurredOn: '2026-08-25' }
    await store.edit(
      'submission',
      saved.id,
      { ...original, revisionDueDate: '2026-10-15', stages: [...original.stages, review] },
      original
    )
    pc.submissions.appendWebsiteStage(saved.id, { name: 'With editor', occurredOn: '2026-08-15' })
    await pc.engine.run()
    expect(await mobile.run()).toEqual([])
    expect(await pc.engine.run()).toEqual([])
    const changed = pc.submissions.get(saved.id)
    expect(changed.stages.map((s) => s.name)).toEqual([
      'Submitted',
      'Technical check',
      'With editor',
      'Peer review'
    ])
    expect(changed.stages.at(-1)).toMatchObject(review)
    expect(changed).toMatchObject({
      revisionDueDate: '2026-10-15',
      reviewItems: input.reviewItems,
      notes: input.notes,
      reminderEnabled: false,
      reminderDays: 7
    })
    expect(pc.engine.pending()).toBe(0)
    const curr = record()
    const corrected = (name: string) =>
      curr.stages.map((s) => (s.id === review.id ? { ...s, name } : s))
    pc.submissions.updateProgress(saved.id, { stages: corrected('In review') })
    await store.edit('submission', saved.id, { ...curr, stages: corrected('Under review') }, curr)
    await pc.engine.run()
    const conflicts = await mobile.run()
    expect(conflicts).toHaveLength(1)
    expect(conflicts[0]?.kind).toBe('submission')
    await mobile.resolve(conflicts[0]!, 'remote')
    expect(record().stages.at(-1)?.name).toBe('In review')
    pc.submissions.delete(saved.id)
    await pc.engine.run()
    await mobile.run()
    expect(record()).toBeUndefined()
  })
  it('imports journal history on a phone before desktop sign-in and retains later corrections', async () => {
    const remote = new Remote(), pc = device(remote)
    const saved = pc.submissions.create({
      ...input,
      stages: [{ name: 'With Journal Administrator', occurredOn: '2026-12-13' }]
    })
    const key = 'submission:' + saved.id
    const paper = pc.store.researchRecords()[key] as SubmissionProgress
    const store = new MobileStore(account, () => {})
    await store.edit('submission', saved.id, paper, null)
    const events = [
      { name: 'Manuscript Submitted', occurredOn: '2026-12-13' },
      ...paper.stages.map(({ name, occurredOn }) => ({ name, occurredOn })),
      { name: 'Under Review', occurredOn: '2026-12-14' }
    ]
    expect(await store.appendJournal(paper, events)).toBe(2)
    const mobile = new SyncEngine(store, remote)
    expect(await mobile.run()).toEqual([])
    expect(await pc.engine.run()).toEqual([])
    const updated = pc.submissions.get(saved.id)
    expect(updated.stages.map((stage) => stage.name)).toEqual(events.map((event) => event.name))
    expect(updated.stages[1]!.id).toEqual(saved.stages[0]!.id)
    expect(updated.notes).toEqual(input.notes)
    expect(remote.rows[key]!.payload).not.toHaveProperty('journalLinks')
    const restored = new MobileStore(account, () => {})
    await restored.load()
    const current = restored.records()[key] as SubmissionProgress
    const corrected = current.stages.map((event, i) => i === 2 ? { ...event, name: '外审中' } : event)
    await restored.edit('submission', paper.id, { ...current, stages: corrected })
    expect(await restored.appendJournal(paper, events)).toBe(0)
    expect((restored.records()[key] as SubmissionProgress).stages).toEqual(corrected)
    await expect(restored.appendJournal({ ...paper, manuscriptId: 'different' }, events)).rejects.toThrow(/变化/)
  })
  it('keeps a mobile-created paper stable over repeated desktop syncs', async () => {
    const remote = new Remote(),
      pc = device(remote),
      store = new MobileStore(account, () => {})
    const engine = new SyncEngine(store, remote)
    const item: SubmissionProgress = {
      id: crypto.randomUUID(),
      title: '一篇新稿件',
      journal: '建模研究',
      manuscriptId: 'M-812',
      stages: [{ id: crypto.randomUUID(), name: 'Sent', occurredOn: '2026-11-28' }],
      ended: false,
      revisionDueDate: null,
      revisionCompleted: false,
      createdAt: new Date().toISOString()
    }
    await store.edit('submission', item.id, item, null)
    await engine.run()
    await pc.engine.run()
    await pc.engine.run()
    expect(pc.submissions.list()).toHaveLength(1)
    expect(pc.submissions.get(item.id)).toMatchObject({ ...item, notes: '', reminderDays: 3 })
    expect(pc.engine.pending()).toBe(0)
  })
  it('round trips a scheduled item and an older checkin between SQLite and the phone store', async () => {
    const { computer, remote, task } = await paired()
    const checkin = computer.reports.saveCheckin({
      date: '2025-12-31',
      startTime: '22:00',
      endTime: '23:00',
      endsNextDay: false,
      notes: '阅读'
    })
    computer.tasks.update(task.id, { startTime: '09:00', endTime: '11:00', reminderMinutes: 15 })
    await computer.engine.run()
    const phone = new MobileStore(account, () => {})
    const mobile = new SyncEngine(phone, remote)
    await mobile.run()
    expect(phone.records()['task:' + task.id]).toMatchObject({
      startTime: '09:00',
      reminderMinutes: 15
    })
    await phone.edit('task', task.id, {
      ...computer.tasks.get(task.id),
      scheduledDate: '2027-01-01',
      startTime: '13:00',
      endTime: '14:30'
    })
    await phone.edit('checkin', checkin.id, {
      ...checkin,
      endTime: '00:30',
      endsNextDay: true,
      durationMinutes: 150
    })
    const reopened = new MobileStore(account, () => {})
    await reopened.load()
    const connected = new SyncEngine(reopened, remote)
    expect(connected.pending()).toBe(2)
    expect(await connected.run()).toEqual([])
    expect(await computer.engine.run()).toEqual([])
    expect(computer.tasks.get(task.id)).toMatchObject({
      scheduledDate: '2027-01-01',
      startTime: '13:00',
      endTime: '14:30',
      reminderMinutes: 15
    })
    expect(computer.reports.snapshot().checkins).toMatchObject([
      { id: checkin.id, endsNextDay: true, durationMinutes: 150 }
    ])
    const unchanged = vi.spyOn(reopened, 'remember')
    await connected.run()
    expect(unchanged).not.toHaveBeenCalled()
    const original = computer.tasks.get(task.id)
    computer.tasks.update(task.id, { title: '电脑改名' })
    await computer.engine.run()
    await connected.run()
    await reopened.edit('task', task.id, { ...original, startTime: '13:15' }, original)
    expect(reopened.records()['task:' + task.id]).toMatchObject({
      startTime: '13:15',
      title: '电脑改名'
    })
    await expect(
      reopened.edit('task', task.id, { ...original, title: '手机改名' }, original)
    ).rejects.toThrow('刚刚修改')
  })
  it('stops a conflicting clock range before publishing a combined invalid schedule', async () => {
    const { computer, phone, remote, task } = await paired()
    computer.tasks.update(task.id, { startTime: '09:00', endTime: '15:00' })
    await computer.engine.run()
    await phone.engine.run()
    computer.tasks.update(task.id, { endTime: '10:00' })
    phone.tasks.update(task.id, { startTime: '13:00' })
    await computer.engine.run()
    const conflicts = await phone.engine.run()
    expect(conflicts[0]?.reason).toContain('合并')
    expect(remote.rows['task:' + task.id]?.payload).toMatchObject({
      startTime: '09:00',
      endTime: '10:00'
    })
  })
  it('sends trips and leave both ways, checks overlap and restores the month after deletion', async () => {
    const { computer, remote } = await paired()
    const store = new MobileStore(account, () => {})
    const engine = new SyncEngine(store, remote)
    const trip = computer.reports.saveCheckinAbsence({
      kind: 'trip',
      startDate: '2026-10-31',
      endDate: '2026-11-02',
      notes: '参会'
    })
    const grant = computer.reports.saveStipend({
      receivedOn: '2026-10-20',
      amountCents: 120075,
      source: '科研津贴',
      notes: '课题'
    })
    await computer.engine.run()
    const saved = vi.spyOn(storage, 'set')
    await store.update(() => engine.run())
    expect(saved).toHaveBeenCalledTimes(1)
    saved.mockRestore()
    expect(store.records()['stipend:' + grant.id]).toEqual(grant)
    const leave = {
      ...trip,
      kind: 'leave' as const,
      id: crypto.randomUUID(),
      startDate: '2026-11-02',
      endDate: '2026-11-03'
    }
    await expect(store.edit('absence', leave.id, leave)).rejects.toThrow('已有出差')
    await store.edit('absence', trip.id, { ...trip, kind: 'leave' }, trip)
    await store.edit('stipend', grant.id, { ...grant, amountCents: 145075 }, grant)
    expect(engine.pending()).toBe(2)
    await engine.run()
    await computer.engine.run()
    expect(computer.reports.snapshot().absences).toMatchObject([{ kind: 'leave', id: trip.id }])
    expect(computer.reports.snapshot().stipends).toMatchObject([
      { amountCents: 145075, id: grant.id }
    ])
    await store.edit('absence', trip.id, null)
    computer.reports.deleteStipend(grant.id)
    await computer.engine.run()
    await engine.run()
    await computer.engine.run()
    expect(computer.reports.snapshot().absences).toEqual([])
    expect(store.records()['stipend:' + grant.id]).toBeUndefined()
  })
  it('imports projects before tasks and sends completion back to the computer', async () => {
    const { computer, phone, task } = await paired()
    expect(phone.tasks.get(task.id).title).toBe('原始任务')
    phone.tasks.complete(task.id, true)
    await phone.engine.run()
    await computer.engine.run()
    expect(computer.tasks.get(task.id).status).toBe('completed')
    expect(computer.engine.pending()).toBe(0)
  })
  it('merges independent offline fields and retains simultaneous same-field edits as conflicts', async () => {
    const { computer, phone, task } = await paired()
    computer.tasks.update(task.id, { title: '电脑标题' })
    phone.tasks.update(task.id, { description: '手机备注' })
    await computer.engine.run()
    expect(await phone.engine.run()).toHaveLength(0)
    await computer.engine.run()
    expect(computer.tasks.get(task.id)).toMatchObject({
      title: '电脑标题',
      description: '手机备注'
    })
    computer.tasks.update(task.id, { title: '电脑改名' })
    phone.tasks.update(task.id, { title: '手机改名' })
    await computer.engine.run()
    const conflicts = await phone.engine.run()
    expect(conflicts).toHaveLength(1)
    expect(phone.tasks.get(task.id).title).toBe('手机改名')
    await phone.engine.resolve(conflicts[0]!, 'local')
    await computer.engine.run()
    expect(computer.tasks.get(task.id).title).toBe('手机改名')
  })
  it('propagates deletions without resurrecting them after an offline edit', async () => {
    const { computer, phone, task } = await paired()
    phone.tasks.update(task.id, { title: '离线编辑' })
    computer.tasks.delete(task.id)
    await computer.engine.run()
    const conflicts = await phone.engine.run()
    expect(conflicts).toHaveLength(1)
    await phone.engine.resolve(conflicts[0]!, 'remote')
    await phone.engine.run()
    expect(phone.tasks.list()).toHaveLength(0)
    expect(phone.engine.pending()).toBe(0)
  })
  it('keeps an edit made during an upload, including a concurrent merged cloud field', async () => {
    const { computer, phone, remote, task } = await paired()
    computer.tasks.update(task.id, { title: '云端新标题' })
    await computer.engine.run()
    phone.tasks.update(task.id, { description: '第一次备注' })
    remote.beforeWrite = async () => {
      phone.tasks.update(task.id, { description: '上传期间的新备注' })
    }
    await phone.engine.run()
    expect(phone.tasks.get(task.id)).toMatchObject({
      title: '云端新标题',
      description: '上传期间的新备注'
    })
    expect(phone.engine.pending()).toBe(1)
    await phone.engine.run()
    await computer.engine.run()
    expect(computer.tasks.get(task.id).description).toBe('上传期间的新备注')
  })
  it('syncs checkins, keeps unrelated settings and reports overlapping records', async () => {
    const { computer, phone } = await paired()
    computer.db.sqlite
      .prepare('INSERT INTO app_settings(key,value) VALUES(?,?)')
      .run('local-only-setting', '"keep"')
    const one = computer.reports.saveCheckin({
      date: '2026-11-18',
      startTime: '09:00',
      endTime: '10:00',
      endsNextDay: false,
      notes: '电脑'
    })
    phone.reports.saveCheckin({
      date: '2026-11-18',
      startTime: '09:30',
      endTime: '11:00',
      endsNextDay: false,
      notes: '手机'
    })
    await computer.engine.run()
    const conflicts = await phone.engine.run()
    expect(conflicts.some((item) => item.id === one.id && item.reason?.includes('重叠'))).toBe(true)
    expect(
      computer.db.sqlite
        .prepare('SELECT value FROM app_settings WHERE key=?')
        .get('local-only-setting')
    ).toEqual({ value: '"keep"' })
  })
})

describe('Supabase initialization SQL', () => {
  it('runs repeatedly, isolates accounts and rejects stale writes while retaining deletion records', async () => {
    const sql = await PGlite.create()
    try {
      await sql.exec(`create schema auth; create role anon; create role authenticated; create table auth.users(id uuid primary key);
        create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
        grant usage on schema public,auth to authenticated;
        insert into auth.users values ('${account}'),('10000000-0000-4000-8000-000000000002');`)
      const init = readFileSync(resolve('supabase/init.sql'), 'utf8')
      await sql.exec(init)
      await sql.exec(init)
      await sql.exec(`set role authenticated; set request.jwt.claim.sub='${account}';`)
      const call = async (revision: number, payload: unknown) =>
        (
          await sql.query<{ result: { applied: boolean; record: CloudRecord } }>(
            'select public.research_sync_write($1,$2,$3,$4::jsonb) as result',
            ['task', 'example', revision, payload === null ? null : JSON.stringify(payload)]
          )
        ).rows[0]!.result
      const created = await call(0, { id: 'example', title: '记录' })
      expect(created.applied).toBe(true)
      expect((await call(0, { id: 'example', title: '旧版本' })).applied).toBe(false)
      expect((await call(1, null)).record.payload).toBe(null)
      await expect(
        sql.exec('update public.research_sync_records set revision=999')
      ).rejects.toThrow(/permission denied/)
      await sql.exec("set request.jwt.claim.sub='10000000-0000-4000-8000-000000000002'")
      expect((await sql.query('select * from public.research_sync_records')).rows).toHaveLength(0)
    } finally {
      await sql.close()
    }
  }, 30000)
})
