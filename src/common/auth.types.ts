export type MemberRole = 'owner' | 'leader' | 'member'

export interface AuthUser {
  id: string
  phone: string | null
  nickname: string
  avatar: string
  isPlatformAdmin: boolean
  status: string
}

export interface TenantMembership {
  tenantId: string
  teamId: string | null
  role: MemberRole
  userId: string
}

export const ORDER_STATUS_LABELS: Record<string, string> = {
  pending_payment: '待支付',
  paid_unassigned: '待派单',
  assigned_team: '待队长接单',
  assigned_guide: '待导游确认',
  in_service: '服务中',
  completed: '已完成',
  cancelled: '已取消'
}

export const ORDER_ACTION_LABELS: Record<string, string> = {
  created: '创建订单',
  paid: '支付成功（模拟）',
  cancelled: '取消订单',
  assigned_team: '派单给团队',
  team_accepted: '队长接单',
  assigned_guide: '指派导游',
  guide_confirmed: '导游确认开始服务',
  completed: '服务完成'
}
