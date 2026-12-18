import type { Paper } from '../../shared/types'
import forecast from '../assets/editions/forecast.webp'
import grotto from '../assets/editions/grotto.webp'
import smoke from '../assets/editions/smoke.webp'
import traffic from '../assets/editions/traffic.webp'
import aerial from '../assets/editions/aerial.webp'
import ember from '../assets/editions/ember.webp'
import plume from '../assets/editions/plume.webp'

// Keep each commissioned cover bound to its publication, never its position.
// The short cover line is editorial copy. Citations still use the paper record.
export const illustratedEditions = [
  {
    id: 'forecast',
    image: forecast,
    doi: '10.1016/j.eswa.2026.133986',
    title:
      'CQMTformer: Channel query enhanced Mamba-transformer fusion architecture for multivariate time series forecasting',
    headline: 'CQMTformer',
    subject: '多变量时间序列预测',
    description: '不同颜色的信号交织成浪峰，向前延伸为预测曲线'
  },
  {
    id: 'grotto',
    image: grotto,
    doi: '10.5194/isprs-archives-xlix-b4-2026-703-2026',
    title:
      'An Automated Recognition Framework for Surface Deterioration Features of Stone Sculptural Artifacts in the Yungang Grottoes Based on Deep Learning',
    headline: 'Yungang Grottoes',
    subject: '云冈石窟石雕表面病害识别',
    description: '侧光掠过云冈石雕，细线勾勒出风化的表面'
  },
  {
    id: 'smoke',
    image: smoke,
    doi: '10.3390/fire9080358',
    title:
      'DSC-Det: A Detail–Scale–Context Detection Network for Forest-Fire-Oriented Early Fire and Smoke Detection in UAV-View and Complex-Background Imagery',
    headline: 'DSC-Det',
    subject: '复杂背景下的早期烟火检测',
    description: '低垂的山雾间，一缕烟从林中小火点升起'
  },
  {
    id: 'traffic',
    image: traffic,
    doi: '10.3390/info17080724',
    title: 'LCA-Net: A Lightweight Network for Small Object Detection in Road Traffic Scenes',
    headline: 'LCA-Net',
    subject: '道路交通场景小目标检测',
    description: '高架路上，远处的小车穿过城市的光影'
  },
  {
    id: 'aerial',
    image: aerial,
    doi: '10.3390/fire8040138',
    title: 'An Improved Unmanned Aerial Vehicle Forest Fire Detection Model Based on YOLOv8',
    headline: 'UAV · YOLOv8',
    subject: '无人机航拍林火检测',
    description: '无人机从密林上空寻找树冠间的细微火点'
  },
  {
    id: 'ember',
    image: ember,
    doi: '10.3390/fire7030093',
    title: 'FFYOLO: A Lightweight Forest Fire Detection Model Based on YOLOv8',
    headline: 'FFYOLO',
    subject: '轻量化森林火灾检测',
    description: '暮色中的林下，一簇初燃的火苗映亮树干'
  },
  {
    id: 'plume',
    image: plume,
    doi: '10.3390/f15091630',
    title:
      'LD-YOLO: A Lightweight Dynamic Forest Fire and Smoke Detection Model with Dysample and Spatial Context Awareness Module',
    headline: 'LD-YOLO',
    subject: '林火与烟雾动态检测',
    description: '一线烟羽沿着山脊盘旋，在风中变换形态'
  }
] as const

export type IllustratedEdition = (typeof illustratedEditions)[number]
const titleKey = (title: string) =>
  title
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z0-9\u3400-\u9fff]/g, '')
const byTitle = new Map(illustratedEditions.map((item) => [titleKey(item.title), item]))

export function editionFor(paper: Pick<Paper, 'doi' | 'title'>) {
  const doi = paper.doi
    .trim()
    .toLowerCase()
    .replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i, '')
  if (doi) return illustratedEditions.find((item) => item.doi === doi)
  return byTitle.get(titleKey(paper.title))
}

// Keep the local image handles until the window closes. A file URL can be
// discarded before opening the shelf if only its path is retained.
const primed = new Map<string, HTMLImageElement>()
const loading = new Map<string, Promise<void>>()

export function editionImages(papers: Paper[]) {
  const sources = new Set<string>()
  for (const paper of papers) {
    if (paper.collection !== 'publication') continue
    const edition = editionFor(paper)
    if (edition) sources.add(edition.image)
  }
  return [...sources]
}

export const editionsReady = (sources: string[]) => sources.every((src) => primed.has(src))

export function prepareEditions(sources: string[]) {
  return Promise.all(
    sources.map((src) => {
      if (primed.has(src)) return
      const previous = loading.get(src)
      if (previous) return previous
      const image = new Image()
      image.src = src
      const result = image
        .decode()
        .then(() => {
          primed.set(src, image)
        })
        .catch(() => {
          /* Keep bibliographic information accessible if the asset is missing. */
        })
        .finally(() => {
          loading.delete(src)
        })
      loading.set(src, result)
      return result
    })
  )
}
