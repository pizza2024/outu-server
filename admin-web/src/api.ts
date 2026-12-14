import { Session } from './types'

const TOKEN_KEY = 'outu_admin_access'
const REFRESH_KEY = 'outu_admin_refresh'
const USER_KEY = 'outu_admin_user'
const TENANT_KEY = 'outu_admin_tenant'

export const storage = {
  getToken: () => localStorage.getItem(TOKEN_KEY) || '',
  getRefresh: () => localStorage.getItem(REFRESH_KEY) || '',
  getUser: (): Session | null => {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null')
    } catch {
      return null
    }
  },
  getTenant: () => localStorage.getItem(TENANT_KEY) || '',
  saveSession(s: Session) {
    localStorage.setItem(TOKEN_KEY, s.access_token)
    localStorage.setItem(REFRESH_KEY, s.refresh_token)
    localStorage.setItem(USER_KEY, JSON.stringify(s))
  },
  setTenant(id: string) {
    localStorage.setItem(TENANT_KEY, id)
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(REFRESH_KEY)
    localStorage.removeItem(USER_KEY)
  }
}

async function rawRequest(method: string, path: string, body?: any, token?: string, tenantId?: string) {
  const headers: Record<string, string> = {}
  if (token) headers.authorization = `Bearer ${token}`
  if (tenantId) headers['x-tenant-id'] = tenantId
  if (body !== undefined) headers['content-type'] = 'application/json'
  const res = await fetch(path, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined
  })
  const data = await res.json().catch(() => ({}))
  return { status: res.status, data }
}

export async function api<T = any>(
  method: 'GET' | 'POST' | 'PUT' | 'DELETE',
  path: string,
  body?: any,
  retry = true
): Promise<T> {
  const { status, data } = await rawRequest(method, path, body, storage.getToken(), storage.getTenant())
  if (status === 401 && retry && storage.getRefresh()) {
    const r = await rawRequest('POST', '/api/auth/refresh', { refresh_token: storage.getRefresh() })
    if (r.data?.access_token) {
      const prev = storage.getUser()
      storage.saveSession({ ...prev, ...r.data })
      return api<T>(method, path, body, false)
    }
    storage.clear()
    window.location.href = '/console/login'
    throw new Error('登录已过期，请重新登录')
  }
  if (status === 401) {
    storage.clear()
    window.location.href = '/console/login'
    throw new Error(data.error || '请先登录')
  }
  if (!resOk(status)) throw new Error(data.error || data.message || `请求失败（${status}）`)
  if (data?.error) throw new Error(data.error)
  return data as T
}

function resOk(status: number) {
  return status >= 200 && status < 300
}
