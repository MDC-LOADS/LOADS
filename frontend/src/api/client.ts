export const API_BASE = import.meta.env.VITE_API_BASE || 'http://127.0.0.1:8080'

type ClientConfig = { host?: string; port?: number; username?: string; password?: string; fetchSize?: number; timeout?: number }

function getIotdbHeaders(): Record<string, string> {
  try {
    const raw = localStorage.getItem('ced-client-config')
    if (!raw) return {}
    const cfg: ClientConfig = JSON.parse(raw)
    const h: Record<string, string> = {}
    if (cfg.host) h['X-IOTDB-HOST'] = cfg.host
    if (cfg.port) h['X-IOTDB-PORT'] = String(cfg.port)
    if (cfg.username) h['X-IOTDB-USERNAME'] = cfg.username
    if (cfg.password) h['X-IOTDB-PASSWORD'] = cfg.password
    if (cfg.fetchSize) h['X-IOTDB-FETCHSIZE'] = String(cfg.fetchSize)
    if (cfg.timeout) h['X-IOTDB-TIMEOUT'] = String(cfg.timeout)
    return h
  } catch { return {} }
}

export async function postJson<T>(path: string, body: any): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...getIotdbHeaders() },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function getText(path: string): Promise<string> {
  const res = await fetch(`${API_BASE}${path}`, { headers: { ...getIotdbHeaders() } })
  if (!res.ok) throw new Error(await res.text())
  return res.text()
}

export async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, { headers: { ...getIotdbHeaders() } })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function putJson<T>(path: string, body: any): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', ...getIotdbHeaders() },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export async function deleteJson(path: string): Promise<void> {
  const res = await fetch(`${API_BASE}${path}`, {
    method: 'DELETE',
    headers: { ...getIotdbHeaders() },
  })
  if (!res.ok) throw new Error(await res.text())
}
