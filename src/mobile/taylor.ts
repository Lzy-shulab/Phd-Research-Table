import { Capacitor, registerPlugin } from '@capacitor/core'
import { isTaylorJournal } from '../domain/submission-sync'
import { matchTaylorStatus, type DashboardEntry, type Target } from '../domain/taylor-history'
import { fromWebsite } from '../domain/submission-history'

const portal = registerPlugin<{
  read(input: { manuscriptId: string }): Promise<{ cards?: DashboardEntry[] }>
}>('TaylorPortal')

export function supportsPhoneLookup(paper: Target) {
  return isTaylorJournal(paper.journal) && Capacitor.isPluginAvailable('TaylorPortal')
}

export async function readTaylorHistory(paper: Target) {
  if (!paper.manuscriptId.trim()) throw new Error('请先点上方「投稿信息」填写稿号。')
  const { cards } = await portal.read({ manuscriptId: paper.manuscriptId })
  if (!cards) return null
  const timeline = fromWebsite(matchTaylorStatus(cards, paper))
  if (!timeline.length) throw new Error('官网没有列出带日期的投稿进度。')
  return timeline
}
