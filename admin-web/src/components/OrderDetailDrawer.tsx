import { useEffect, useState } from 'react'
import { Drawer, Descriptions, Tag, Timeline, Button, Space, App } from 'antd'
import { api } from '../api'
import { EVENT_LABELS, ORDER_STATUS, yuan, fmtDate, fmtTime } from '../constants'
import { Order } from '../types'

interface Props {
  orderId: string | null
  onClose: () => void
  renderActions?: (order: Order) => React.ReactNode
}

export default function OrderDetailDrawer({ orderId, onClose, renderActions }: Props) {
  const [order, setOrder] = useState<Order | null>(null)
  const [loading, setLoading] = useState(false)
  const { message } = App.useApp()

  useEffect(() => {
    if (!orderId) {
      setOrder(null)
      return
    }
    setLoading(true)
    api<Order>('GET', `/api/orders/${orderId}`)
      .then(setOrder)
      .catch((e) => message.error(e.message))
      .finally(() => setLoading(false))
  }, [orderId])

  const st = order ? ORDER_STATUS[order.status] : null

  return (
    <Drawer title={order ? `订单详情 · ${st?.label}` : '订单详情'} width={560} open={!!orderId} onClose={onClose} loading={loading}>
      {order && (
        <>
          <Descriptions column={1} size='small' bordered items={[
            { key: 'no', label: '订单编号', children: order.orderNo },
            { key: 'prod', label: '产品', children: `${order.product?.title}（${order.product?.days} 天）` },
            { key: 'brand', label: '所属品牌', children: order.tenant?.name },
            { key: 'team', label: '地接团队', children: order.team?.name || '未分配' },
            { key: 'guide', label: '接待导游', children: order.guide?.nickname || '未指派' },
            { key: 'travel', label: '出行信息', children: `${fmtDate(order.travelDate)} · ${order.peopleCount} 人` },
            { key: 'contact', label: '联系人', children: `${order.contactName} ${order.contactPhone}` },
            ...(order.remark ? [{ key: 'remark', label: '备注', children: order.remark }] : []),
            { key: 'amount', label: '订单金额', children: <b style={{ color: '#EF4444' }}>{yuan(order.amountCents)}</b> },
            { key: 'pay', label: '支付时间', children: order.paidAt ? `${fmtTime(order.paidAt)}（模拟支付）` : '待支付' }
          ]} />
          {renderActions && (
            <Space wrap style={{ marginTop: 16 }}>
              {renderActions(order)}
            </Space>
          )}
          <h4 style={{ margin: '24px 0 16px' }}>订单进度</h4>
          <Timeline
            items={(order.events || []).map((e) => ({
              color: 'green',
              children: (
                <div>
                  <div style={{ fontWeight: 600 }}>{EVENT_LABELS[e.action] || e.action}</div>
                  {e.note && <div style={{ color: '#475569', fontSize: 13 }}>{e.note}</div>}
                  <div style={{ color: '#94A3B8', fontSize: 12 }}>{fmtTime(e.createdAt)} · {e.actor?.nickname || '系统'}</div>
                </div>
              )
            }))}
          />
        </>
      )}
    </Drawer>
  )
}
