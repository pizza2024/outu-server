import { useEffect, useState } from 'react'
import { Form } from 'antd'
import type { NamePath } from 'antd/es/form/interface'
import { PictureOutlined } from '@ant-design/icons'
import { storage } from '../api'
import ImagePicker from './ImagePicker'

const cache = new Map<string, string>()

export function useContentImageSrc(key?: string): string {
  const [src, setSrc] = useState('')
  useEffect(() => {
    if (!key) {
      setSrc('')
      return
    }
    if (/^https?:\/\//.test(key)) {
      setSrc(key)
      return
    }
    const cached = cache.get(key)
    if (cached) {
      setSrc(cached)
      return
    }
    let alive = true
    fetch(`/api/admin/img/${encodeURIComponent(key)}`, {
      headers: { authorization: `Bearer ${storage.getToken()}` }
    })
      .then((r) => (r.ok ? r.blob() : Promise.reject()))
      .then((blob) => {
        const url = URL.createObjectURL(blob)
        cache.set(key, url)
        if (alive) setSrc(url)
      })
      .catch(() => setSrc(''))
    return () => { alive = false }
  }, [key])
  return src
}

export default function ContentImage({ imageKey, size = 56 }: { imageKey?: string; size?: number }) {
  const src = useContentImageSrc(imageKey)
  return (
    <div
      style={{
        width: size, height: size, borderRadius: 8, background: '#F1F5F9', overflow: 'hidden',
        display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#94A3B8', flexShrink: 0, fontSize: 12
      }}
    >
      {src ? <img src={src} alt={imageKey} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <PictureOutlined />}
    </div>
  )
}

export function ImageKeyField({ name, label }: { name: NamePath; label: string; placeholder?: string }) {
  return <Form.Item label={label} name={name}><ImagePicker /></Form.Item>
}
