import { useEffect, useLayoutEffect, type RefObject } from 'react'
import { ChevronLeft, ChevronRight, ArrowUpRight, FileText, GalleryVerticalEnd } from 'lucide-react'
import { motion, useTransform, type MotionValue } from 'motion/react'
import type { Paper } from '../../../shared/types'
import { cardPose, distanceToCard, fanRadius, nearbyCards } from '../../lib/publication-fan'
import { usePublicationFan } from '../../hooks/use-publication-fan'
import { publicationHonorDetails } from './publication-honors'
import { PdfCover } from '../literature/PdfCover'
import { PublicationPoster } from './PublicationPoster'

type OpenPublication = (paper: Paper, button: HTMLButtonElement) => void
type Props = {
  papers: Paper[]
  order: Map<string, number>
  selected: RefObject<string | null>
  presented: RefObject<boolean>
  showPages: boolean
  togglePages: () => void
  expanded?: string
  open: OpenPublication
}
function FanCard({
  paper,
  index,
  number,
  current,
  count,
  position,
  spread,
  showPages,
  select,
  expanded,
  open
}: {
  paper: Paper
  index: number
  number: number
  current: number
  count: number
  spread: MotionValue<number>
  showPages: boolean
  position: MotionValue<number>
  select: (index: number) => void
  expanded: boolean
  open: OpenPublication
}) {
  const pose = useTransform(() => cardPose(index, position.get(), count, spread.get()))
  const transform = useTransform(pose, (p) => p.transform)
  const opacity = useTransform(pose, (p) => p.opacity)
  const zIndex = useTransform(pose, (p) => p.z)
  const side = distanceToCard(index, current, count)
  const active = index === current
  const buffered = Math.abs(side) > 1
  return (
    <motion.div
      className="fan-slot"
      data-side={side === 0 ? 'front' : side > 0 ? 'right' : 'left'}
      style={{ transform, zIndex, opacity }}
      aria-hidden={buffered || undefined}
      inert={buffered}
    >
      <button
        type="button"
        className="fan-card"
        data-testid={active ? 'publication-book' : 'publication-picker'}
        aria-label={(active ? '查看成果 ' : '选中成果 ') + paper.title}
        aria-current={active || undefined}
        aria-haspopup={active ? 'dialog' : undefined}
        aria-expanded={active ? expanded : undefined}
        tabIndex={active ? 0 : -1}
        title={active ? undefined : paper.title}
        onClick={(event) => (active ? open(paper, event.currentTarget) : select(index))}
      >
        <PublicationPoster paper={paper} number={number} />
        {showPages && paper.sourcePath && !buffered && (
          <span className="fan-page" aria-hidden="true">
            <PdfCover paper={paper} />
          </span>
        )}
        <span className="fan-action" aria-hidden="true">
          查看详情
          <ArrowUpRight size={15} strokeWidth={2} />
        </span>
      </button>
    </motion.div>
  )
}

