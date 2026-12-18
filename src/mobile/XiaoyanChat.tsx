import { lazy, Suspense, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarDots,
  CaretRight,
  ChatCircleDots,
  Check,
  Copy,
  NotePencil,
  PencilLine,
  Square
} from '@phosphor-icons/react'
import { CompactCompanion } from '../interface/CompactCompanion'
import { CompanionChat } from '../interface/use-companion-chat'
import { ResearchSky } from '../interface/ResearchSky'
import { localDay } from '../shared/arxiv'
import type { Task } from '../shared/types'
import { todayPlan } from '../domain/planner'
import { chatTextLimit } from '../sync/xiaoyan'
import { mobile } from './controller'
import { recentHistory, type ChatTurn } from './xiaoyan'
import './xiaoyan.css'

const Message = lazy(() => import('../renderer/components/codex/CodexMarkdown'))

function agenda(tasks: Task[]) {
  const today = localDay()
  const { scheduled, dueOnly } = todayPlan(tasks, today)
  const items = [
    ...scheduled.map((t) => [t.startTime, t.endTime].filter(Boolean).join('–') + ' ' + t.title),
    ...dueOnly.map((t) => '今天截止 ' + t.title)
  ].map((line) => line.trim())
  return items.length
    ? '请按轻重缓急帮我安排今天（' +
        today +
        '）余下的时间。手机上还没完成的事项有\n' +
        items.join('\n')
    : '我想把今天的研究时间安排得更合理。今天最重要的事是'
}

function CopyAnswer({ text }: { text: string }) {
  const [label, setLabel] = useState('复制回复')
  useEffect(() => {
    if (label === '复制回复') return
    const timer = window.setTimeout(() => setLabel('复制回复'), 1800)
    return () => window.clearTimeout(timer)
  }, [label])
  return (
    <button
      className="chat-copy"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text)
          setLabel('已复制')
        } catch {
          setLabel('请长按文字复制')
        }
      }}
    >
      {label === '已复制' ? <Check size={17} /> : <Copy size={17} />} {label}
    </button>
  )
}

