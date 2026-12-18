import { motionPolicy } from '../lib/motion-preference'
import { gsap } from 'gsap'
import { desktopPanelTitles, desktopRailTabWidth, type DesktopShortcut } from '../../shared/widget'
import { DialWheel, nearestSlot } from './dial-input'

type Shortcuts = Record<DesktopShortcut, HTMLButtonElement>
const fullRadius = 348
const compactRadius = 300
const step = 18
const radians = Math.PI / 180
const wrap = (value: number, count: number) => ((value % count) + count) % count
const svgNS = 'http://www.w3.org/2000/svg'

// The spindle stays fixed to the right edge while both sets of marks turn as
// a single layer. Three paths avoid a separate DOM node for every division.
function graduations() {
  const svg = document.createElementNS(svgNS, 'svg')
  svg.setAttribute('viewBox', '0 0 696 696')
  svg.setAttribute('aria-hidden', 'true')
  svg.classList.add('dial-ticks')
  const marks = ['', '', '']
  for (let n = 0; n < 200; n++) {
    const a = n * step / 10 * radians
    const type = n % 10 === 0 ? 2 : n % 5 === 0 ? 1 : 0
    const point = (r: number) => (fullRadius - r * Math.cos(a)).toFixed(1) + ' ' + (fullRadius + r * Math.sin(a)).toFixed(1)
    marks[type] += 'M' + point(336) + 'L' + point([331, 327, 322][type]!)
  }
  marks.forEach((d, i) => {
    const group = document.createElementNS(svgNS, 'path')
    group.setAttribute('d', d)
    group.setAttribute('stroke-width', String([1.25, 1.65, 2.5][i]))
    group.setAttribute('opacity', String([.36, .60, .92][i]))
    svg.append(group)
  })
  return svg
}

