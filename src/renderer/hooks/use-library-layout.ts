import { useLayoutEffect, useRef } from 'react'
import { motionPolicy } from '../lib/motion-preference'
import { useInterface } from '../stores/interface'

// Keep the first visible paper in view when the same shelf changes density.
// Hit-test one column instead of measuring every off-screen PDF card.
export function useLibraryLayout() {
  const display = useInterface((state) => state.preferences.literatureDisplay)
  const viewport = useRef<HTMLDivElement>(null)
  const anchor = useRef<string | undefined>(undefined)
  const focused = useRef<string | undefined>(undefined)

  function changeLayout(next: typeof display) {
    if (next === display) return
    const scroller = viewport.current
    if (display === 'cards') anchor.current = focused.current
    else if (scroller) {
      const rect = scroller.getBoundingClientRect()
      const heading = scroller.querySelector('.paper-compact-heading')
      const start = rect.top + (heading?.clientHeight ?? 0) + 18
      const current =
        focused.current &&
        scroller.querySelector<HTMLElement>(`[data-paper-id="${CSS.escape(focused.current)}"]`)
      const box = current ? current.getBoundingClientRect() : undefined
      if (box && box.top >= start - 18 && box.bottom <= rect.bottom)
        anchor.current = focused.current
      for (let y = start; !anchor.current && y < rect.bottom; y += 28) {
        const item = document
          .elementFromPoint(rect.left + 72, y)
          ?.closest<HTMLElement>('[data-paper-id]')
        if (item && scroller.contains(item)) {
          anchor.current = item.dataset.paperId
          break
        }
      }
    }
    if (anchor.current) focused.current = anchor.current
    void useInterface.getState().update({ literatureDisplay: next })
  }

  useLayoutEffect(() => {
    const scroller = viewport.current
    const id = anchor.current
    anchor.current = undefined
    if (!scroller) return
    if (display === 'cards') {
      scroller.scrollTop = 0
      return
    }
    if (!id) return
    const paper = scroller.querySelector<HTMLElement>(`[data-paper-id="${CSS.escape(id)}"]`)
    if (!paper) return
    const heading = scroller.querySelector('.paper-compact-heading')
    const offset = paper.getBoundingClientRect().top - scroller.getBoundingClientRect().top
    const top = heading?.clientHeight ?? 0
    if (offset < top || offset + paper.offsetHeight > scroller.clientHeight) {
      scroller.scrollTop += offset - top - 8
    }
    if (motionPolicy.matches) return
    const mark = paper.animate(
      [
        { backgroundColor: 'var(--selection)' },
        { backgroundColor: 'var(--accent-soft)', offset: 0.4 },
        { backgroundColor: getComputedStyle(paper).backgroundColor }
      ],
      { duration: 700, easing: 'ease-out' }
    )
    return () => mark.cancel()
  }, [display])
  return { display, changeLayout, viewport, focused }
}
