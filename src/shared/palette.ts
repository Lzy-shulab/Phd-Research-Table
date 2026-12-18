import type { BackgroundStyle } from './interface'

export function hslHex(hue: number, saturation: number, lightness: number) {
  const a = saturation / 100 * Math.min(lightness / 100, 1 - lightness / 100)
  return '#' + [0, 8, 4].map(offset => {
    const k = (offset + hue / 30) % 12
    const value = lightness / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(255 * value).toString(16).padStart(2, '0')
  }).join('')
}

// Old background identifiers still resolve to the user's current light or dark appearance.
// The native title bar, renderer and the two desktop windows share the same palette.
export function interfacePalette(_style: BackgroundStyle, dark: boolean) {
  const base = dark ? '#000000' : '#ffffff'
  const text = dark ? '#f7f7fa' : '#191b20'
  const solid = dark ? '#202125' : '#ffffff'
  const secondary = dark ? '#16171a' : '#f1f2f5'
  const accent = dark ? '#70b7ff' : '#006f6b'
  const onAccent = dark ? '#061d34' : '#ffffff'
  const positive = dark ? '#6edb99' : '#167044'
  const warm = dark ? '#ffbe66' : '#944b12'
  return {
    base,
    text,
    variables: {
      '--app-background': base,
      '--chrome-color': base,
      '--surface-primary': solid,
      '--surface-solid': solid,
      '--surface-secondary': secondary,
      '--surface-workspace': dark ? '#0b0b0c' : '#fafafa',
      '--surface-raised': solid,
      '--surface-inset': dark ? '#16171b' : '#ebedf1',
      '--surface-hover': dark ? '#2b2d33' : '#eaecf0',
      '--surface-feature': dark ? '#24262b' : '#eff0f4',
      '--surface-companion': dark ? '#142e47' : '#e3f4f0',
      '--surface-warm': dark ? '#3b2e1c' : '#fff2de',
      '--action-companion': accent,
      '--on-companion': onAccent,
      '--action-warm': warm,
      '--on-warm': dark ? '#352100' : '#ffffff',
      '--action-positive': positive,
      '--on-positive': dark ? '#082616' : '#ffffff',
      '--success': positive,
      '--warning': warm,
      '--submission-warning': warm,
      '--danger': dark ? '#ff8b86' : '#ba303d',
      '--danger-subtle': dark ? '#462627' : '#ffeeec',
      '--companion-soft': dark ? '#173452' : '#dff1ed',
      '--warm-soft': dark ? '#3d3021' : '#fff1dc',
      '--positive-soft': dark ? '#173729' : '#e1f5e9',
      '--glass-highlight': dark ? '#ffffff21' : '#fffffff5',
      '--glass-shade': dark ? '#00000036' : '#223c350f',
      '--shadow-ink': dark ? '#000000' : '#1b2134',
      '--glass-sidebar': dark ? '#292a30e6' : '#f7f8fada',
      '--glass-dock': dark ? '#303136dc' : '#ffffffcf',
      '--glass-dialog': dark ? '#28282bf7' : '#fffffffa',
      '--glass-floating': dark ? '#323236ee' : '#fffffff0',
      '--glass-card': solid,
      '--text-primary': text,
      '--text-secondary': dark ? '#d3d6dc' : '#434851',
      '--text-muted': dark ? '#b9bec9' : '#575e69',
      '--accent': accent,
      '--accent-hover': dark ? '#99ceff' : '#005b58',
      '--accent-soft': dark ? '#183957' : '#ddf2ee',
      '--on-accent': onAccent,
      '--border-default': dark ? '#e9e9f12b' : '#22283a20',
      '--border-subtle': dark ? '#e9e9f11e' : '#22283a15',
      '--border-elevated': dark ? '#e9e9f14d' : '#22283a3d'
    }
  }
}