export function PublicationFan({
  papers,
  order,
  selected,
  presented,
  showPages,
  togglePages,
  expanded,
  open
}: Props) {
  const count = papers.length
  const initial = Math.max(
    0,
    papers.findIndex((paper) => paper.id === selected.current)
  )
  const { position, spread, current, stage, select, shift, scrub, navigate, handlers } =
    usePublicationFan(count, initial, presented)
  // An image warmed in memory is not necessarily painted by a new <img> yet,
  // particularly in a file-based build without the entrance animation.
  // Reveal the actual mounted faces as a single set, without a timing guess.
  useLayoutEffect(() => {
    const element = stage.current!
    const images = [...element.querySelectorAll<HTMLImageElement>('.edition-sheet img')]
      .filter(image => !image.complete || !image.naturalWidth)
    if (!images.length) return
    const deck = element.closest<HTMLElement>('.publication-fan')!
    deck.style.opacity = '0'
    let active = true
    void Promise.allSettled(images.map(image => image.decode())).then(() => {
      if (active) deck.style.opacity = ''
    })
    return () => { active = false; deck.style.opacity = '' }
  }, [stage])
  const active = papers[current]!
  const hasPages = papers.some((paper) => paper.sourcePath)
  useEffect(() => {
    selected.current = active.id
  }, [active.id, selected])
  const previous = count !== 2 || current > 0
  const next = count !== 2 || current === 0
  return (
    <section
      className="publication-fan"
      aria-label="扇形成果集"
      aria-roledescription="轮播"
      onKeyDown={navigate}
    >
      <div
        className="fan-frame"
        data-radius={fanRadius(count)}
        data-single={count === 1}
        data-pages={showPages}
        data-compact-controls={count > 1 && count <= 8}
      >
        <div className="fan-stage" ref={stage} {...handlers}>
          {nearbyCards(current, count).map((index) => {
            const item = papers[index]!
            return (
              <FanCard
                key={item.id}
                paper={item}
                index={index}
                number={order.get(item.id) ?? index}
                current={current}
                count={count}
                position={position}
                spread={spread}
                showPages={showPages}
                select={select}
                expanded={expanded === item.id}
                open={open}
              />
            )
          })}
        </div>
      </div>
      {(count > 1 || hasPages) && (
        <div className="fan-page-control" role="group" aria-label="选择成果">
          {count > 1 && (
            <>
              <button
                type="button"
                className="fan-nav previous"
                aria-label="上一篇成果"
                disabled={!previous}
                onClick={() => shift(-1)}
              >
                <ChevronLeft size={19} />
              </button>
              {count > 11 ? (
                <div className="fan-ruler">
                  <div className="fan-ticks" aria-hidden="true">
                    {Array.from({ length: Math.min(41, count) }, (_, i) => (
                      <i key={i} />
                    ))}
                  </div>
                  <input
                    type="range"
                    aria-label="按序号选择成果"
                    min={1}
                    max={count}
                    step={1}
                    value={current + 1}
                    aria-valuetext={`第 ${current + 1} 篇，共 ${count} 篇，${active.title}`}
                    onKeyDown={(event) => {
                      if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key))
                        event.stopPropagation()
                    }}
                    onChange={(event) => scrub(event.currentTarget.valueAsNumber - 1)}
                  />
                </div>
              ) : (
                papers.map((item, index) => (
                  <button
                    type="button"
                    key={item.id}
                    aria-label={`第 ${index + 1} 篇，${item.title}`}
                    title={item.title}
                    aria-pressed={current === index}
                    tabIndex={-1}
                    onClick={() => select(index)}
                  />
                ))
              )}
              <span className="fan-count" aria-hidden="true">
                {current + 1} / {count}
              </span>
              <button
                type="button"
                className="fan-nav next"
                aria-label="下一篇成果"
                disabled={!next}
                onClick={() => shift(1)}
              >
                <ChevronRight size={19} />
              </button>
            </>
          )}
          {hasPages && (
            <button
              type="button"
              className="fan-face-toggle"
              aria-label={showPages ? '显示成果海报' : '显示 PDF 首页'}
              onClick={togglePages}
              title={showPages ? '切换到成果海报' : '有 PDF 的成果显示论文首页'}
            >
              {showPages ? (
                <>
                  <GalleryVerticalEnd size={15} />
                  海报
                </>
              ) : (
                <>
                  <FileText size={15} />
                  PDF 首页
                </>
              )}
            </button>
          )}
        </div>
      )}
      <div className="fan-caption" aria-live="polite" aria-atomic="true">
        <div className="fan-description">
          <h2>
            <button
              type="button"
              aria-haspopup="dialog"
              onClick={(event) => open(active, event.currentTarget)}
            >
              <span key={active.id}>{active.title}</span>
            </button>
          </h2>
          <p className="fan-authors">{active.authors || '作者待补充'}</p>
          <div className="fan-citation">
            <span className="fan-journal">{active.journal || '期刊 / 会议待补充'}</span>
            <time dateTime={active.publishedDate || active.year}>
              {active.publishedDate || active.year || '时间待补充'}
            </time>
            {active.casPartition && (
              <span className="publication-card-grade">{active.casPartition}</span>
            )}
            {active.jcrQuartile && (
              <span className="publication-card-grade">{active.jcrQuartile}</span>
            )}
            {active.honors.map((honor) => {
              const detail = publicationHonorDetails.find((d) => d.id === honor)
              if (!detail) return null
              const Icon = detail.icon
              return (
                <span className="publication-card-honor" title={detail.label} key={honor}>
                  <Icon size={14} />
                  {detail.shortLabel}
                </span>
              )
            })}
          </div>
        </div>
      </div>
    </section>
  )
}
