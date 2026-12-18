import { useEffect, useState } from 'react'
import { useReducedMotion } from '../renderer/hooks/use-reduced-motion'
import { LightOrb, type OrbMood } from './LightOrb'
import { chatHint, useCompanionChat } from './use-companion-chat'

const moods: OrbMood[] = ['smile', 'wink', 'love', 'stars']

export function CompactCompanion({ mood = 'curious' }: { mood?: OrbMood }) {
  const reduced = useReducedMotion()
  const chat = useCompanionChat()
  const [pulse, setPulse] = useState(0)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    if (!pulse) return
    const timer = window.setTimeout(() => setPlaying(false), 1200)
    return () => window.clearTimeout(timer)
  }, [pulse])
  return (
    <button
      type="button"
      className="compact-companion"
      aria-label="和小研玩一下"
      aria-description={chat.enabled ? chatHint : undefined}
      title={chat.enabled ? chatHint : undefined}
      onPointerCancel={chat.cancel}
      onBlur={chat.cancel}
      onKeyDown={(event) => {
        if (event.repeat && event.key === 'Enter') event.preventDefault()
      }}
      onClick={() => {
        if (chat.tap()) {
          setPlaying(false)
          return
        }
        setPlaying(true)
        setPulse((n) => n + 1)
      }}
    >
      <LightOrb
        mood={playing ? moods[(pulse - 1) % moods.length]! : mood}
        pulse={playing ? pulse : 0}
        reduced={reduced}
      />
    </button>
  )
}
