import { resolveMotion, type MotionPreference } from '../../shared/interface'

// One decision per window drives CSS, Motion, GSAP and native scroll behavior.
// OS changes remain live in system mode. Explicit choices are local to the app.
class MotionPolicy extends EventTarget {
  private readonly system = window.matchMedia('(prefers-reduced-motion: reduce)')
  private source: MotionPreference = 'system'
  private reduced = this.system.matches

  get matches() { return this.reduced }
  get preference() { return this.source }

  private apply = (preference: MotionPreference) => {
    const level = resolveMotion(preference, this.system.matches)
    const changed = this.reduced !== (level === 'reduced')
    const selected = this.source !== preference
    this.source = preference
    this.reduced = level === 'reduced'
    document.documentElement.dataset.motion = level
    if (changed) this.dispatchEvent(new Event('change'))
    if (selected) this.dispatchEvent(new Event('preference'))
  }

  async connect() {
    this.apply('system')
    this.system.addEventListener('change', () => {
      if (this.source === 'system') this.apply('system')
    })
    // Shared controls in the mobile WebView follow the system directly.
    if (!window.workbench) return
    // A preference broadcast during startup is newer than the snapshot.
    let updated = false
    window.workbench.onMotionPreferenceChanged?.(value => {
      updated = true
      this.apply(value)
    })
    try {
      const result = await window.workbench.motionPreference?.()
      if (result?.ok && !updated) this.apply(result.data)
    } catch { /* Keep the native preference if the main process is unavailable. */ }
  }
}

export const motionPolicy = new MotionPolicy()
export const motionReady = motionPolicy.connect()
