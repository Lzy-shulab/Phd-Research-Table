import { useEffect, useRef, useState } from 'react'
import { FileText } from 'lucide-react'
import type { Paper } from '../../../shared/types'
import { closePdf, openPdf } from '../../lib/pdf'
import { useLibrary } from '../../stores/library'

type Source = Pick<Paper, 'id' | 'sourcePath'>
type CoverRequest = { viewers: number; promise: Promise<Blob | undefined> }

// Keep encoded thumbnails, not base64 strings or full decoded page bitmaps.
// A shelf and its inspector can request the same first page at the same time.
const covers = new Map<string, Blob>()
const pending = new Map<string, CoverRequest>()
const maxBytes = 10 * 1024 * 1024
let cachedBytes = 0
let coverQueue: Promise<void> = Promise.resolve()

function requestCover(key: string, paper: Source): CoverRequest {
  const cached = covers.get(key)
  if (cached) {
    covers.delete(key)
    covers.set(key, cached)
    return { viewers: 1, promise: Promise.resolve(cached) }
  }
  const existing = pending.get(key)
  if (existing) {
    existing.viewers++
    return existing
  }
  const request: CoverRequest = {
    viewers: 1,
    promise: coverQueue.then(async () => {
      // Rapid scrolling can move a paper far outside the viewport before its turn.
      if (!request.viewers) return
      const blob = await renderCover(paper)
      covers.set(key, blob)
      cachedBytes += blob.size
      while (covers.size > 96 || cachedBytes > maxBytes) {
        const oldest = covers.keys().next().value!
        cachedBytes -= covers.get(oldest)!.size
        covers.delete(oldest)
      }
      return blob
    }).finally(() => pending.delete(key))
  }
  pending.set(key, request)
  coverQueue = request.promise.then(() => undefined, () => undefined)
  return request
}

async function renderCover(paper: Source) {
  const pdf = await openPdf(paper.id, 'source')
  const canvas = document.createElement('canvas')
  try {
    const page = await pdf.getPage(1)
    const base = page.getViewport({ scale: 1 })
    const viewport = page.getViewport({ scale: Math.min(540 / base.width, 1080 / base.height) })
    canvas.width = Math.ceil(viewport.width)
    canvas.height = Math.ceil(viewport.height)
    await page.render({ canvas, viewport }).promise
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(value => value ? resolve(value) : reject(new Error('首页暂时无法预览')), 'image/jpeg', .87)
    })
    const current = useLibrary.getState().papers.find(p => p.id === paper.id)
    if (current?.sourcePath === paper.sourcePath && !current.pageCount) {
      await window.workbench.updatePaper(paper.id, { pageCount: pdf.numPages })
    }
    return blob
  } finally {
    canvas.width = canvas.height = 0
    await closePdf(pdf)
  }
}

export function PdfCover({ paper: { id, sourcePath, title }, initialUrl }: { paper: Paper; initialUrl?: string }) {
  const host = useRef<HTMLDivElement>(null)
  const key = id + ':' + sourcePath
  // Reuse the visible image on the very first frame of an introduction.
  // The observer below takes over with its own URL and lifetime.
  const [preview, setPreview] = useState<{ key: string; url?: string; error?: string } | undefined>(
    () => initialUrl ? {key, url:initialUrl} : undefined
  )
  useEffect(() => {
    if (!sourcePath || !host.current) return
    let release: (() => void) | undefined
    const observer = new IntersectionObserver(entries => {
      const visible = entries.at(-1)?.isIntersecting
      if (!visible) {
        release?.()
        release = undefined
        setPreview(undefined)
        return
      }
      if (release) return
      const request = requestCover(key, { id, sourcePath })
      let active = true
      let url: string | undefined
      release = () => {
        active = false
        request.viewers--
        if (url) URL.revokeObjectURL(url)
      }
      void request.promise.then(blob => {
        if (!active || !blob) return
        url = URL.createObjectURL(blob)
        setPreview({ key, url })
      }).catch((reason: unknown) => {
        if (active) setPreview({ key, error: reason instanceof Error ? reason.message : '首页暂时无法预览' })
      })
    }, { rootMargin: '280px' })
    observer.observe(host.current)
    return () => { observer.disconnect(); release?.() }
  }, [id, sourcePath, key])
  const { url, error } = preview?.key === key ? preview : {}
  return <div className="pdf-cover" ref={host}>
    {url ? <img src={url} alt={`${title} 的 PDF 首页`} draggable={false} decoding={initialUrl ? 'sync' : 'async'} />
      : <div className="pdf-cover-placeholder"><FileText size={34} strokeWidth={1.1} /><span title={error}>{!sourcePath ? '待补 PDF' : error ? '首页暂不可用' : 'PDF'}</span></div>}
  </div>
}