export function XiaoyanChat({
  open,
  close,
  tasks,
  onBusy
}: {
  open: boolean
  close: () => void
  tasks: Task[]
  onBusy: (busy: boolean) => void
}) {
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [draft, setDraft] = useState('')
  const [detached, setDetached] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const dialog = useRef<HTMLDialogElement>(null)
  const composer = useRef<HTMLTextAreaElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const request = useRef<AbortController | null>(null)
  const follow = useRef(true)
  const last = turns.at(-1)
  const busy = last?.state === 'connecting' || last?.state === 'thinking'
  const empty = !turns.length

  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => {
    onBusy(busy)
    return () => onBusy(false)
  }, [busy, onBusy])
  useEffect(() => {
    if (last?.state !== 'connecting') return
    const timer = window.setTimeout(() => setWaiting(true), 4500)
    return () => window.clearTimeout(timer)
  }, [last?.state])
  useLayoutEffect(() => {
    if (!open) return
    const el = dialog.current!
    el.showModal()
    el.focus({ preventScroll: true })
    return () => el.close()
  }, [open])
  useEffect(() => {
    if (!open) return
    const back = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.isComposing) return
      event.preventDefault()
      event.stopImmediatePropagation()
      close()
    }
    window.addEventListener('keydown', back, true)
    return () => window.removeEventListener('keydown', back, true)
  }, [open, close])
  useLayoutEffect(() => {
    const input = composer.current
    if (!input) return
    input.style.height = 'auto'
    input.style.height = Math.min(input.scrollHeight, 130) + 'px'
  }, [draft, open])
  useLayoutEffect(() => {
    const element = log.current
    if (!element || !list.current || empty) return
    follow.current = true
    const adjust = () => {
      if (follow.current) element.scrollTop = element.scrollHeight
    }
    const resize = new ResizeObserver(adjust)
    resize.observe(list.current)
    resize.observe(element)
    adjust()
    return () => resize.disconnect()
  }, [open, empty])

  const fill = (text: string) => {
    setDraft(text.slice(0, chatTextLimit))
    composer.current?.focus()
    requestAnimationFrame(() => composer.current?.setSelectionRange(text.length, text.length))
  }
  const send = async () => {
    const text = draft.trim()
    if (!text || request.current) return
    const controller = new AbortController()
    request.current = controller
    follow.current = true
    setDetached(false)
    setWaiting(false)
    setDraft('')
    const update = (patch: Partial<ChatTurn>) =>
      setTurns((current) => {
        const turn = current.at(-1)!
        return [...current.slice(0, -1), { ...turn, ...patch }]
      })
    setTurns([...turns, { question: text, answer: '', state: 'connecting' }])
    try {
      const answer = await mobile.ask(
        { text, history: recentHistory(turns) },
        controller,
        (state, value) => update({ state, answer: value ?? '' })
      )
      update({ state: 'complete', answer })
    } catch (error) {
      if (controller.signal.aborted) update({ state: 'stopped' })
      else
        update({
          state: 'failed',
          error: error instanceof Error ? error.message : '连接失败，请重试。'
        })
    } finally {
      request.current = null
    }
  }
  if (!open) return null
  return createPortal(
    <CompanionChat.Provider value={() => composer.current?.focus()}>
      <dialog
        ref={dialog}
        className="xiaoyan-chat"
        data-empty={empty}
        role="dialog"
        aria-modal="true"
        aria-label="小研 AI"
        onCancel={(event) => {
          event.preventDefault()
          close()
        }}
      >
        <header className="xiaoyan-bar">
          <button className="icon-button" aria-label="返回" onClick={close}>
            <ArrowLeft size={23} />
          </button>
          <h1>小研 AI</h1>
          <button
            className="icon-button"
            aria-label="新对话"
            title="新对话"
            disabled={busy || (empty && !draft)}
            onClick={() => {
              setTurns([])
              setDraft('')
              setDetached(false)
              composer.current?.focus()
            }}
          >
            <NotePencil size={23} />
          </button>
        </header>
        <div className="xiaoyan-main">
          <div
            className="xiaoyan-scroll"
            ref={log}
            onScroll={(event) => {
              const el = event.currentTarget
              follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 56
              setDetached(!follow.current)
            }}
          >
            {empty ? (
              <section className="xiaoyan-welcome">
                <div className="xiaoyan-orbit">
                  <ResearchSky onSeed={draft ? undefined : fill}>
                    <CompactCompanion mood="smile" />
                  </ResearchSky>
                </div>
                <h2>今天想聊点什么？</h2>
                <p>
                  由电脑上的 Codex 回复
                  <br />
                  请保持工作台在线并开启自动同步
                </p>
                <div className="xiaoyan-suggestions">
                  <button disabled={!!draft} onClick={() => fill(agenda(tasks))}>
                    <CalendarDots size={21} />
                    带入今日日程
                    <CaretRight size={16} />
                  </button>
                  <button
                    disabled={!!draft}
                    onClick={() => fill('请帮我理清这个研究问题，给出下一步可以验证的思路。\n')}
                  >
                    <ChatCircleDots size={21} />
                    梳理研究思路
                    <CaretRight size={16} />
                  </button>
                  <button
                    disabled={!!draft}
                    onClick={() => fill('请帮我润色下面这段文字，保留原意和学术术语。\n')}
                  >
                    <PencilLine size={21} />
                    润色一段文字
                    <CaretRight size={16} />
                  </button>
                </div>
              </section>
            ) : (
              <div className="xiaoyan-turns" ref={list} aria-label="对话记录">
                {turns.map((turn, index) => (
                  <article key={index}>
                    <p className="phone-question">{turn.question}</p>
                    <div className="phone-speaker">
                      <CompactCompanion
                        mood={
                          turn.state === 'thinking'
                            ? 'stars'
                            : turn.state === 'complete'
                              ? 'smile'
                              : 'curious'
                        }
                      />
                      <strong>小研</strong>
                      <span role="status">
                        {turn.state === 'connecting'
                          ? waiting
                            ? '等待电脑响应，首次连接约需 15 秒'
                            : '正在联系电脑…'
                          : turn.state === 'thinking'
                            ? turn.answer
                              ? '正在回复…'
                              : '正在思考…'
                            : turn.state === 'stopped'
                              ? '已停止回复'
                              : ''}
                      </span>
                    </div>
                    {turn.answer && (
                      <div className="phone-answer">
                        {turn.state === 'complete' ? (
                          <Suspense fallback={<p className="chat-plain">{turn.answer}</p>}>
                            <Message text={turn.answer} />
                          </Suspense>
                        ) : (
                          <p className="chat-plain">{turn.answer}</p>
                        )}
                      </div>
                    )}
                    {turn.state === 'complete' && <CopyAnswer text={turn.answer} />}
                    {turn.state === 'failed' && (
                      <p className="chat-failure" role="alert">
                        {turn.error}
                      </p>
                    )}
                    {(turn.state === 'failed' || turn.state === 'stopped') && (
                      <button
                        className="chat-restore"
                        disabled={!!draft || busy}
                        onClick={() => fill(turn.question)}
                      >
                        放回输入框
                      </button>
                    )}
                  </article>
                ))}
              </div>
            )}
          </div>
          {!empty && detached && (
            <button
              className="chat-jump icon-button"
              aria-label="跳到最新回复"
              onClick={() => {
                if (log.current) log.current.scrollTop = log.current.scrollHeight
              }}
            >
              <ArrowDown size={19} />
            </button>
          )}
        </div>
        <form
          className="xiaoyan-compose"
          data-replying={busy}
          onSubmit={(e) => {
            e.preventDefault()
            void send()
          }}
        >
          <textarea
            ref={composer}
            aria-label="发给小研的消息"
            rows={1}
            placeholder="和小研说点什么…"
            value={draft}
            maxLength={chatTextLimit}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !e.nativeEvent.isComposing) {
                e.preventDefault()
                void send()
              }
            }}
          />
          {busy ? (
            <button
              key="stop"
              className="chat-send"
              type="button"
              aria-label="停止回复"
              onClick={() => request.current?.abort()}
            >
              <Square size={16} weight="fill" />
            </button>
          ) : (
            <button
              key="send"
              className="chat-send"
              type="submit"
              aria-label="发送给小研"
              disabled={!draft.trim()}
            >
              <ArrowUp size={22} weight="bold" />
            </button>
          )}
        </form>
      </dialog>
    </CompanionChat.Provider>,
    document.body
  )
}
