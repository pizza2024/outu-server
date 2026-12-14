import { useEffect, useState } from 'react'
import { Row, Col, Card, Statistic, Table, Tag, Space, App } from 'antd'
import { BankOutlined, UserOutlined, ProfileOutlined, PayCircleOutlined } from '@ant-design/icons'
import { api } from '../api'
import { yuan, fmtDate, ORDER_STATUS } from '../constants'
import { Order } from '../types'
import OrderDetailDrawer from '../components/OrderDetailDrawer'

export default function PlatformOverview() {
  const [ov, setOv] = useState({ tenants: 0, users: 0, orders: 0, gmv_cents: 0 })
  const [orders, setOrders] = useState<Order[]>([])
  const [detailId, setDetailId] = useState<string | null>(null)
  const { message } = App.useApp()

  useEffect(() => {
    Promise.all([api<typeof ov>('GET', '/api/platform/overview'), api<Order[]>('GET', '/api/platform/orders')])
      .then(([o, list]) => { setOv(o); setOrders(list) })
      .catch((e) => message.error(e.message))
  }, [])

  return (
    <Space direction='vertical' size={20} style={{ width: '100%' }}>
      <Row gutter={16}>
        <Col span={6}><Card><Statistic title='入驻老板品牌' value={ov.tenants} prefix={<BankOutlined />} /></Card></Col>
        <Col span={6}><Card><Statistic title='平台用户数' value={ov.users} prefix={<UserOutlined />} /></Card></Col>
        <Col span={6}><Card><Statistic title='累计订单' value={ov.orders} prefix={<ProfileOutlined />} /></Card></Col>
        <Col span={6}><Card><Statistic title='累计交易额（GMV）' value={ov.gmv_cents / 100} precision={2} prefix={<PayCircleOutlined />} /></Card></Col>
      </Row>
      <Card title='最新订单'>
        <Table<Order>
          rowKey='id'
          dataSource={orders.slice(0, 10)}
          pagination={false}
          onRow={(o) => ({ onClick: () => setDetailId(o.id), style: { cursor: 'pointer' } })}
          columns={[
            { title: '产品', dataIndex: ['product', 'title'], ellipsis: true },
            { title: '所属品牌', dataIndex: ['tenant', 'name'] },
            { title: '游客', render: (_, o) => o.tourist?.nickname },
            { title: '出行日期', render: (_, o) => fmtDate(o.travelDate) },
            { title: '金额', render: (_, o) => yuan(o.amountCents) },
            { title: '状态', render: (_, o) => <Tag color={ORDER_STATUS[o.status]?.color}>{ORDER_STATUS[o.status]?.label}</Tag> }
          ]}
        />
      </Card>
      <OrderDetailDrawer orderId={detailId} onClose={() => setDetailId(null)} />
    </Space>
  )
}
