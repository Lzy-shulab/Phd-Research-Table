import {
  chatHistoryLimit,
  chatKeys,
  chatPause,
  chatTurnMs,
  chatWaitMs,
  liveChat,
  type ChatChannel,
  type ChatFailure,
  type ChatQuestion,
  type ChatRow
} from '../sync/xiaoyan'
import { withConnectionDeadline } from '../sync/request'

export interface ChatTurn {
  question: string
  answer: string
  state: 'connecting' | 'thinking' | 'complete' | 'failed' | 'stopped'
  error?: string
}
export type ChatProgress = (state: 'connecting' | 'thinking', text?: string) => void
export function recentHistory(turns: ChatTurn[]) {
  const history: ChatQuestion['history'] = []
  let remaining = chatHistoryLimit
  for (let i = turns.length - 1; i >= 0 && remaining > 0 && history.length < 8; i--) {
    const turn = turns[i]!
    if (turn.state !== 'complete') continue
    const question = turn.question.slice(0, remaining)
    const answer = turn.answer.slice(0, remaining - question.length)
    if (!answer) break
    history.unshift({ question, answer })
    remaining -= question.length + answer.length
  }
  return history
}

const failures: Record<ChatFailure, string> = {
  login: '请先在电脑上登录 Codex，再重试。',
  install: '电脑未找到 Codex CLI，请在工作台的「设置 → 小研 AI」中安装。',
  timeout: '电脑上的 Codex 回复超时，请重试。',
  failed: '电脑上的 Codex 未能回复，请在电脑上检查登录和网络后重试。',
  disabled: '电脑已关闭手机对话，请在「设置 → 手机同步」中开启。'
}
const offline = '未联系到电脑。请打开电脑工作台，确认两端账号相同并开启电脑自动同步。'
const ended = '这次对话的连接已结束，请重试。'

export async function askXiaoyan(
  channel: ChatChannel,
  question: ChatQuestion,
  signal: AbortSignal,
  progress: ChatProgress
) {
  const request = crypto.randomUUID()
  const check = () => {
    if (signal.aborted) throw new Error('已停止回复。')
  }
  const keys = await chatKeys()
  const existing = await channel.read(signal)
  check()
  if (existing && liveChat(existing)) throw new Error('电脑正在处理另一条手机消息，请稍后重试。')
  const start = Date.now()
  let lastUpdate = start
  let row: ChatRow | null = null
  let link: Awaited<ReturnType<typeof keys.connect>> | undefined
  let accepted = false
  const release = async (cleanup: AbortSignal) => {
    // Stop can race with a preview. Only close the current request.
    let current = row
    for (let attempt = 0; attempt < 3; attempt++) {
      current ??= await channel.read(cleanup)
      if (!current || current.request !== request || current.packet.state === 'closed') return
      if (await channel.write(request, current.revision, { state: 'closed' }, cleanup)) return
      current = null
    }
  }
  try {
    progress('connecting')
    row = await channel.write(
      request,
      existing?.revision ?? 0,
      { state: 'hello', key: keys.publicKey },
      signal
    )
    if (!row) throw new Error('电脑正在连接另一条手机消息，请稍后重试。')
    for (;;) {
      check()
      if (Date.now() - start > chatWaitMs + chatTurnMs) throw new Error(failures.timeout)
      await chatPause(accepted ? 900 : 700, signal)
      check()
      const next = await channel.read(signal)
      check()
      if (!next || next.request !== request || next.packet.state === 'closed')
        throw new Error(ended)
      if (row?.revision === next.revision) {
        if (Date.now() - lastUpdate > chatWaitMs)
          throw new Error(accepted ? '和电脑断开了连接，请确认工作台在线后重试。' : offline)
        continue
      }
      lastUpdate = Date.now()
      row = next
      const packet = row.packet
      if (packet.state === 'error') throw new Error(failures[packet.reason])
      if (packet.state === 'ready' && !link) {
        link = await keys.connect(packet.key, request)
        const body = await link.seal('question', JSON.stringify(question))
        check()
        row = await channel.write(request, row.revision, { state: 'question', body }, signal)
        if (!row) throw new Error(ended)
        progress('thinking')
      } else if (link && packet.state === 'thinking') {
        accepted = true
      } else if (link && (packet.state === 'answer' || packet.state === 'partial')) {
        accepted = true
        const text = await link.open(packet.state, packet.body)
        check()
        if (packet.state === 'answer') return text
        progress('thinking', text)
      }
    }
  } finally {
    // The only account record left after collection is a receipt without text.
    await withConnectionDeadline(release, undefined, 2500).catch(() => {})
  }
}
