import dayjs from 'dayjs'

export const ROLE_LABELS: Record<string, string> = {
  owner: '老板',
  leader: '队长',
  member: '组员/导游'
}

export const ORDER_STATUS: Record<string, { label: string; color: string }> = {
  pending_payment: { label: '待支付', color: 'gold' },
  paid_unassigned: { label: '待派单', color: 'orange' },
  assigned_team: { label: '待队长接单', color: 'geekblue' },
  assigned_guide: { label: '待导游确认', color: 'cyan' },
  in_service: { label: '服务中', color: 'processing' },
  completed: { label: '已完成', color: 'success' },
  cancelled: { label: '已取消', color: 'default' }
}

export const EVENT_LABELS: Record<string, string> = {
  created: '创建订单',
  paid: '支付成功',
  cancelled: '取消订单',
  assigned_team: '派单给团队',
  team_accepted: '队长接单',
  assigned_guide: '指派导游',
  guide_confirmed: '开始接待服务',
  completed: '服务完成'
}

export const yuan = (cents = 0) =>
  '¥' + (cents / 100).toLocaleString('zh-CN', { minimumFractionDigits: 2 })

export const fmtDate = (v?: string | null) => (v ? dayjs(v).format('YYYY-MM-DD') : '-')
export const fmtTime = (v?: string | null) => (v ? dayjs(v).format('YYYY-MM-DD HH:mm') : '-')
