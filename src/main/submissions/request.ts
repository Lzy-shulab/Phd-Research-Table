import { net, type Session } from 'electron'

// Electron fetch cancels manual redirects. ClientRequest exposes the redirect response
// so the login flow can validate each destination while retaining the session cookies.
export function submissionRequest(site: Session, url: string, init: RequestInit = {}): Promise<Response> {
  return new Promise((resolve, reject) => {
    init.signal?.throwIfAborted()
    const request = net.request({ url, session: site, method: init.method ?? 'GET', credentials: 'include', redirect: 'manual', cache: 'no-store' })
    const abort = () => { request.abort(); reject(new Error('Request timed out')) }
    const cleanup = () => init.signal?.removeEventListener('abort', abort)
    init.signal?.addEventListener('abort', abort, { once: true })
    for (const [key, value] of new Headers(init.headers)) request.setHeader(key, value)
    request.on('redirect', (status, _method, location) => {
      cleanup()
      resolve(new Response(null, { status, headers: { location } }))
      request.abort()
    })
    request.on('error', error => { cleanup(); reject(error) })
    request.on('response', response => {
      const chunks: Buffer[] = []
      response.on('data', chunk => chunks.push(Buffer.from(chunk)))
      response.on('error', error => { cleanup(); reject(error) })
      response.on('end', () => {
        cleanup()
        resolve(new Response(Buffer.concat(chunks), { status: response.statusCode }))
      })
    })
    if (init.body) request.write(String(init.body))
    request.end()
  })
}
