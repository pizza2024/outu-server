export type MemberRole = 'owner' | 'leader' | 'member'

export interface Membership {
  tenant_id: string
  tenant_name: string
  brand_color: string
  team_id: string | null
  team_name: string
  role: MemberRole
}

export interface Session {
  openid: string
  user_id: string
  phone: string
  nickname: string
  avatar: string
  is_platform_admin: boolean
  must_change_password: boolean
  memberships: Membership[]
  access_token: string
  refresh_token: string
  expires_in: number
}

export interface Brand {
  id: string
  name: string
  slug: string
  logo: string
  brandColor: string
  slogan: string
  description: string
  contactWechat: string
  contactPhone: string
  status: string
  subscriptions?: Subscription[]
}

export interface Plan {
  id: string
  code: string
  name: string
  durationDays: number
  maxTeams: number
  maxMembers: number
  priceCents: number
}

export interface Subscription {
  id: string
  amountCents: number
  startsAt: string
  expiresAt: string
  status: string
  plan?: Plan
}

export interface Team {
  id: string
  tenantId: string
  name: string
  leaderId?: string | null
  leader?: User | null
  serviceCities: string[]
  status: string
  member_count?: number
}

export interface User {
  id: string
  phone: string
  nickname: string
  avatar: string
}

export interface Member {
  id: string
  tenantId: string
  teamId?: string | null
  userId: string
  role: MemberRole
  status: string
  user: User & { mustChangePassword?: boolean }
  team?: { id: string; name: string } | null
}

export interface DayPlan {
  day: number
  title: string
  text: string
}

export interface Product {
  id: string
  tenantId: string
  teamId?: string | null
  title: string
  cover: string
  days: number
  priceCents: number
  locationLabel: string
  serviceCities: string[]
  highlights: string[]
  includes: string[]
  excludes: string[]
  dayPlans: DayPlan[]
  status: string
  team?: { id: string; name: string } | null
}

export interface OrderEvent {
  id: string
  action: string
  note: string
  createdAt: string
  actor?: { nickname: string } | null
}

export interface Order {
  id: string
  orderNo: string
  tenantId: string
  touristId: string
  teamId?: string | null
  guideId?: string | null
  travelDate: string
  peopleCount: number
  contactName: string
  contactPhone: string
  amountCents: number
  status: string
  remark: string
  paidAt?: string | null
  createdAt: string
  product?: { id: string; title: string; days: number; locationLabel: string }
  tenant?: { id: string; name: string }
  team?: { id: string; name: string } | null
  guide?: User | null
  tourist?: User
  events?: OrderEvent[]
}

export interface PlatformTenant {
  id: string
  name: string
  slug: string
  status: string
  _count: { teams: number; memberships: number; products: number; orders: number }
  subscriptions: Subscription[]
}