export function mountRailDial(buttons: Shortcuts, refreshHitTarget: () => void) {
  const root = document.documentElement
  const reduced = motionPolicy
  const nav = document.querySelector('nav')!
  const launcher = document.getElementById('workbench')!
  const shortcuts = document.getElementById('rail-shortcuts')!
  const dial = document.createElement('section')
  dial.className = 'rail-dial'
  dial.id = 'shortcut-dial'
  dial.setAttribute('aria-label', '便签转盘')
  dial.setAttribute('aria-roledescription', '旋转选择器')
  dial.setAttribute('aria-description', '滚动、拖动或方向键选择，回车打开，Esc 收起')
  dial.setAttribute('role','group')
  dial.tabIndex = -1
  const ticks = graduations()
  const counter = document.createElement('span')
  counter.className = 'dial-counter'
  counter.setAttribute('aria-hidden','true')
  const number = document.createElement('strong')
  const total = document.createElement('span')
  counter.append(number, total)
  const clock = document.createElement('time')
  clock.className = 'dial-time'
  clock.setAttribute('aria-hidden','true')
  const horizon = document.getElementById('dial-horizon')!
  horizon.removeAttribute('hidden')
  const glass = document.createElement('div')
  glass.className = 'dial-glass'
  const lens = document.createElement('button')
  lens.type = 'button'
  lens.tabIndex = -1
  lens.className = 'dial-lens'
  lens.append(counter)
  glass.append(ticks, horizon, clock, lens, shortcuts)
  dial.append(glass)
  dial.inert = true
  dial.setAttribute('aria-hidden', 'true')
  nav.prepend(dial)
  const folded = document.createElement('span')
  folded.className = 'dial-engraving'
  folded.setAttribute('aria-hidden', 'true')
  const marks = new Map<DesktopShortcut, HTMLElement>()
  for (const id of Object.keys(buttons) as DesktopShortcut[]) {
    buttons[id].classList.add('dial-option')
    buttons[id].dataset.shortcut = id
    buttons[id].id = 'shortcut-' + id
    const mark = document.createElement('i')
    mark.dataset.shortcut = id
    marks.set(id, mark)
    folded.append(mark)
  }
  nav.append(folded)
  launcher.setAttribute('aria-controls', dial.id)
  launcher.setAttribute('aria-expanded', 'false')
  const timeFormat = new Intl.DateTimeFormat('zh-CN', {hour:'2-digit', minute:'2-digit', hourCycle:'h23'})
  const dateFormat = new Intl.DateTimeFormat('zh-CN', {month:'long', day:'numeric'})
  const weekdayFormat = new Intl.DateTimeFormat('zh-CN', {weekday:'short'})
  let clockTimer: number | undefined
  const updateTime = () => {
    const now = new Date()
    const hour = now.getHours()
    horizon.dataset.phase = hour < 6 || hour >= 18 ? 'night' : hour < 9 || hour >= 16 ? 'twilight' : 'day'
    clock.textContent = timeFormat.format(now)
    clock.dataset.date = dateFormat.format(now) + '\u2002' + weekdayFormat.format(now)
    if (opened) clockTimer = window.setTimeout(updateTime, 60000 - Date.now() % 60000 + 30)
  }
  let radius = fullRadius
  let iconRadius = 282
  const fit = () => {
    const scale = Math.min(1, (innerHeight - 36) / (radius * 2))
    root.style.setProperty('--dial-radius', radius + 'px')
    root.style.setProperty('--dial-station', iconRadius + 'px')
    root.style.setProperty('--dial-scale', String(scale))
    root.style.setProperty('--dial-rest', String(desktopRailTabWidth / radius))
  }
  fit()
  window.addEventListener('resize', fit)
  let visible: DesktopShortcut[] = []
  let current = 0
  let target = 0
  const turn = { position: 0 }
  let rotation: gsap.core.Tween | undefined
  let numberMotion: Animation | undefined
  let opened = false
  let prepared = false
  // Cold rasterization on Windows can consume most of the first opening.
  // Paint the face once during idle without moving the real handle.
  function prepareFace() {
    if (prepared || reduced.matches || !visible.length) return
    prepared = true
    requestIdleCallback(() => {
      if (opened || reduced.matches || showing !== undefined) return
      updateTime()
      dial.dataset.preparing = ''
      window.setTimeout(() => { delete dial.dataset.preparing }, 260)
    }, { timeout: 900 })
  }
  // Release the temporary compositor layers as the moving face settles.
  dial.addEventListener('transitionend', event => {
    if (event.target === dial && event.propertyName === 'transform') delete dial.dataset.opening
  })
  let showing: number | undefined
  let hiding: number | undefined
  let skipClick = false
  const wheel = new DialWheel()
  let drag: {
    pointer: number; x: number; y: number; scale: number
    downX: number; downY: number; start: number; origin: number
    at: number; last: number; speed: number; moved: boolean
  } | undefined

  function indicate(index: number) {
    const next = wrap(index,visible.length)
    if (current !== next && opened && !reduced.matches && !drag) {
      const forward = next === (current + 1) % visible.length && (visible.length > 2 || next > current)
      numberMotion?.cancel()
      numberMotion = number.animate([
        { opacity: .42, transform: `translateY(${forward ? 5 : -5}px)` },
        { opacity: 1, transform: 'none' }
      ], { duration: 155, easing: 'cubic-bezier(.18,.88,.28,1)' })
    }
    current = next
    const id = visible[current]!
    dial.dataset.current = id
    number.textContent = String(current + 1)
    lens.dataset.shortcut = id
    lens.setAttribute('aria-label','打开所选便签，' + desktopPanelTitles[id])
    lens.title = '打开' + desktopPanelTitles[id]
    dial.setAttribute('aria-activedescendant', buttons[id].id)
    for (const entry of visible) {
      marks.get(entry)!.toggleAttribute('data-pointed', entry === id)
      buttons[entry].toggleAttribute('data-pointed', entry === id)
      if (entry === id) buttons[entry].setAttribute('aria-current', 'true')
      else buttons[entry].removeAttribute('aria-current')
    }
  }

  function paint() {
    const position = turn.position
    const count = visible.length
    if (!count) return
    const rounded = wrap(Math.round(position),count)
    if (current !== rounded) indicate(rounded)
    ticks.style.transform = 'rotate(' + position * step + 'deg)'
    // The icon centres follow the scale. Labels never rotate or shrink, and
    // settle on whole logical pixels so small percentages stay sharp.
    const upper = Math.floor((count - 1) / 2)
    const settled = Number.isInteger(position)
    for (let i = 0; i < count; i++) {
      const node = buttons[visible[i]!]
      const d = count === 2 ? i - position : wrap(i - position + upper + .5, count) - upper - .5
      const angle = d * step * radians
      const x = -Math.max(160, iconRadius * Math.cos(angle))
      const y = iconRadius * Math.sin(angle)
      const edge = Math.min(count - upper - .5 - d, d + upper + .5)
      const fade = count < 3 ? 1 : Math.max(0, Math.min(1, edge * 2))
      node.style.transform = `translate3d(${settled ? Math.round(x) : x}px,${settled ? Math.round(y) : y}px,0)`
      node.style.opacity = String(fade)
      node.style.pointerEvents = fade < .5 ? 'none' : ''
    }
  }

  const cancelShow = () => {
    clearTimeout(showing)
    showing = undefined
    delete dial.dataset.primed
  }
  const cancelHide = () => { clearTimeout(hiding); hiding = undefined }
  function hide() {
    cancelShow()
    cancelHide()
    if (!opened) return
    opened = false
    delete dial.dataset.opening
    drag = undefined
    delete dial.dataset.dragging
    wheel.reset()
    rotation?.kill()
    delete dial.dataset.turning
    turn.position = target = current
    numberMotion?.cancel()
    window.clearTimeout(clockTimer)
    delete root.dataset.dialOpen
    dial.inert = true
    dial.setAttribute('aria-hidden','true')
    launcher.setAttribute('aria-expanded','false')
    refreshHitTarget()
  }
  function rotate(destination: number, immediate = false) {
    const count = visible.length
    if (!count) return
    target = count < 3 ? Math.max(0,Math.min(count-1,destination)) : destination
    rotation?.kill()
    if (immediate || reduced.matches || Math.abs(target - turn.position) < .001) {
      delete dial.dataset.turning
      turn.position = target
      indicate(target)
      paint()
      return
    }
    dial.dataset.turning = 'true'
    const duration = Math.min(.36, .158 + .145 * Math.abs(target - turn.position))
    rotation = gsap.to(turn, { position: target, duration, ease: 'power2.out', overwrite: true,
      onUpdate: paint, onComplete: () => {
        delete dial.dataset.turning
        refreshHitTarget()
        rotation = undefined
      } })
  }
  function show(id?: DesktopShortcut) {
    cancelShow()
    cancelHide()
    if (!visible.length) return
    const index = id ? visible.indexOf(id) : -1
    if (!opened) {
      opened = true
      delete dial.dataset.preparing
      if (!reduced.matches) dial.dataset.opening = ''
      dial.inert = false
      dial.removeAttribute('aria-hidden')
      root.dataset.dialOpen = 'true'
      launcher.setAttribute('aria-expanded', 'true')
      rotate(index < 0 ? current : index, true)
      updateTime()
      refreshHitTarget()
    } else if (index >= 0 && index !== wrap(target,visible.length)) {
      rotate(nearestSlot(index, turn.position, visible.length))
    }
  }
  function leave(pointerExit = true) {
    cancelShow()
    if (!opened || drag) return
    cancelHide()
    hiding = window.setTimeout(() => {
      if (!nav.matches(':hover') && (pointerExit || !nav.querySelector(':focus-visible'))) hide()
    }, 170)
  }
  function commit() {
    if (visible.length) buttons[visible[wrap(target, visible.length)]!].click()
  }
  for (const id of Object.keys(buttons) as DesktopShortcut[]) {
    const source = buttons[id]
    source.addEventListener('focus', () => { if (!drag) show(id) })
    source.addEventListener('click', event => {
      if (skipClick && event.detail) return
      const index = visible.indexOf(id)
      if (index >= 0 && current !== index) indicate(index)
      hide()
    },true)
  }
  nav.addEventListener('pointerenter',event => {
    cancelHide()
    if (!opened && event.pointerType !== 'touch') {
      // Reuse the existing hover dwell to promote the face before it moves.
      if (!reduced.matches && visible.length && !dial.getAnimations().length) {
        updateTime()
        dial.dataset.primed = ''
      }
      showing = window.setTimeout(()=>show(),100)
    }
  })
  nav.addEventListener('pointerleave', () => leave())
  nav.addEventListener('dragenter', cancelShow)
  nav.addEventListener('contextmenu',hide)
  nav.addEventListener('focusout', event => {
    if (!nav.contains(event.relatedTarget as Node | null)) leave(false)
  })
  launcher.addEventListener('click', hide)
  window.addEventListener('blur', hide)
  reduced.addEventListener('change',() => {
    if (!reduced.matches) prepareFace()
    else { delete dial.dataset.preparing; delete dial.dataset.opening; delete dial.dataset.primed }
    if (!opened || !reduced.matches) return
    numberMotion?.cancel()
    rotate(target,true)
  })
  dial.addEventListener('click', event => {
    if (skipClick && event.detail) { skipClick = false; event.stopPropagation(); event.preventDefault() }
  }, true)
  lens.addEventListener('click', commit)
  // When switching input methods, keep the focus outline and Enter on the
  // same shortcut. Hovering a passive rail must not focus its native window.
  function focusSelection() {
    if (document.activeElement !== dial && nav.contains(document.activeElement)) dial.focus({ preventScroll:true })
  }
  function scroll(event: WheelEvent) {
    if (!visible.length || drag || event.ctrlKey || event.metaKey) return
    const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX
    if (!delta) return
    event.preventDefault()
    if (!opened) show()
    cancelShow(); cancelHide()
    if (visible.length < 2) return
    const direction = wheel.read(delta, event.deltaMode, event.timeStamp)
    if (!direction) return
    focusSelection()
    rotate(target + direction)
  }
  nav.addEventListener('wheel',scroll,{passive:false})
  const angle = (x: number,y: number) => Math.atan2(y, Math.max(115,x)) / (radians * step)
  dial.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return
    skipClick = false
    cancelHide()
    const rect = dial.getBoundingClientRect()
    const scale = rect.width / radius
    const x = rect.right
    const y = rect.top + rect.height/2
    const start = angle((x-event.clientX)/scale, (event.clientY-y)/scale)
    drag = { pointer: event.pointerId, x, y, scale, origin: turn.position, start, downX: event.clientX, downY: event.clientY,
      at:event.timeStamp, last:start, speed:0, moved:false }
  })
  dial.addEventListener('pointermove', event => {
    if (!drag || drag.pointer !== event.pointerId || visible.length < 2) return
    const pointerAngle = angle((drag.x - event.clientX)/drag.scale,(event.clientY - drag.y)/drag.scale)
    const offset = drag.start - pointerAngle
    if (!drag.moved) {
      // Keep a small click tolerance even close to the spindle.
      if (Math.hypot(event.clientX - drag.downX, event.clientY - drag.downY) < 5 || Math.abs(offset) < .04) return
      drag.moved = true
      focusSelection()
      skipClick = true
      dial.setPointerCapture(event.pointerId)
      dial.dataset.dragging='true'
      rotation?.kill()
      delete dial.dataset.turning
      wheel.reset()
      drag.origin = turn.position
    }
    const value = drag.origin + offset
    const dt = Math.max(1, event.timeStamp - drag.at)
    drag.speed = dt > 90 ? 0 : .48*drag.speed + .52*(drag.last - pointerAngle)/dt
    drag.at = event.timeStamp
    drag.last = pointerAngle
    const position = visible.length === 2 ? Math.max(0, Math.min(1,value)) : value
    turn.position = reduced.matches ? Math.round(position) : position
    paint()
  })
  function release(event: PointerEvent) {
    if (!drag || drag.pointer !== event.pointerId) return
    const gesture = drag
    drag = undefined
    delete dial.dataset.dragging
    if (gesture.moved) {
      const speed = event.timeStamp - gesture.at > 70 ? 0 : gesture.speed
      const coast = Math.max(-.85, Math.min(.85, speed * 72))
      rotate(Math.round(event.type === 'pointercancel' ? gesture.origin : turn.position + coast))
    }
    if (!nav.matches(':hover')) leave()
  }
  dial.addEventListener('pointerup',release)
  dial.addEventListener('pointercancel',release)
  dial.addEventListener('lostpointercapture',release)
  window.addEventListener('keydown',event => {
    if (!visible.length || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
    if (event.key === 'Escape' && opened) {
      if (dial.contains(document.activeElement)) launcher.focus({preventScroll:true})
      hide()
      event.preventDefault()
      return
    }
    if (!nav.contains(event.target as Node) && !(opened && event.target === document.body)) return
    if (event.key === 'Enter' || event.key === ' ') {
      if (!opened || event.target === launcher) return
      event.preventDefault()
      commit()
      return
    }
    if (!['ArrowUp','ArrowLeft','ArrowRight','ArrowDown','Home','End'].includes(event.key)) return
    event.preventDefault()
    const wasOpen = opened
    show()
    wheel.reset()
    if (event.key === 'Home' || event.key === 'End') {
      rotate(nearestSlot(event.key === 'Home' ? 0 : visible.length - 1, turn.position, visible.length))
    } else if (wasOpen) rotate(target + (event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 1))
    dial.focus({preventScroll:true})
  })
  return {
    hide,
    sync(order: DesktopShortcut[]) {
      const previous = visible[current]
      visible = order
      total.textContent = '/ ' + order.length
      const compact = order.length <= 3
      radius = compact ? compactRadius : fullRadius
      iconRadius = compact ? 238 : 282
      fit()
      dial.toggleAttribute('data-compact', compact)
      dial.dataset.count = String(order.length)
      launcher.setAttribute('aria-description', order.length
        ? '悬停或按方向键展开便签转盘，点击打开工作台，右键管理便签'
        : '点击打开工作台，右键打开或管理隐藏的便签')
      for (const [id, mark] of marks) {
        const index = order.indexOf(id)
        mark.hidden = index < 0
        mark.removeAttribute('data-pointed')
        if (mark.hidden) {
          buttons[id].removeAttribute('aria-current')
          buttons[id].removeAttribute('data-pointed')
        }
        mark.style.transform = 'rotate(' + (index-(order.length-1)/2)*-24 + 'deg)'
      }
      if (!visible.length) { hide(); current = target = 0; return }
      rotate(previous ? Math.max(0, visible.indexOf(previous)) : 0, true)
      prepareFace()
    }
  }
}
