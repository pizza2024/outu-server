import { createContext, useContext, useEffect, useMemo, useState, ReactNode } from 'react'
import { api, storage } from './api'
import { MemberRole, Membership, Session } from './types'

interface AuthContextValue {
  session: Session | null
  tenantId: string
  activeMembership: Membership | null
  role: MemberRole | null
  ready: boolean
  login: (phone: string, password: string) => Promise<Session>
  logout: () => void
  switchTenant: (id: string) => void
  refreshMe: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue>(null as unknown as AuthContextValue)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(storage.getUser())
  const [tenantId, setTenantId] = useState(storage.getTenant())
  const [ready, setReady] = useState(!storage.getToken())

  const syncTenant = (s: Session | null) => {
    const ms = s?.memberships || []
    const saved = storage.getTenant()
    const next = ms.some((m) => m.tenant_id === saved) ? saved : ms[0]?.tenant_id || ''
    if (next) storage.setTenant(next)
    setTenantId(next)
  }

  const refreshMe = async () => {
    const me = await api<Session>('GET', '/api/auth/me')
    const merged = { ...me, access_token: storage.getToken(), refresh_token: storage.getRefresh() }
    storage.saveSession(merged)
    setSession(merged)
    syncTenant(merged)
  }

  useEffect(() => {
    if (!storage.getToken()) return
    refreshMe()
      .catch(() => setSession(null))
      .finally(() => setReady(true))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const login = async (phone: string, password: string) => {
    const res = await api<Session>('POST', '/api/auth/password-login', { phone, password })
    storage.saveSession(res)
    setSession(res)
    syncTenant(res)
    return res
  }

  const logout = () => {
    storage.clear()
    setSession(null)
    setTenantId('')
    window.location.href = '/console/login'
  }

  const switchTenant = (id: string) => {
    storage.setTenant(id)
    setTenantId(id)
  }

  const activeMembership = useMemo(
    () => session?.memberships?.find((m) => m.tenant_id === tenantId) || session?.memberships?.[0] || null,
    [session, tenantId]
  )

  return (
    <AuthContext.Provider
      value={{
        session,
        tenantId,
        activeMembership,
        role: activeMembership?.role || null,
        ready,
        login,
        logout,
        switchTenant,
        refreshMe
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  return useContext(AuthContext)
}
