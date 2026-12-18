import { describe, expect, it } from 'vitest'
import {
  initialPaperIndex,
  shelfIndex,
  shelfPose,
  shelfTravel,
  shelfWindow
} from '../src/renderer/lib/literature-carousel'
import { editionFor, illustratedEditions } from '../src/renderer/lib/publication-editions'

describe('文献轮播', () => {
  it('有选择时跟随文献，否则优先续读最近打开的未读完论文', () => {
    const papers = [
      { id: 'new', readingStatus: 'unread' as const, lastReadAt: null },
      { id: 'finished', readingStatus: 'done' as const, lastReadAt: '2026-03-21' },
      { id: 'resume', readingStatus: 'reading' as const, lastReadAt: '2026-03-19' },
      { id: 'prior', readingStatus: 'reading' as const, lastReadAt: '2026-03-11' }
    ]
    expect(initialPaperIndex(papers)).toBe(2)
    expect(initialPaperIndex([...papers].reverse(), 'resume')).toBe(1)
    expect(initialPaperIndex(papers, 'prior')).toBe(3)
    expect(initialPaperIndex(papers.slice(0, 1), 'prior')).toBe(0)
  })
  it('首尾有阻力，拖动和回弹都不会跨越边界', () => {
    expect(shelfTravel(0.3, 7)).toBe(0.3)
    expect(shelfTravel(-1, 7)).toBeGreaterThan(-0.25)
    expect(shelfTravel(-1, 7)).toBeLessThan(shelfTravel(-0.1, 7))
    expect(shelfTravel(7, 7) - 6).toBeCloseTo(-shelfTravel(-1, 7))
    expect(shelfIndex(-1.2, 7)).toBe(0)
    expect(shelfIndex(9, 7)).toBe(6)
    expect(shelfIndex(0.501, 7)).toBe(1)
  })
  it('切换时两侧对称，居中后不留下模糊文字的透视变换', () => {
    expect(shelfPose(0).transform).toBe('none')
    expect(shelfPose(-0.5).opacity).toBe(shelfPose(0.5).opacity)
    expect(shelfPose(0.5).z).toBeGreaterThan(shelfPose(1).z)
    expect(shelfPose(3).opacity).toBe(0)
  })
  it('长文献库只挂载相邻卡片，单篇和两篇时不重复', () => {
    expect(shelfWindow(0, 1)).toEqual([0])
    expect(shelfWindow(1, 2)).toEqual([0, 1])
    expect(shelfWindow(150, 1000)).toEqual([147, 148, 149, 150, 151, 152, 153])
    expect(shelfWindow(999, 1000)).toEqual([996, 997, 998, 999])
  })
})

describe('专属成果插画', () => {
  it('七种插画由论文身份决定，题名和排序更改后仍通过 DOI 匹配', () => {
    expect(new Set(illustratedEditions.map((item) => item.image)).size).toBe(7)
    for (const item of [...illustratedEditions].reverse()) {
      expect(
        editionFor({ doi: 'https://doi.org/' + item.doi.toUpperCase(), title: '重新排版的题名' })
      ).toBe(item)
      expect(editionFor({ doi: '', title: item.title.toLowerCase().replaceAll('–', ' - ') })).toBe(
        item
      )
    }
  })
  it('相似主题的其他成果保留独立海报', () => {
    expect(editionFor({ doi: '', title: 'Forest fire detection with drones' })).toBeUndefined()
    expect(
      editionFor({ doi: '10.9999/other', title: illustratedEditions[0].title })
    ).toBeUndefined()
  })
})
