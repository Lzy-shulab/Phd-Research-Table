import { useEffect, useState } from 'react'
import { SpeakerHigh } from '@phosphor-icons/react'
import { Capacitor, registerPlugin } from '@capacitor/core'
const speaker = registerPlugin<{
  speak(options: { text: string }): Promise<void>
  stop(): Promise<void>
}>('WordVoice')
let nativeActive = false
let context: AudioContext | undefined
let active: AudioBufferSourceNode | undefined
let pending = 0
export function stopReading() {
  pending++
  active?.stop()
  active = undefined
  if (nativeActive) {
    nativeActive = false
    void speaker.stop().catch(() => {})
  }
  if ('speechSynthesis' in window) window.speechSynthesis.cancel()
}
async function desktopVoice(text: string) {
  stopReading()
  const turn = pending
  const audio = (context ??= new AudioContext())
  if (audio.state === 'suspended') await audio.resume()
  const result = await window.workbench.englishAudio(text)
  if (!result.ok) throw new Error(result.error.message)
  if (turn !== pending) return
  const bytes = Uint8Array.from(atob(result.data), (character) => character.charCodeAt(0))
  const samples = new Int16Array(bytes.buffer)
  const buffer = audio.createBuffer(1, samples.length, 22050)
  const channel = buffer.getChannelData(0)
  for (let i = 0; i < samples.length; i++) channel[i] = samples[i]! / 32768
  const source = audio.createBufferSource()
  active = source
  source.buffer = buffer
  source.connect(audio.destination)
  await new Promise<void>((resolve) => {
    source.onended = () => {
      if (active === source) active = undefined
      source.disconnect()
      resolve()
    }
    source.start()
  })
}
async function say(text: string) {
  if (Capacitor.isNativePlatform()) {
    nativeActive = true
    await speaker.speak({ text })
    return
  }
  if (typeof window.workbench?.englishAudio === 'function') return desktopVoice(text)
  if (!('speechSynthesis' in window)) throw new Error('缺少英语语音。')
  const voice = new SpeechSynthesisUtterance(text)
  voice.lang = 'en-US'
  voice.rate = 0.88
  const choices = window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.startsWith('en') && v.localService)
  const english = choices.find((v) => v.lang === 'en-GB') ?? choices[0]
  if (!english && window.speechSynthesis.getVoices().length) throw new Error('缺少英语语音。')
  if (english) {
    voice.voice = english
    voice.lang = english.lang
  }
  window.speechSynthesis.cancel()
  await new Promise<void>((resolve, reject) => {
    voice.onend = () => resolve()
    voice.onerror = (e) =>
      e.error === 'interrupted' || e.error === 'canceled' ? resolve() : reject(new Error(e.error))
    window.speechSynthesis.speak(voice)
  })
}
export function Voice({ text }: { text: string }) {
  const [state, setState] = useState<'idle' | 'talk' | 'fail'>('idle')
  useEffect(() => () => stopReading(), [text])
  useEffect(() => {
    if (state !== 'fail') return
    const timer = window.setTimeout(() => setState('idle'), 3200)
    return () => window.clearTimeout(timer)
  }, [state])
  return (
    <span className="en-voice" data-speech={state}>
      <button
        type="button"
        aria-label={'朗读 ' + text}
        title="英语发音"
        onClick={() => {
          setState('talk')
          void say(text).then(
            () => setState('idle'),
            () => setState('fail')
          )
        }}
      >
        <SpeakerHigh size={21} weight={state === 'talk' ? 'fill' : 'regular'} />
      </button>
      {state === 'fail' && <small role="status">请在系统中安装英语语音包</small>}
    </span>
  )
}
