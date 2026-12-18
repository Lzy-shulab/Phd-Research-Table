import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { cloudFetch, connectionTimeoutMs, withConnectionDeadline } from '../sync/request'

export function mobileConnectionError(error: unknown): Error {
  const failure = error as { code?: unknown; message?: unknown } | null
  const detail = `${failure?.code ?? ''} ${failure?.message ?? String(error)}`
  if (/UnknownHost|Unable to resolve host|ENOTFOUND|EAI_AGAIN|NXDOMAIN/i.test(detail)) return new Error('手机无法解析云端地址，请切换 Wi-Fi 或移动数据后重试。')
  if (/SSLHandshake|CertPath|certificate|Trust anchor|SSLPeer/i.test(detail)) return new Error('手机无法验证云端证书，请检查手机日期和时间后重试。')
  if (/SocketTimeout|timed?\s*out|timeout/i.test(detail)) return new Error('连接云端超时，请切换 Wi-Fi 或移动数据后重试。')
  if (/ConnectException|failed to connect|ECONN|ENET|EHOST|EPERM|not permitted|network/i.test(detail)) return new Error('手机网络无法连接云端，请检查科研便签的联网权限，或切换 Wi-Fi/移动数据后重试。')
  return error instanceof Error ? error : new Error(String(failure?.message ?? failure?.code ?? '手机网络请求失败，请检查应用联网权限后重试。'))
}

// Supabase uses JSON requests. Preserve HTTP error responses so authentication
// failures remain distinct from transport failures in the Supabase client.
export function nativeCloudFetch(request: typeof CapacitorHttp.request): typeof fetch {
  return async (input, options) => {
    const outgoing = new Request(input, options)
    const data = ['GET', 'HEAD'].includes(outgoing.method) ? undefined : await outgoing.text()
    return withConnectionDeadline(async () => {
      let incoming: Awaited<ReturnType<typeof CapacitorHttp.request>>
      try {
        incoming = await request({
          url: outgoing.url, method: outgoing.method, headers: Object.fromEntries(outgoing.headers.entries()),
          ...(data ? { data } : {}), responseType: 'text',
          connectTimeout: connectionTimeoutMs, readTimeout: connectionTimeoutMs
        })
      } catch (error) { throw mobileConnectionError(error) }
      const body = outgoing.method === 'HEAD' || [204, 205, 304].includes(incoming.status) ? null
        : typeof incoming.data === 'string' ? incoming.data : JSON.stringify(incoming.data ?? null)
      return new Response(body, { status: incoming.status, headers: incoming.headers })
    }, outgoing.signal)
  }
}

const nativeRequest = nativeCloudFetch(options => CapacitorHttp.request(options))
export const mobileCloudFetch: typeof fetch = (input, options) => Capacitor.isNativePlatform()
  ? nativeRequest(input, options) : cloudFetch(input, options)
