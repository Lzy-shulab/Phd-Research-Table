import { memo, useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react'
import { animate, motion, useMotionValue, useTransform } from 'motion/react'
import type { Section } from '../../../shared/types'
import { useReducedMotion } from '../../hooks/use-reduced-motion'
import { CompanionArt } from './CompanionArt'
import { LightOrb, type OrbMood } from '../../../interface/LightOrb'
import { chatHint, useCompanionChat } from '../../../interface/use-companion-chat'
import { showXiaoyan, useWorkbenchCodex } from '../../stores/workbench-codex'
import { useAssistant } from '../../stores/assistant'

const tricks: Record<Section, string> = {
  planner: '点亮一圈星光',
  literature: '翻书',
  outputs: '展开海报',
  submissions: '放飞纸飞机',
  reports: '让柱状图跳舞',
  settings: '转齿轮',
  codex: '点亮星星'
}
// A remark only follows a deliberate poke. Completing real work stays quiet.
const replies: Record<Section, string[]> = {
  planner: ['我看见你啦', '这次是我先眨眼', '今天也并肩作战', '又找到一颗小行星'],
  literature: ['这段我也读了两遍', '脚注里藏了什么？', '想住进这本书里', '翻到一片星空'],
  outputs: ['海报也要透透气', '这张我投一票', '掌声送给你', '给你一颗小金星'],
  submissions: ['试飞成功！', '飞一圈，没催审', '捎上一点好运', '愿你收到好消息'],
  reports: ['柱状图也有节奏', '再来一小节？', '这是给你的独奏', '这段值得单曲循环'],
  settings: ['齿轮也要热身', '转一圈，设置没变', '手感还不错吧？', '差点把我转晕了'],
  codex: ['抓住一颗小火花', '我眨眼，你许愿', '给灵感充个电', '今天的宇宙很亮']
}
const expressions: OrbMood[] = ['smile', 'wink', 'love', 'stars']
interface Drag {
  id: number
  start: number
  range: number
  offset: number
  moved: boolean
}
interface Props {
  section: Section
  done?: number
  total?: number
}

// Travel and the filled part of the track share a single interruptible value.
// Only the saved task counts drive this star, never the companion's gestures.
function DayTrack({ fraction, reduced }: { fraction: number; reduced: boolean }) {
  const progress = useMotionValue(fraction)
  const x = useTransform(progress, (p) => 8 + 168 * p)
  const length = useTransform(progress, (p) => 168 * p)
  useLayoutEffect(() => {
    if (reduced || progress.get() === fraction) {
      progress.jump(fraction)
      return
    }
    const trip = animate(progress, fraction, { duration: 0.46, ease: [0.21, 0.68, 0.26, 1] })
    return () => trip.stop()
  }, [progress, fraction, reduced])
  return (
    <svg className="pal-progress" viewBox="0 0 184 16" aria-hidden="true" focusable="false">
      <path
        d="M8 8H176"
        stroke="currentColor"
        strokeWidth="2"
        strokeDasharray="1 5"
        strokeLinecap="round"
        opacity=".35"
      />
      <motion.rect
        x="8"
        y="6.8"
        height="2.4"
        rx="1.2"
        width={length}
        fill="currentColor"
        opacity=".73"
      />
      <motion.g className="pal-progress-star" style={{ x }}>
        <path
          d="M0 0Q1.8 6.5 8 8Q1.8 9.5 0 16Q-1.8 9.5-8 8Q-1.8 6.5 0 0Z"
          fill="currentColor"
          stroke="var(--surface-solid)"
          strokeWidth=".9"
        />
      </motion.g>
    </svg>
  )
}

export const DeskCompanion = memo(function DeskCompanion({ section, done = 0, total = 0 }: Props) {
  const reduced = useReducedMotion()
  const chat = useCompanionChat(showXiaoyan)
  const chatting = useWorkbenchCodex((state) => !!state.running)
  const planning = useAssistant((state) => state.busy)
  const thinking = chatting || planning
  const slot = useRef<HTMLSpanElement>(null)
  const drag = useRef<Drag | null>(null)
  const skipClick = useRef(false)
  const serial = useRef(0)
  const pokes = useRef(0)
  const lastDone = useRef(done)
  const [tugging, setTugging] = useState(false)
  const [reaction, setReaction] = useState<{ id: number; mood: OrbMood; line?: string } | null>(
    null
  )
  const x = useMotionValue(0)
  const lean = useTransform(x, [-80, 0, 80], [-22, 0, 22])

  function play(mood: OrbMood, line?: string) {
    setReaction({ id: ++serial.current, mood, line })
  }

  useEffect(() => {
    if (done > lastDone.current && total) play(done === total ? 'stars' : 'smile')
    lastDone.current = done
  }, [done, total])
  useEffect(() => {
    if (!reaction) return
    const clear = window.setTimeout(() => setReaction(null), reaction.line ? 2100 : 1100)
    return () => window.clearTimeout(clear)
  }, [reaction])
  useLayoutEffect(() => {
    if (reduced) {
      drag.current = null
      setTugging(false)
      x.jump(0)
    }
    return () => x.stop()
  }, [reduced, x])

  function move(event: PointerEvent<HTMLSpanElement>) {
    const gesture = drag.current
    if (!gesture || gesture.id !== event.pointerId) return
    const delta = event.clientX - gesture.start
    if (!gesture.moved && Math.abs(delta) < 5) return
    if (!gesture.moved) {
      chat.cancel()
      skipClick.current = true
      setTugging(true)
      gesture.moved = true
    }
    x.set(gesture.range * Math.tanh((gesture.offset + delta) / gesture.range))
  }
  function start(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0) return
    skipClick.current = false
    if (reduced || !slot.current) return
    const room = (slot.current.clientWidth - event.currentTarget.offsetWidth) / 2
    if (room < 12) return
    event.currentTarget.setPointerCapture(event.pointerId)
    x.stop()
    drag.current = {
      id: event.pointerId,
      start: event.clientX,
      range: Math.min(84, room),
      offset: x.get(),
      moved: false
    }
  }
  function finish(event: PointerEvent<HTMLButtonElement>, cancelled = false) {
    if (cancelled && event.type === 'pointercancel') chat.cancel()
    const gesture = drag.current
    if (!gesture || gesture.id !== event.pointerId) return
    drag.current = null
    if (gesture.moved) {
      setTugging(false)
      if (!cancelled) play('wink', x.get() < 0 ? '刚刚好像失重了' : '弹性实验成功！')
    }
    if (!x.get()) return
    animate(x, 0, {
      type: 'spring',
      mass: 0.72,
      stiffness: 330,
      damping: 19,
      velocity: 0,
      restDelta: 0.05
    })
  }
  const hint =
    (reduced ? '点一下，换个表情' : `点一下看小研${tricks[section]}，也可以左右拖动`) +
    (chat.enabled ? '。' + chatHint : '')
  return (
    <span
      className="companion-slot"
      ref={slot}
      data-desk={section}
      data-progress={total > 0}
      onPointerMove={move}
    >
      <button
        type="button"
        className="pal-button"
        title={reaction || tugging ? undefined : hint}
        data-playing={!!reaction}
        data-tugging={tugging}
        aria-label="和小研玩一下"
        aria-description={hint}
        onPointerDown={start}
        onBlur={chat.cancel}
        onPointerUp={(event) => finish(event)}
        onLostPointerCapture={(event) => finish(event, true)}
        onPointerCancel={(event) => finish(event, true)}
        onKeyDown={(event) => {
          if (event.repeat && event.key === 'Enter') event.preventDefault()
        }}
        onClick={(event) => {
          if (event.detail && skipClick.current) {
            skipClick.current = false
            return
          }
          if (chat.tap()) {
            setReaction(null)
            return
          }
          const turn = pokes.current++ % expressions.length
          play(expressions[turn]!, replies[section][turn])
        }}
      >
        <motion.span className="pal-carriage" style={{ x }}>
          <motion.span className="pal-body" style={{ rotate: lean }}>
            <LightOrb
              mood={tugging ? 'squint' : (reaction?.mood ?? (thinking ? 'stars' : 'curious'))}
              pulse={reaction?.id ?? 0}
              reduced={reduced}
            />
            {section !== 'planner' && <CompanionArt section={section} play={reaction?.id ?? 0} />}
          </motion.span>
        </motion.span>
      </button>
      <span className="pal-voice" role="status" aria-atomic="true">
        {reaction?.line && !tugging && (
          <span key={reaction.id} className="pal-reply">
            {reaction.line}
          </span>
        )}
      </span>
      {total > 0 && <DayTrack fraction={done / total} reduced={reduced} />}
    </span>
  )
})
