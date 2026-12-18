import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { XiaoyanHost, type ReplyToPhone } from '../src/main/sync/xiaoyan-host'
import { askXiaoyan, recentHistory } from '../src/mobile/xiaoyan'
import { SupabaseRemote } from '../src/sync/client'
import { isJournalRow, journalRow } from '../src/sync/journal'
import {
  chatKeys,
  chatSlot,
  chatWaitMs,
  liveChat,
  type ChatChannel,
  type ChatPacket,
  type ChatRow
} from '../src/sync/xiaoyan'

class AccountSlot implements ChatChannel {
  current: ChatRow | null = null
  traffic: ChatPacket[] = []
  onHello?: (row: ChatRow) => void
  async read() {
    return this.current
  }
  async write(request: string, revision: number, packet: ChatPacket) {
    if ((this.current?.revision ?? 0) !== revision) return null
    this.traffic.push(packet)
    const next = { request, revision: revision + 1, at: Date.now(), packet }
    this.current = next
    if (packet.state === 'hello') this.onHello?.(next)
    return next
  }
}
const question = {
  text: '上一次我们讨论过什么？',
  history: [{ question: '介绍实验', answer: '整理试验数据' }]
}

describe('小研手机对话', () => {
  it('excludes this account slot from normal records and older journal lookups', async () => {
    const raw = {
      kind: 'checkin',
      record_id: chatSlot,
      revision: 12,
      updated_at: new Date().toISOString(),
      payload: {
        id: chatSlot,
        request: crypto.randomUUID(),
        packet: { state: 'hello', key: (await chatKeys()).publicKey }
      }
    }
    expect(isJournalRow(raw)).toBe(true)
    expect(journalRow(raw)).toBeNull()
    const query = { select: () => query, order: () => query, limit: async () => ({ data: [raw] }) }
    const remote = new SupabaseRemote({ from: () => query } as unknown as SupabaseClient)
    expect(await remote.list()).toEqual([])
    expect(remote.chatHello?.request).toBe(raw.payload.request)
    expect(remote.journalRequests).toEqual([])
    raw.updated_at = new Date(Date.now() - chatWaitMs - 1000).toISOString()
    expect(await remote.list()).toEqual([])
    expect(remote.chatHello).toBeNull()
  })

  it('allows only one computer to answer and leaves no question or answer in sync', async () => {
    const slot = new AccountSlot()
    const reply = vi.fn<ReplyToPhone>(async ({ text, history }) => {
      expect(text).toBe(question.text)
      expect(history).toEqual(question.history)
      return '试验做完了，等你整理。'
    })
    const computers = [1, 2].map(() => new XiaoyanHost(slot, () => true, reply))
    slot.onHello = (row) => {
      for (const host of computers) void host.accept(row)
    }
    try {
      const result = await askXiaoyan(slot, question, new AbortController().signal, () => {})
      expect(result).toBe('试验做完了，等你整理。')
      expect(reply).toHaveBeenCalledOnce()
      expect(slot.current?.packet).toEqual({ state: 'closed' })
      expect(JSON.stringify(slot.traffic)).not.toMatch(/试验|讨论|数据/)
    } finally {
      computers.forEach((host) => host.stop())
    }
  })

  it('collects partial text and interrupts the dedicated turn on stop', async () => {
    const slot = new AccountSlot()
    const controller = new AbortController()
    let stopped = false
    const host = new XiaoyanHost(
      slot,
      () => true,
      async (_input, signal, preview) => {
        preview('这是一段回复')
        return new Promise((resolve) =>
          signal.addEventListener('abort', () => {
            stopped = true
            resolve('已停止')
          })
        )
      }
    )
    let done: Promise<void> | undefined
    slot.onHello = (row) => {
      done = host.accept(row)
    }
    try {
      await expect(
        askXiaoyan(slot, question, controller.signal, (_, text) => {
          if (text === '这是一段回复') controller.abort()
        })
      ).rejects.toThrow('已停止')
      await done
      expect(stopped).toBe(true)
      expect(slot.current?.packet.state).toBe('closed')
      expect(slot.traffic.some((p) => p.state === 'answer')).toBe(false)
    } finally {
      host.stop()
    }
  }, 10_000)

  it('rejects concurrent requests and times out an offline computer without sending the prompt', async () => {
    const slot = new AccountSlot()
    const busy = await slot.write(crypto.randomUUID(), 0, { state: 'thinking' })
    expect(liveChat(busy!)).toBe(true)
    const send = () => askXiaoyan(slot, question, new AbortController().signal, () => {})
    await expect(send()).rejects.toThrow(/另一条手机消息/)
    await slot.write(busy!.request, busy!.revision, { state: 'closed' })
    const now = Date.now()
    const clock = vi.spyOn(Date, 'now')
    slot.onHello = () => {
      clock.mockReturnValue(now + chatWaitMs + 1000)
    }
    try {
      await expect(send()).rejects.toThrow(/未联系到电脑/)
    } finally {
      clock.mockRestore()
    }
    expect(slot.traffic.slice(-2).map((packet) => packet.state)).toEqual(['hello', 'closed'])
  })

  it('sends only recent, completed turns as context', () => {
    const turns = Array.from({ length: 10 }, (_, i) => ({
      question: String(i),
      answer: '好',
      state: 'complete' as const
    }))
    const recent = recentHistory([
      ...turns,
      { question: '中断', answer: '未完成', state: 'stopped' }
    ])
    expect(recent.map((t) => t.question)).toEqual(['2', '3', '4', '5', '6', '7', '8', '9'])
  })
})
