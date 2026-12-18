import {
  chatKeys,
  chatPause,
  chatTurnMs,
  liveChat,
  questionSchema,
  type ChatChannel,
  type ChatFailure,
  type ChatQuestion,
  type ChatRow
} from '../../sync/xiaoyan'

export type ReplyToPhone = (
  question: ChatQuestion,
  signal: AbortSignal,
  preview: (text: string) => void
) => Promise<string>

function failure(error: unknown): ChatFailure {
  const message = error instanceof Error ? error.message : ''
  if (/未找到本地 Codex|ENOENT/i.test(message)) return 'install'
  if (/401|unauthorized|login|log in|sign in|authenticat|登录/i.test(message)) return 'login'
  if (/超时|timeout|timed out/i.test(message)) return 'timeout'
  return 'failed'
}

// Only an explicitly initiated, fresh phone handshake can launch a turn.
// All writes compare the current revision, including incremental replies.
export class XiaoyanHost {
  private active?: AbortController
  private warmTimer?: ReturnType<typeof setTimeout>
  private warmUntil = 0
  constructor(
    private channel: ChatChannel,
    private enabled: () => boolean,
    private reply: ReplyToPhone
  ) {}

  stop() {
    this.warmUntil = 0
    clearTimeout(this.warmTimer)
    this.active?.abort()
  }

  async accept(hello: ChatRow) {
    if (this.active || !this.enabled() || hello.packet.state !== 'hello' || !liveChat(hello)) return
    clearTimeout(this.warmTimer)
    const controller = new AbortController()
    this.active = controller
    try {
      await this.serve(hello, hello.packet.key, controller.signal)
      if (!controller.signal.aborted) this.warmUntil = Date.now() + 45_000
    } finally {
      controller.abort()
      if (this.active === controller) this.active = undefined
      this.standby()
    }
  }

  // A short period of targeted reads keeps follow-ups responsive. Idle
  // installations only see the slot as part of their usual 15 s sync.
  private standby() {
    if (this.active || !this.enabled() || Date.now() >= this.warmUntil) return
    this.warmTimer = setTimeout(async () => {
      const row = await this.channel.read().catch(() => null)
      if (Date.now() >= this.warmUntil) return
      if (row?.packet.state === 'hello' && liveChat(row)) {
        await this.accept(row).catch(() => {})
      } else this.standby()
    }, 1800)
    this.warmTimer.unref()
  }

  private async serve(hello: ChatRow, phoneKey: string, signal: AbortSignal) {
    const active = () => !signal.aborted && this.enabled()
    const { request } = hello
    const keys = await chatKeys()
    const link = await keys.connect(phoneKey, request)
    if (!active()) return
    let row = await this.channel.write(
      request,
      hello.revision,
      { state: 'ready', key: keys.publicKey },
      signal
    )
    if (!row) return
    const deadline = Date.now() + 25_000
    while (active() && Date.now() < deadline && row.packet.state === 'ready') {
      await chatPause(600, signal)
      if (!active()) return
      row = await this.channel.read(signal)
      if (row?.request !== request) return
    }
    if (!active() || row.packet.state !== 'question' || !liveChat(row)) return
    try {
      const question = questionSchema.parse(
        JSON.parse(await link.open('question', row.packet.body))
      )
      if (!active()) return
      row = await this.channel.write(request, row.revision, { state: 'thinking' }, signal)
      if (!row || !active()) return
      let preview = '',
        sent = ''
      const end = Date.now() + chatTurnMs
      let lastUpdate = Date.now()
      const task = this.reply(question, signal, (text) => {
        preview = text.slice(0, 100_000)
      }).then(
        (text) => ({ text }),
        (error) => ({ error })
      )
      while (active()) {
        const result = await Promise.race([task, chatPause(1300, signal)])
        if (!active()) return
        if (result) {
          if ('error' in result) throw result.error
          if (!result.text.trim()) throw new Error('未收到内容。')
          const body = await link.seal('answer', result.text.slice(0, 100_000))
          if (active())
            await this.channel.write(request, row.revision, { state: 'answer', body }, signal)
          return
        }
        if (Date.now() > end) throw new Error('Codex 回复超时。')
        // Refresh the lease during long reasoning pauses. A computer going
        // offline must not leave the phone blocked for the entire turn limit.
        if (sent !== preview || Date.now() - lastUpdate > 12_000) {
          sent = preview
          const packet = sent
            ? { state: 'partial' as const, body: await link.seal('partial', sent) }
            : { state: 'thinking' as const }
          row = await this.channel.write(request, row.revision, packet, signal)
          if (!row) return
          lastUpdate = Date.now()
        } else {
          const current = await this.channel.read(signal)
          if (current?.request !== request || current.revision !== row.revision) return
        }
      }
    } catch (error) {
      if (row && active())
        await this.channel.write(
          request,
          row.revision,
          { state: 'error', reason: failure(error) },
          signal
        )
    }
  }
}
