import { useEffect, useState } from 'react'
import { App, Button, Card, Input, List, Modal, Space, Tag, Upload } from 'antd'
import { PictureOutlined, UploadOutlined } from '@ant-design/icons'
import { api, storage } from '../api'
import ContentImage from './ContentImage'

export default function ImagePicker({ value, onChange, label = '选择图片' }: { value?: string; onChange?: (value: string) => void; label?: string }) {
  const [open, setOpen] = useState(false)
  const [keys, setKeys] = useState<string[]>([])
  const [query, setQuery] = useState('')
  const { message } = App.useApp()
  const load = async () => setKeys(await api<string[]>('GET', '/api/admin/images'))
  useEffect(() => { if (open) load().catch((e) => message.error(e.message)) }, [open])
  const upload = async (file: File) => {
    const form = new FormData()
    form.append('file', file)
    const res = await fetch('/api/admin/images', { method: 'POST', headers: { authorization: `Bearer ${storage.getToken()}` }, body: form })
    const body = await res.json()
    if (!res.ok) throw new Error(body.error || body.message || '上传失败')
    onChange?.(body.key)
    await load()
    message.success('图片已上传并选中')
    return false
  }
  const filtered = keys.filter((item) => item.includes(query.trim().toLowerCase()))
  return <><Space><ContentImage imageKey={value} size={40} /><Button icon={<PictureOutlined />} onClick={() => setOpen(true)}>{value ? '更换图片' : label}</Button></Space><Modal title='选择内容图片' open={open} onCancel={() => setOpen(false)} footer={null} width={760}><Space direction='vertical' style={{ width: '100%' }}><Space.Compact style={{ width: '100%' }}><Input placeholder='搜索图片键名' value={query} onChange={(event) => setQuery(event.target.value)} /><Upload showUploadList={false} beforeUpload={upload} accept='image/*'><Button icon={<UploadOutlined />}>上传并使用</Button></Upload></Space.Compact><List grid={{ gutter: 12, column: 5 }} dataSource={filtered} locale={{ emptyText: '暂无图片' }} renderItem={(item) => <List.Item><Card hoverable size='small' onClick={() => { onChange?.(item); setOpen(false) }}><ContentImage imageKey={item} size={100} /><Tag style={{ marginTop: 8, maxWidth: 100, overflow: 'hidden' }}>{item}</Tag></Card></List.Item>} /></Space></Modal></>
}
