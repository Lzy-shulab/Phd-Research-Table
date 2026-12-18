export const connectionTimeoutMs = 25000

// Android WebView versions without AbortSignal.timeout still support AbortController.
export async function withConnectionDeadline<T>(operation: (signal: AbortSignal) => Promise<T>, source?: AbortSignal | null, milliseconds = connectionTimeoutMs): Promise<T> {
  if (source?.aborted) throw new Error('已取消本次连接。')
  const controller = new AbortController()
  let expired = false
  let rejectOnAbort: () => void = () => {}
  const cancelled = new Promise<never>((_resolve, reject) => {
    rejectOnAbort = () => reject(new Error(expired ? '连接云端超时，请切换 Wi-Fi 或移动数据后重试。' : '已取消本次连接。'))
    controller.signal.addEventListener('abort', rejectOnAbort, { once: true })
  })
  const abort = () => controller.abort()
  source?.addEventListener('abort', abort, { once: true })
  const timer = setTimeout(() => { expired = true; controller.abort() }, milliseconds)
  try { return await Promise.race([operation(controller.signal), cancelled]) }
  finally {
    clearTimeout(timer)
    source?.removeEventListener('abort', abort)
    controller.signal.removeEventListener('abort', rejectOnAbort)
  }
}

export const cloudFetch: typeof fetch = (input, options) => withConnectionDeadline(
  signal => fetch(input, { ...options, signal }),
  options?.signal ?? (typeof Request !== 'undefined' && input instanceof Request ? input.signal : undefined)
)
