import { useEffect, useState } from 'react'
import { Alert, App, Button, Modal, Space, Tag, Typography } from 'antd'
import { CloudUploadOutlined, HistoryOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { useContentBundle } from '../hooks/useContentBundle'

export default function ContentStatusBar({ dirty = false }: { dirty?: boolean }) {
  const { releases, publish } = useContentBundle()
  const { message } = App.useApp()
  const navigate = useNavigate()
  const [latest, setLatest] = useState<any>(null)
  const [publishing, setPublishing] = useState(false)
  useEffect(() => { releases().then((items) => setLatest(items[0])).catch(() => {}) }, [releases])
  const submit = () => Modal.confirm({ title: '发布当前全部草稿？', content: '发布后游客端立即读取新版本，发布前请确认内容和图片均已检查。', okText: '确认发布', cancelText: '继续编辑', onOk: async () => { setPublishing(true); try { await publish('运营后台发布'); message.success('已发布线上版本'); const items = await releases(); setLatest(items[0]) } catch (e: any) { message.error(e.message) } finally { setPublishing(false) } } })
  return <Alert type={dirty ? 'warning' : 'info'} showIcon message={<Space wrap><Typography.Text strong>{dirty ? '有未保存修改' : '当前内容已保存'}</Typography.Text>{latest && <Tag color='blue'>线上 v{latest.version}</Tag>}<Button size='small' loading={publishing} icon={<CloudUploadOutlined />} onClick={submit}>发布线上版本</Button><Button size='small' icon={<HistoryOutlined />} onClick={() => navigate('/content/releases')}>版本与回滚</Button></Space>} description={dirty ? '请先保存草稿，再发布线上版本。游客端不会读取未发布内容。' : '修改内容后会先保存为草稿，确认无误后再发布。'} />
}
