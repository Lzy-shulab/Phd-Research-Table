import { useId, type CSSProperties, type ReactNode } from 'react'
import { BookOpenText, CalendarClock, FlaskConical, Lightbulb, MessagesSquare } from 'lucide-react'
import './research-sky.css'

const ideas = [
  {
    icon: BookOpenText,
    label: '梳理文献',
    text: '帮我比较下面几篇论文的研究问题、方法、数据和局限。\n',
    plan: '阅读论文并整理笔记',
    x: 13,
    y: 50
  },
  {
    icon: Lightbulb,
    label: '推敲论点',
    text: '请找出这个论点中需要证据支持的假设，并给出一个可能的反例。\n',
    plan: '梳理论文的核心论点',
    x: 33,
    y: 19
  },
  {
    icon: FlaskConical,
    label: '设计实验',
    text: '请根据这个研究问题，帮我设计对照实验和评价指标。\n',
    plan: '安排一组对照实验',
    x: 71,
    y: 22
  },
  {
    icon: MessagesSquare,
    label: '准备组会',
    text: '帮我把下面的研究进展整理成五分钟组会发言提纲。\n',
    plan: '准备组会汇报材料',
    x: 86,
    y: 59
  },
  {
    icon: CalendarClock,
    label: '拆解任务',
    text: '请把下面的目标拆成可执行的小任务，标清先后顺序和预计用时。\n',
    plan: '制定本周研究计划',
    x: 39,
    y: 83
  }
]

const paths = [
  'M49 118a211 66 -8 1 0 422 -12a211 66 -8 1 0 -422 12',
  'M89 76a177 76 11 1 1 342 72a177 76 11 1 1 -342 -72',
  'M156 114a104 89 -30 1 1 208 -4a104 89 -30 1 1 -208 4'
]

// The moving points are decorative. Controls keep a fixed hit area even when
// their glass faces float, and the central companion owns its usual gestures.
export function ResearchSky({
  children,
  planning = false,
  onSeed
}: {
  children: ReactNode
  planning?: boolean
  onSeed?: (text: string) => void
}) {
  const id = useId()
  return (
    <div
      className="research-sky"
      data-planning={planning}
      role="group"
      aria-label={planning ? '计划灵感' : '研究灵感'}
    >
      <svg
        className="sky-paths"
        viewBox="0 0 520 224"
        fill="none"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <linearGradient id={id + 'ray'} x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="var(--orbit-a)" stopOpacity=".55" />
            <stop offset=".42" stopColor="var(--orbit-b)" stopOpacity=".94" />
            <stop offset=".75" stopColor="var(--orbit-c)" stopOpacity=".58" />
            <stop offset="1" stopColor="var(--orbit-a)" stopOpacity=".68" />
          </linearGradient>
        </defs>
        <g stroke={'url(#' + id + 'ray)'} strokeWidth=".82">
          {paths.map((path, index) => (
            <path key={path} d={path} pathLength="100" opacity={index === 2 ? 0.55 : 0.83} />
          ))}
          <circle cx="260" cy="112" r="69" strokeDasharray="1 4.5" opacity=".8" />
          <circle cx="260" cy="112" r="50" opacity=".68" />
        </g>
        {paths.map((path, i) => (
          <g key={path} className={'sky-dust orbit-dust-' + i} strokeLinecap="round">
            <path
              d={path}
              pathLength="100"
              strokeDasharray="0.08 99.92"
              strokeWidth="14"
              opacity=".17"
            />
            <path d={path} pathLength="100" strokeDasharray="0.08 99.92" strokeWidth="5.5" />
            <path
              d={path}
              pathLength="100"
              strokeDasharray="0.15 99.85"
              strokeWidth="2"
              stroke="#fff"
            />
          </g>
        ))}
        {[
          [94, 33],
          [159, 137],
          [423, 64],
          [480, 142],
          [289, 181],
          [380, 169],
          [284, 22],
          [52, 167]
        ].map(([x, y], i) => (
          <path
            key={i}
            fill={i % 2 ? 'var(--orbit-b)' : 'var(--orbit-a)'}
            opacity={0.58 + (i % 3) * 0.13}
            transform={'translate(' + x + ' ' + y + ') scale(' + ((i % 3) * 0.22 + 0.4) + ')'}
            d="M0 -6Q.8 -.7 6 0Q.75 .7 0 6Q-.7 .7 -6 0Q-.7 -.75 0 -6"
          />
        ))}
      </svg>
      <div className="sky-center">{children}</div>
      {ideas.map(({ icon: Icon, label, text, plan, x, y }, i) => (
        <button
          type="button"
          key={label}
          className="sky-point"
          disabled={!onSeed}
          style={
            {
              left: x + '%',
              top: y + '%',
              '--phase': -i * 1.8 + 's',
              '--period': 6 + i * 0.9 + 's'
            } as CSSProperties
          }
          aria-label={planning ? plan : label}
          onClick={() => onSeed?.(planning ? plan : text)}
        >
          <span className="sky-glass">
            <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
          </span>
          <span className="sky-label" aria-hidden="true">
            {planning ? plan : label}
          </span>
        </button>
      ))}
    </div>
  )
}
