import type { Section } from './types'

export const backgroundStyles = ['default', 'mist', 'sage', 'dusk', 'midnight', 'klein', 'orange', 'yellow', 'red', 'pink', 'custom'] as const
export type BackgroundStyle = (typeof backgroundStyles)[number]
export const visualStyles = ['classic'] as const
export type VisualStyle = (typeof visualStyles)[number]
export const fontSizes = [13, 14, 16, 18] as const
export const motionPreferences = ['system', 'full', 'reduced'] as const
export type MotionPreference = (typeof motionPreferences)[number]

export function resolveMotion(preference: MotionPreference, systemReduced: boolean) {
  return preference === 'system' ? (systemReduced ? 'reduced' : 'full') : preference
}
export type InterfaceFontSize = (typeof fontSizes)[number]
export interface InterfacePreferences {
  visualStyle: VisualStyle
  background: BackgroundStyle
  fontSize: InterfaceFontSize
  panelOpacity: number
  backgroundFile: string | null
  backgroundName: string
  compactMode: boolean
  sidebarCollapsed: boolean
  encouragementHidden: boolean
  dockAutoHide: boolean
  hiddenDockSections: Section[]
  plannerDisplay: 'notes' | 'list'
  literatureDisplay: 'cards' | 'grid' | 'list'
  publicationDisplay: 'bookcase' | 'list'
}
export type InterfacePatch = Partial<Pick<InterfacePreferences, 'visualStyle' | 'background' | 'fontSize' | 'panelOpacity' | 'compactMode' | 'sidebarCollapsed' | 'encouragementHidden' | 'dockAutoHide' | 'hiddenDockSections' | 'plannerDisplay' | 'literatureDisplay' | 'publicationDisplay'>>
export interface InterfaceSnapshot {
  preferences: InterfacePreferences
  backgroundDataUrl: string | null
}
export const defaultInterfacePreferences: InterfacePreferences = {
  visualStyle: 'classic',
  background: 'default', fontSize: 14, panelOpacity: 95, backgroundFile: null, backgroundName: '',
  compactMode: false, sidebarCollapsed: false, encouragementHidden: false, dockAutoHide: false, hiddenDockSections: [],
  plannerDisplay: 'notes', literatureDisplay: 'cards', publicationDisplay: 'bookcase'
}
