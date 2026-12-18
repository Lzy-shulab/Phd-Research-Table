import type { PDFDocumentProxy, PDFWorker } from 'pdfjs-dist'
import PdfWorker from 'pdfjs-dist/build/pdf.worker.mjs?worker'
import type { PaperVariant } from '../../shared/types'

// Use one explicit PDF.js worker for concurrent covers, metadata and reader sessions.
// No PDF code runs during an ordinary planner launch. A short grace period lets a
// user page through papers or switch languages without restarting the worker.
const workerIdleMs = 30_000
let runtime: { worker: PDFWorker; port: Worker } | undefined
let idleTimer: ReturnType<typeof setTimeout> | undefined
let users = 0
const documents = new WeakSet<PDFDocumentProxy>()

function releaseWorker() {
  if (--users !== 0) return
  idleTimer = setTimeout(() => {
    if (users || !runtime) return
    runtime.worker.destroy()
    runtime.port.terminate()
    runtime = undefined
    idleTimer = undefined
  }, workerIdleMs)
}

export async function closePdf(pdf: PDFDocumentProxy) {
  if (!documents.delete(pdf)) return
  try { await pdf.loadingTask.destroy() }
  finally { releaseWorker() }
}

export async function openPdf(id: string, variant: PaperVariant): Promise<PDFDocumentProxy> {
  const result = await window.workbench.readPaper(id, variant)
  if (!result.ok) throw new Error(result.error.message)
  return openPdfBytes(result.data)
}

export async function openPdfBytes(bytes: Uint8Array): Promise<PDFDocumentProxy> {
  const { getDocument, PDFWorker } = await import('pdfjs-dist')
  if (!runtime) {
    const port = new PdfWorker()
    runtime = { worker: PDFWorker.create({ port }), port }
  }
  clearTimeout(idleTimer)
  users++
  let task: ReturnType<typeof getDocument> | undefined
  try {
    // The IPC response already owns these bytes. PDF.js transfers them to the worker.
    task = getDocument({
      worker: runtime.worker,
      data: bytes,
      useWorkerFetch: false,
      cMapPacked: true,
      cMapUrl: new URL('./pdfjs/cmaps/', window.location.href).href,
      standardFontDataUrl: new URL('./pdfjs/standard_fonts/', window.location.href).href,
      wasmUrl: new URL('./pdfjs/wasm/', window.location.href).href
    })
    const pdf = await task.promise
    documents.add(pdf)
    return pdf
  } catch (error) {
    await task?.destroy().catch(() => undefined)
    releaseWorker()
    throw error
  }
}
