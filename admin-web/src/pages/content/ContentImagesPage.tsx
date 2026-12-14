import { useEffect, useState } from 'react'
import { App, Button, Card, Input, List, Space, Tag, Upload } from 'antd'
import { InboxOutlined, ReloadOutlined, UploadOutlined } from '@ant-design/icons'
import { api, storage } from '../../api'
import ContentImage from '../../components/ContentImage'

export default function ContentImagesPage() {
  const { message } = App.useApp()
  const [keys, setKeys] = useState<string[]>([])
  const [key, setKey] = useState('')
  const [uploading, setUploading] = useState(false)
  const reload = async () => {
    try { setKeys(await api<string[]>('GET', '/api/admin/images')) } catch (e: any) { message.error(e.message) }
  }
  useEffect(() => { reload() }, [])

  const upload = async (file: File) => {
    if (!key.trim()) { message.warning('请先填写图片键名'); return false }
    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', new File([file], `${key.trim()}.webp`, { type: file.type || 'image/webp' }))
      const response = await fetch('/api/admin/images', { method: 'POST', headers: { authorization: `Bearer ${storage.getToken()}` }, body: form })
      if (!response.ok) {
        const body = await response.json().catch(() => ({}))
        throw new Error(body.message || body.error || '上传失败')
      }
      message.success('图片已上传')
      setKey('')
      await reload()
    } catch (e: any) { message.error(e.message) } finally { setUploading(false) }
    return false
  }

  return <Card title='图片库' extra={<Button icon={<ReloadOutlined />} onClick={reload}>刷新</Button>}>
    <Space direction='vertical' style={{ width: '100%' }} size='large'>
      <Space.Compact style={{ width: '100%' }}>
        <Input value={key} onChange={(event) => setKey(event.target.value)} placeholder='图片键名，例如 route-singapore-cover' />
        <Upload showUploadList={false} beforeUpload={upload} accept='image/*'><Button loading={uploading} icon={<UploadOutlined />}>选择图片上传</Button></Upload>
      </Space.Compact>
      <div style={{ color: '#64748B' }}>上传后内容字段只保存图片键名。系统会限制单张图片不超过 8 MB，支持 JPG、PNG、WEBP 等常见格式。</div>
      <List grid={{ gutter: 16, xs: 2, sm: 3, md: 5, lg: 6 }} dataSource={keys} locale={{ emptyText: <><InboxOutlined /> 暂无图片</> }} renderItem={(item) => <List.Item><Card size='small' cover={<div style={{ height: 120, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><ContentImage imageKey={item} size={112} /></div>}><Space direction='vertical' size={4}><Tag>{item}</Tag></Space></Card></List.Item>} />
    </Space>
  </Card>
}
