import { useEffect, useState } from 'react'
import { App, Button, Card, Input, Modal, Select, Space, Table, Tag, Typography } from 'antd'
import { DiffOutlined, RollbackOutlined } from '@ant-design/icons'
import { api } from '../../api'
import { useContentBundle } from '../../hooks/useContentBundle'

const names: Record<string, string> = { regions: '大区', destinations: '目的地', routes: '行程', notes: '笔记', groupProducts: '轻奢小团', home: '首页运营', site: '站点配置' }

export default function ContentReleasesPage() {
  const [items, setItems] = useState<any[]>([])
  const [from, setFrom] = useState<string>()
  const [to, setTo] = useState<string>()
  const [diff, setDiff] = useState<any[]>([])
  const [trash, setTrash] = useState<any[]>([])
  const [publishAt, setPublishAt] = useState('')
  const { rollback } = useContentBundle()
  const { message } = App.useApp()
  const load = async () => { const [releases, deleted] = await Promise.all([api<any[]>('GET', '/api/admin/releases'), api<any[]>('GET', '/api/admin/trash')]); setItems(releases); setTrash(deleted) }
  useEffect(() => { load().catch((e) => message.error(e.message)) }, [])
  const schedule = async () => { if (!publishAt) return; await api('POST', '/api/admin/schedule-publish', { publish_at: new Date(publishAt).toISOString(), note: '定时发布' }); await load(); message.success('已创建定时发布任务') }
  const restoreTrash = async (id: string) => { await api('POST', `/api/admin/trash/${id}/restore`); await load(); message.success('已恢复到草稿') }
  const restore = (item: any) => Modal.confirm({ title: `回滚到第 ${item.version} 版？`, content: '当前线上版本会保留为历史版本，回滚操作可再次审计。', onOk: async () => { await rollback(item.id); await load(); message.success('已回滚') } })
  const compare = async () => {
    if (!from || !to) return
    const [a, b] = await Promise.all([api<any>('GET', `/api/admin/releases/${from}`), api<any>('GET', `/api/admin/releases/${to}`)])
    const left = a.snapshot || {}; const right = b.snapshot || {}
    setDiff(Object.keys(names).filter((key) => JSON.stringify(left[key]) !== JSON.stringify(right[key])).map((key) => ({ key, name: names[key], before: summarize(left[key]), after: summarize(right[key]) })))
  }
  return <Space direction='vertical' style={{ width: '100%' }} size='middle'>
    <Card title='发布版本与回滚' extra={<Button onClick={load}>刷新版本列表</Button>}>
      <Table rowKey='id' dataSource={items} columns={[{ title: '版本', dataIndex: 'version', render: (value) => <Tag color='blue'>v{value}</Tag> }, { title: '状态', dataIndex: 'status' }, { title: '备注', dataIndex: 'note' }, { title: '发布时间', dataIndex: 'publishedAt', render: (value) => value ? new Date(value).toLocaleString() : '-' }, { title: '计划时间', dataIndex: 'scheduledAt', render: (value) => value ? new Date(value).toLocaleString() : '-' }, { title: '操作', render: (_: any, item: any) => <Button icon={<RollbackOutlined />} onClick={() => restore(item)}>回滚到此版本</Button> }]} />
    </Card>
    <Card title='定时发布'><Space><Input type='datetime-local' value={publishAt} onChange={(event) => setPublishAt(event.target.value)} /><Button type='primary' onClick={schedule} disabled={!publishAt}>安排发布</Button></Space><Typography.Paragraph type='secondary'>定时发布会使用当前已保存的草稿内容，到时间后自动切换为线上版本。</Typography.Paragraph></Card>
    <Card title='版本差异对比'><Space wrap><Select placeholder='基准版本' value={from} onChange={setFrom} options={items.map((item) => ({ value: item.id, label: `v${item.version}` }))} /><span>对比</span><Select placeholder='目标版本' value={to} onChange={setTo} options={items.map((item) => ({ value: item.id, label: `v${item.version}` }))} /><Button icon={<DiffOutlined />} type='primary' onClick={compare} disabled={!from || !to}>查看差异</Button></Space>{diff.length ? <Table style={{ marginTop: 16 }} rowKey='key' pagination={false} dataSource={diff} columns={[{ title: '模块', dataIndex: 'name' }, { title: '变更前', dataIndex: 'before' }, { title: '变更后', dataIndex: 'after' }]} /> : <Typography.Paragraph type='secondary' style={{ marginTop: 16 }}>选择两个版本后查看修改了哪些模块。</Typography.Paragraph>}</Card>
    <Card title='回收站'><Table rowKey='id' dataSource={trash} pagination={{ pageSize: 5 }} columns={[{ title: '内容类型', dataIndex: 'file' }, { title: '原 ID', dataIndex: 'itemId' }, { title: '删除时间', dataIndex: 'deletedAt', render: (value) => new Date(value).toLocaleString() }, { title: '操作', render: (_: any, item: any) => <Button onClick={() => restoreTrash(item.id)}>恢复到草稿</Button> }]} /></Card>
  </Space>
}

function summarize(value: any) {
  if (Array.isArray(value)) return `${value.length} 条记录`
  if (value && typeof value === 'object') return `${Object.keys(value).length} 个配置项`
  return value ? String(value).slice(0, 80) : '空'
}
