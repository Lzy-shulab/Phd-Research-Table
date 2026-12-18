import { interfacePalette } from '../../shared/palette'

/** Apply colors before the window becomes visible, including the desktop shortcuts. */
let current: ReturnType<typeof interfacePalette> | undefined

export function applyAppearance(dark: boolean) {
  const root = document.documentElement
  const theme = dark ? 'dark' : 'light'
  if (current && root.dataset.theme === theme) return current
  current = interfacePalette(dark ? 'midnight' : 'default', dark)
  root.dataset.theme = theme
  for (const [name, value] of Object.entries(current.variables)) root.style.setProperty(name, value)
  return current
}
