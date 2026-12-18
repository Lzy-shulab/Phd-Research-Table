// A private APK may carry a one-time transfer for the matching account.
// Regular builds omit the encrypted inputs entirely.
export async function openPrivateData(userId: string, bundle: string): Promise<unknown> {
  const raw = userId.replaceAll('-', '')
  if (!/^[a-f0-9]{32}$/i.test(raw) || !bundle) return null
  const bytes = Uint8Array.from(atob(bundle), (c) => c.charCodeAt(0))
  const id = Uint8Array.from(raw.match(/../g)!, (pair) => parseInt(pair, 16))
  const key = await crypto.subtle.importKey('raw', id, 'AES-GCM', false, ['decrypt'])
  let payload: ArrayBuffer
  try {
    payload = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: bytes.slice(0, 12) },
      key,
      bytes.slice(12)
    )
  } catch {
    return null
  }
  return JSON.parse(new TextDecoder().decode(payload))
}
