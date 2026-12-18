import { useLayoutEffect, type RefObject } from 'react'
import { animate, useMotionValue } from 'motion/react'
import { motionPolicy } from '../lib/motion-preference'
import { useCardTrack } from './use-card-track'

export function usePublicationFan(count: number, initial: number, presented: RefObject<boolean>) {
  const spread = useMotionValue(motionPolicy.matches || presented.current || count === 1 ? 1 : 0)
  useLayoutEffect(() => {
    presented.current = true
    if (spread.get() >= 1) return
    const opening = animate(spread, [0, 0.045, 1], {
      times: [0, 0.15, 1],
      duration: 0.66,
      ease: ['easeOut', [0.2, 0.74, 0.25, 1]]
    })
    return () => opening.stop()
  }, [presented, spread])
  const track = useCardTrack(count, initial, spread)
  return { ...track, spread }
}

