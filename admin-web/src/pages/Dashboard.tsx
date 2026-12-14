import { useEffect, useState } from 'react'
import { Row, Col, Card, Statistic, Alert, Table, Tag, Button, Space, App } from 'antd'
import { TeamOutlined, UserOutlined, ProductOutlined, PayCircleOutlined } from '@ant-design/icons'
import { useNavigate } from 'react-router-dom'
import { api } from '../api'
import { yuan, fmtDate, ORDER_STATUS } from '../constants'
import { Brand, Member, Order, Product, Team } from '../types'

export default function Dashboard() {
  const [teams, setTeams] = useState<Team[]>([])
  const [members, setMembers] = useState<Member[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [orders, setOrders] = useState<Order[]>([])
  const [brand, setBrand] = useState<Brand | null>(null)
  const navigate = useNavigate()
  const { message } = App.useApp()

  useEffect(() => {
    Promise.all([
      api<Team[]>('GET', '/api/tenant/teams'),
      api<Member[]>('GET', '/api/tenant/members'),
      api<Product[]>('GET', '/api/tenant/products'),
      api<Order[]>('GET', '/api/workbench/orders'),
      api<Brand>('GET', '/api/tenant/brand')
    ]).then(([t, m, p, o, b]) => {
      setTeams(t); setMembers(m); setProducts(p); setOrders(o); setBrand(b)
    }).catch((e) => message.error(e.message))
  }, [])

  const active = orders.filter((o) => !['pending_payment', 'cancelled'].includes(o.status))
  const gmv = active.reduce((s, o) => s + o.amountCents, 0)
  const pendingAssign = orders.filter((o) => o.status === 'paid_unassigned').length
  const sub = brand?.subscriptions?.[0]

  return (
    <Space direction='vertical' size={20} style={{ width: '100%' }}>
      <Row gutter={16}>
        <Col span={6}><Card><Statistic title='地接团队' value={teams.length} prefix={<TeamOutlined />} /></Card></Col>
        <Col span={6}><Card><Statistic title='团队成员' value={members.length} prefix={<UserOutlined />} /></Card></Col>
        <Col span={6}><Card><Statistic title='地接产品' value={products.length} prefix={<ProductOutlined />} /></Card></Col>
        <Col span={6}><Card><Statistic title='有效订单交易额' value={gmv / 100} precision={2} prefix={<PayCircleOutlined />} suffix={`（${active.length} 单）`} /></Card></Col>
      </Row>
      <Alert
        type='info'
        showIcon
        message={`当前套餐：${sub ? `${sub.plan?.name}（${fmtDate(sub.expiresAt)} 到期）` : '未开通'}`}
        description={`待派单订单 ${pendingAssign} 笔 · 服务中订单 ${orders.filter((o) => o.status === 'in_service').length} 笔`}
        action={<Button size='small' type='primary' onClick={() => navigate('/orders')}>去派单 →</Button>}
      />
      <Card title='最新订单'>
        <Table<Order>
          rowKey='id'
          dataSource={orders.slice(0, 8)}
          pagination={false}
          columns={[
            { title: '产品', dataIndex: ['product', 'title'], ellipsis: true },
            { title: '游客', render: (_, o) => o.tourist?.nickname },
            { title: '出行日期', render: (_, o) => `${fmtDate(o.travelDate)}（${o.peopleCount} 人）` },
            { title: '金额', render: (_, o) => yuan(o.amountCents) },
            { title: '状态', render: (_, o) => <Tag color={ORDER_STATUS[o.status]?.color}>{ORDER_STATUS[o.status]?.label}</Tag> }
          ]}
        />
      </Card>
    </Space>
  )
}
