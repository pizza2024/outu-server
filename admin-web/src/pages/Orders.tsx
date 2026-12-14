import { useCallback, useEffect, useState } from 'react'
import { Card, Table, Tag, Button, Select, Space, Modal, Form, App } from 'antd'
import { ReloadOutlined, EyeOutlined } from '@ant-design/icons'
import { useAuth } from '../store'
import { api } from '../api'
import { ORDER_STATUS, yuan, fmtDate } from '../constants'
import { Order, Team } from '../types'
import OrderDetailDrawer from '../components/OrderDetailDrawer'

interface GuideOption {
  userId: string
  user: { id: string; nickname: string; phone: string }
  team?: { id: string; name: string }
}

export default function Orders({ platform = false }: { platform?: boolean }) {
  const { role } = useAuth()
  const { message } = App.useApp()
  const [orders, setOrders] = useState<Order[]>([])
  const [teams, setTeams] = useState<Team[]>([])
  const [guides, setGuides] = useState<GuideOption[]>([])
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)
  const [detailId, setDetailId] = useState<string | null>(null)
  const [assignTarget, setAssignTarget] = useState<{ order: Order; type: 'team' | 'guide' } | null>(null)
  const [form] = Form.useForm()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      if (platform) {
        const list = await api<Order[]>('GET', '/api/platform/orders')
        setOrders(list)
      } else {
        const [list, teamList, guideList] = await Promise.all([
          api<Order[]>('GET', `/api/workbench/orders${status ? `?status=${status}` : ''}`),
          role !== 'member' ? api<Team[]>('GET', '/api/tenant/teams') : Promise.resolve([]),
          role !== 'member' ? api<GuideOption[]>('GET', '/api/workbench/guides') : Promise.resolve([])
        ])
        setOrders(list)
        setTeams(teamList)
        setGuides(guideList)
      }
    } catch (e: any) {
      message.error(e.message)
    } finally {
      setLoading(false)
    }
  }, [platform, role, status])

  useEffect(() => {
    load()
  }, [load])

  const submitAssign = async () => {
    if (!assignTarget) return
    const values = await form.validateFields()
    try {
      if (assignTarget.type === 'team') {
        await api('POST', `/api/workbench/orders/${assignTarget.order.id}/assign-team`, { team_id: values.target_id })
        message.success('已派单给团队')
      } else {
        await api('POST', `/api/workbench/orders/${assignTarget.order.id}/assign-guide`, { guide_id: values.target_id })
        message.success('已指派导游')
      }
      setAssignTarget(null)
      form.resetFields()
      load()
    } catch (e: any) {
      message.error(e.message)
    }
  }

  const runAction = async (order: Order, action: 'accept' | 'confirm' | 'complete') => {
    try {
      await api('POST', `/api/workbench/orders/${order.id}/${action}`, {})
      message.success(action === 'accept' ? '已确认接团，请指派导游' : action === 'confirm' ? '已开始接待服务' : '订单已完成')
      setDetailId(null)
      load()
    } catch (e: any) {
      message.error(e.message)
    }
  }

  const actionButtons = (o: Order) => {
    if (platform) return null
    const btns: React.ReactNode[] = []
    if (role === 'owner' && ['paid_unassigned', 'assigned_team'].includes(o.status)) {
      btns.push(<Button key='t' size='small' type='link' onClick={() => setAssignTarget({ order: o, type: 'team' })}>派单团队</Button>)
    }
    if (role === 'leader' && o.status === 'assigned_team') {
      btns.push(<Button key='acc' size='small' type='link' onClick={() => runAction(o, 'accept')}>接团</Button>)
    }
    if (['owner', 'leader'].includes(role || '') && ['assigned_team', 'assigned_guide'].includes(o.status)) {
      btns.push(<Button key='g' size='small' type='link' onClick={() => setAssignTarget({ order: o, type: 'guide' })}>{o.status === 'assigned_guide' ? '改派导游' : '指派导游'}</Button>)
    }
    if (o.status === 'assigned_guide') {
      btns.push(<Button key='c' size='small' type='link' onClick={() => runAction(o, 'confirm')}>开始服务</Button>)
    }
    if (o.status === 'in_service') {
      btns.push(
        <Button key='done' size='small' type='link' onClick={() => Modal.confirm({ title: '确认行程服务已完成？', onOk: () => runAction(o, 'complete') })}>
          完成服务
        </Button>
      )
    }
    return btns
  }

  return (
    <Card
      title={platform ? '全平台订单（近 100 条）' : role === 'member' ? '我的接待任务' : role === 'leader' ? '本队订单' : '订单管理 / 派单'}
      extra={
        <Space>
          {!platform && (
            <Select
              allowClear
              placeholder='全部状态'
              style={{ width: 150 }}
              value={status || undefined}
              onChange={(v) => setStatus(v || '')}
              options={Object.entries(ORDER_STATUS)
                .filter(([k]) => !['pending_payment', 'cancelled'].includes(k))
                .map(([value, v]) => ({ value, label: v.label }))}
            />
          )}
          <Button icon={<ReloadOutlined />} onClick={load}>刷新</Button>
        </Space>
      }
    >
      <Table<Order>
        rowKey='id'
        loading={loading}
        dataSource={orders}
        scroll={{ x: 960 }}
        pagination={{ pageSize: 10, showTotal: (t) => `共 ${t} 笔订单` }}
        columns={[
          {
            title: '订单号 / 产品',
            width: 210,
            render: (_, o) => (
              <div>
                <div style={{ fontWeight: 600 }} className='order-prod-title'>{o.product?.title}</div>
                <div style={{ color: '#94A3B8', fontSize: 12 }}>{o.orderNo}</div>
              </div>
            )
          },
          ...(platform ? [{ title: '所属品牌', dataIndex: ['tenant', 'name'], width: 140, ellipsis: true }] : []),
          {
            title: '游客 / 联系人',
            width: 130,
            render: (_, o) => (
              <div>
                <div>{o.tourist?.nickname || o.contactName}</div>
                <div style={{ color: '#94A3B8', fontSize: 12 }}>{o.contactPhone}</div>
              </div>
            )
          },
          { title: '出行日期', width: 100, render: (_, o) => <div>{fmtDate(o.travelDate)}<div style={{ color: '#94A3B8', fontSize: 12 }}>{o.peopleCount} 人</div></div> },
          ...(!platform ? [{
            title: '团队 / 导游',
            width: 120,
            render: (_: unknown, o: Order) => <div>{o.team?.name || <Tag>待派单</Tag>}<div style={{ color: '#94A3B8', fontSize: 12 }}>{o.guide ? `导游：${o.guide.nickname}` : '未指派导游'}</div></div>
          }] : []),
          { title: '金额', width: 100, render: (_, o) => <b>{yuan(o.amountCents)}</b> },
          {
            title: '状态',
            width: 95,
            render: (_, o) => <Tag color={ORDER_STATUS[o.status]?.color}>{ORDER_STATUS[o.status]?.label || o.status}</Tag>
          },
          {
            title: '操作',
            fixed: 'right',
            width: 200,
            render: (_, o) => (
              <Space size={0} wrap>
                <Button size='small' type='link' icon={<EyeOutlined />} onClick={() => setDetailId(o.id)}>详情</Button>
                {actionButtons(o)}
              </Space>
            )
          }
        ]}
      />

      <OrderDetailDrawer orderId={detailId} onClose={() => setDetailId(null)} renderActions={actionButtons} />

      <Modal
        title={assignTarget?.type === 'team' ? '派单给地接团队' : '指派接待导游'}
        open={!!assignTarget}
        onOk={submitAssign}
        onCancel={() => setAssignTarget(null)}
        destroyOnClose
      >
        <Form form={form} layout='vertical'>
          <Form.Item name='target_id' label={assignTarget?.type === 'team' ? '选择团队' : '选择本队导游 / 队长'} rules={[{ required: true, message: '请选择' }]}>
            <Select
              options={
                assignTarget?.type === 'team'
                  ? teams.filter((t) => t.status === 'active').map((t) => ({ value: t.id, label: `${t.name}（队长：${t.leader?.nickname || '未设置'}）` }))
                  : guides.map((g) => ({ value: g.userId, label: `${g.user.nickname}（${g.team?.name || ''}）` }))
              }
            />
          </Form.Item>
        </Form>
      </Modal>
    </Card>
  )
}
