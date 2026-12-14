import { useCallback, useEffect, useState } from 'react'
import { App } from 'antd'
import { api } from '../api'

export interface ContentBundle {
  regions: any[]
  destinations: any[]
  routes: any[]
  notes: any[]
  groupProducts: any[]
  site: any
  home: any
}

export function useContentBundle() {
  const [bundle, setBundle] = useState<ContentBundle | null>(null)
  const [loading, setLoading] = useState(true)
  const { message } = App.useApp()

  const reload = useCallback(async () => {
    setLoading(true)
    try {
      const data = await api<ContentBundle>('GET', '/api/admin/content')
      setBundle(data)
    } catch (e: any) {
      message.error(e.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { reload() }, [reload])

  const saveFile = useCallback(async (file: string, data: any) => {
    await api('PUT', `/api/admin/content/${file}`, { data })
    await reload()
  }, [reload])

  const publish = useCallback(async (note = '') => {
    await api('POST', '/api/admin/publish', { note })
    await reload()
  }, [reload])

  const releases = useCallback(() => api<any[]>('GET', '/api/admin/releases'), [])
  const rollback = useCallback(async (id: string) => {
    await api('POST', `/api/admin/rollback/${id}`)
    await reload()
  }, [reload])

  return { bundle, setBundle, loading, reload, saveFile, publish, releases, rollback }
}
