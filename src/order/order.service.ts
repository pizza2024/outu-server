import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common'
import { randomInt } from 'crypto'
import { ORDER_STATUS_LABELS, TenantMembership } from '../common/auth.types'
import { PrismaService } from '../prisma/prisma.service'

const ORDER_INCLUDE = {
  product: { select: { id: true, title: true, cover: true, days: true, priceCents: true, locationLabel: true } },
  tenant: { select: { id: true, name: true, slug: true, brandColor: true, contactWechat: true, contactPhone: true } },
  team: { select: { id: true, name: true } },
  guide: { select: { id: true, nickname: true, phone: true } }
} as const

@Injectable()
export class OrderService {
  constructor(private readonly prisma: PrismaService) {}

  private async addEvent(tx: any, orderId: string, actorId: string | null, action: string, note = '') {
    await tx.orderEvent.create({ data: { orderId, actorId, action, note } })
  }

  async createOrder(touristId: string, body: Record<string, any>) {
    const product = await this.prisma.product.findFirst({
      where: { id: body.product_id, status: 'published', tenant: { status: 'active' } }
    })
    if (!product) throw new BadRequestException({ error: '产品不存在或未上架' })
    if (!body.travel_date) throw new BadRequestException({ error: '请选择出行日期' })
    const travelDate = new Date(body.travel_date)
    if (Number.isNaN(travelDate.getTime())) throw new BadRequestException({ error: '出行日期格式不正确' })
    const peopleCount = Math.floor(Number(body.people_count) || 0)
    if (peopleCount < 1 || peopleCount > 50) throw new BadRequestException({ error: '出行人数需在 1-50 人之间' })
    const contactName = (body.contact_name || '').trim()
    const contactPhone = (body.contact_phone || '').trim()
    if (!contactName) throw new BadRequestException({ error: '请输入联系人姓名' })
    if (!/^1\d{10}$/.test(contactPhone)) throw new BadRequestException({ error: '请输入正确的联系人手机号' })

    const orderNo = `OT${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}${randomInt(1000, 9999)}`
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.create({
        data: {
          orderNo,
          tenantId: product.tenantId,
          touristId,
          productId: product.id,
          teamId: product.teamId,
          travelDate,
          peopleCount,
          contactName,
          contactPhone,
          amountCents: product.priceCents * peopleCount,
          remark: (body.remark || '').trim(),
          status: 'pending_payment'
        }
      })
      await this.addEvent(tx, order.id, touristId, 'created', `${peopleCount} 人出行`)
      return order
    })
  }

  /** 模拟微信支付成功（后续替换为微信支付 V3 异步回调，保持状态流转一致） */
  async mockPay(touristId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, touristId } })
    if (!order) throw new NotFoundException({ error: '订单不存在' })
    if (order.status !== 'pending_payment') throw new BadRequestException({ error: '当前状态无需支付' })
    const nextStatus = order.teamId ? 'assigned_team' : 'paid_unassigned'
    const result = await this.prisma.order.updateMany({
      where: { id: orderId, status: 'pending_payment' },
      data: { status: nextStatus, payChannel: 'mock', paidAt: new Date() }
    })
    if (result.count === 0) throw new BadRequestException({ error: '订单已支付或状态已变更' })
    await this.addEvent(
      this.prisma,
      orderId,
      touristId,
      'paid',
      order.teamId ? '模拟支付成功，已自动分配给关联团队' : '模拟支付成功，等待老板派单'
    )
    return this.getOrderById(orderId)
  }

  async cancelOrder(touristId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, touristId } })
    if (!order) throw new NotFoundException({ error: '订单不存在' })
    if (!['pending_payment', 'paid_unassigned'].includes(order.status)) {
      throw new BadRequestException({ error: '当前状态不可自行取消，请联系客服' })
    }
    await this.prisma.order.update({ where: { id: orderId }, data: { status: 'cancelled' } })
    await this.addEvent(this.prisma, orderId, touristId, 'cancelled')
    return { ok: true }
  }

  listMyOrders(touristId: string) {
    return this.prisma.order.findMany({
      where: { touristId },
      orderBy: { createdAt: 'desc' },
      include: ORDER_INCLUDE
    })
  }

  /** 游客本人的订单详情（含进度事件） */
  async getMyOrder(touristId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, touristId },
      include: {
        ...ORDER_INCLUDE,
        events: { orderBy: { createdAt: 'asc' }, include: { actor: { select: { nickname: true } } } }
      }
    })
    if (!order) throw new NotFoundException({ error: '订单不存在' })
    return order
  }

  async getOrderById(orderId: string) {
    const order = await this.prisma.order.findUnique({
      where: { id: orderId },
      include: {
        ...ORDER_INCLUDE,
        events: { orderBy: { createdAt: 'asc' }, include: { actor: { select: { nickname: true } } } }
      }
    })
    if (!order) throw new NotFoundException({ error: '订单不存在' })
    return order
  }

  async getOrder(user: { id: string; isPlatformAdmin: boolean }, membership: TenantMembership | null, orderId: string) {
    const order = await this.getOrderById(orderId)
    if (order.touristId === user.id || user.isPlatformAdmin) return order
    if (!membership || membership.tenantId !== order.tenantId) {
      throw new ForbiddenException({ error: '无权查看该订单' })
    }
    if (membership.role === 'leader' && membership.teamId && order.teamId !== membership.teamId) {
      throw new ForbiddenException({ error: '只能查看本团队订单' })
    }
    return order
  }

  async listWorkbenchOrders(membership: TenantMembership, status?: string) {
    const where: Record<string, any> = { tenantId: membership.tenantId }
    if (membership.role === 'leader') {
      where.teamId = membership.teamId
    } else if (membership.role === 'member') {
      where.guideId = membership.userId
    }
    if (status) where.status = status
    return this.prisma.order.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        ...ORDER_INCLUDE,
        tourist: { select: { id: true, nickname: true, phone: true } }
      }
    })
  }

  async listGuides(membership: TenantMembership, userId: string) {
    if (membership.role === 'member') throw new ForbiddenException({ error: '组员无权指派导游' })
    return this.prisma.membership.findMany({
      where: {
        tenantId: membership.tenantId,
        status: 'active',
        ...(membership.role === 'leader' ? { teamId: membership.teamId } : {}),
        role: { in: ['leader', 'member'] }
      },
      include: { user: { select: { id: true, nickname: true, phone: true, avatar: true } }, team: { select: { id: true, name: true } } }
    })
  }

  async assignTeam(actorId: string, tenantId: string, orderId: string, teamId: string) {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, tenantId } })
    if (!order) throw new NotFoundException({ error: '订单不存在' })
    if (!['paid_unassigned', 'assigned_team'].includes(order.status)) {
      throw new BadRequestException({ error: `当前状态（${ORDER_STATUS_LABELS[order.status]}）不可派单` })
    }
    const team = await this.prisma.team.findFirst({ where: { id: teamId, tenantId, status: 'active' } })
    if (!team) throw new BadRequestException({ error: '目标团队不存在或已停用' })
    await this.prisma.order.update({
      where: { id: orderId },
      data: { teamId, guideId: null, status: 'assigned_team' }
    })
    await this.addEvent(this.prisma, orderId, actorId, 'assigned_team', `派给团队：${team.name}`)
    return this.getOrderById(orderId)
  }

  async acceptTeam(actorId: string, membership: TenantMembership, orderId: string) {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, tenantId: membership.tenantId } })
    if (!order) throw new NotFoundException({ error: '订单不存在' })
    if (order.teamId !== membership.teamId) throw new ForbiddenException({ error: '只能操作本团队订单' })
    if (order.status !== 'assigned_team') throw new BadRequestException({ error: '当前状态不可接单' })
    await this.addEvent(this.prisma, orderId, actorId, 'team_accepted', '队长已确认接团，请尽快指派导游')
    return this.getOrderById(orderId)
  }

  async assignGuide(actorId: string, membership: TenantMembership, orderId: string, guideId: string) {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, tenantId: membership.tenantId } })
    if (!order) throw new NotFoundException({ error: '订单不存在' })
    if (membership.role === 'leader' && order.teamId !== membership.teamId) {
      throw new ForbiddenException({ error: '只能指派本团队订单' })
    }
    if (!['assigned_team', 'assigned_guide'].includes(order.status)) {
      throw new BadRequestException({ error: `当前状态（${ORDER_STATUS_LABELS[order.status]}）不可指派导游` })
    }
    if (!order.teamId) throw new BadRequestException({ error: '请先为订单分配团队' })
    const guide = await this.prisma.membership.findFirst({
      where: { tenantId: membership.tenantId, teamId: order.teamId, userId: guideId, status: 'active', role: { in: ['leader', 'member'] } },
      include: { user: true }
    })
    if (!guide) throw new BadRequestException({ error: '该导游不在订单所属团队中' })
    await this.prisma.order.update({
      where: { id: orderId },
      data: { guideId, status: 'assigned_guide' }
    })
    await this.addEvent(this.prisma, orderId, actorId, 'assigned_guide', `指派导游：${guide.user.nickname}`)
    return this.getOrderById(orderId)
  }

  async confirmGuide(actorId: string, membership: TenantMembership, orderId: string) {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, tenantId: membership.tenantId } })
    if (!order) throw new NotFoundException({ error: '订单不存在' })
    if (membership.role === 'member' && order.guideId !== actorId) throw new ForbiddenException({ error: '只能操作指派给自己的订单' })
    if (order.status !== 'assigned_guide') throw new BadRequestException({ error: '当前状态不可确认开始服务' })
    const result = await this.prisma.order.updateMany({
      where: { id: orderId, status: 'assigned_guide' },
      data: { status: 'in_service' }
    })
    if (result.count === 0) throw new BadRequestException({ error: '订单状态已变更' })
    await this.addEvent(this.prisma, orderId, actorId, 'guide_confirmed', '导游已确认，开始接待服务')
    return this.getOrderById(orderId)
  }

  async completeOrder(actorId: string, membership: TenantMembership, orderId: string) {
    const order = await this.prisma.order.findFirst({ where: { id: orderId, tenantId: membership.tenantId } })
    if (!order) throw new NotFoundException({ error: '订单不存在' })
    if (membership.role === 'member' && order.guideId !== actorId) throw new ForbiddenException({ error: '只能操作指派给自己的订单' })
    if (order.status !== 'in_service') throw new BadRequestException({ error: '订单尚未开始服务' })
    const result = await this.prisma.order.updateMany({
      where: { id: orderId, status: 'in_service' },
      data: { status: 'completed' }
    })
    if (result.count === 0) throw new BadRequestException({ error: '订单状态已变更' })
    await this.addEvent(this.prisma, orderId, actorId, 'completed', '行程服务已完成')
    return this.getOrderById(orderId)
  }
}
