import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { randomInt } from 'crypto'
import { generatePassword, hashPassword } from '../common/password'
import { PrismaService } from '../prisma/prisma.service'

@Injectable()
export class PlatformService {
  constructor(private readonly prisma: PrismaService) {}

  async overview() {
    const [tenants, users, orders, gmv] = await Promise.all([
      this.prisma.tenant.count(),
      this.prisma.user.count(),
      this.prisma.order.count(),
      this.prisma.order.aggregate({
        where: { status: { notIn: ['pending_payment', 'cancelled'] } },
        _sum: { amountCents: true }
      })
    ])
    return { tenants, users, orders, gmv_cents: gmv._sum.amountCents || 0 }
  }

  listTenants() {
    return this.prisma.tenant.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { teams: true, memberships: true, products: true, orders: true } },
        subscriptions: { where: { status: 'active' }, orderBy: { expiresAt: 'desc' }, take: 1, include: { plan: true } }
      }
    })
  }

  async createTenant(body: { name?: string; slug?: string; owner_phone?: string; owner_nickname?: string; password?: string; plan_id?: string }) {
    const name = body.name?.trim()
    if (!name) throw new BadRequestException({ error: '请输入老板品牌名称' })
    const phone = body.owner_phone?.trim()
    if (!phone || !/^1\d{10}$/.test(phone)) throw new BadRequestException({ error: '请输入老板手机号' })
    const slug = body.slug?.trim() || `brand-${randomInt(10000, 99999)}`
    const dupSlug = await this.prisma.tenant.findUnique({ where: { slug } })
    if (dupSlug) throw new BadRequestException({ error: '品牌标识 slug 已存在' })

    let owner = await this.prisma.user.findUnique({ where: { phone } })
    if (owner) {
      const existing = await this.prisma.membership.findFirst({ where: { userId: owner.id, role: 'owner' } })
      if (existing) throw new BadRequestException({ error: '该手机号已是其他品牌的老板账号' })
    }
    const initialPassword = owner ? '' : (body.password?.trim() || generatePassword())
    if (initialPassword && initialPassword.length < 6) throw new BadRequestException({ error: '初始密码至少 6 位' })
    if (!owner) {
      owner = await this.prisma.user.create({
        data: {
          phone,
          nickname: body.owner_nickname?.trim() || `${name}老板`,
          passwordHash: hashPassword(initialPassword),
          mustChangePassword: true
        }
      })
    }

    return this.prisma.$transaction(async (tx) => {
      const tenant = await tx.tenant.create({ data: { name, slug } })
      await tx.membership.create({
        data: { tenantId: tenant.id, userId: owner.id, role: 'owner' }
      })
      if (body.plan_id) {
        const plan = await tx.plan.findUnique({ where: { id: body.plan_id } })
        if (plan) {
          const startsAt = new Date()
          const expiresAt = new Date(startsAt.getTime() + plan.durationDays * 86400_000)
          await tx.subscription.create({
            data: {
              tenantId: tenant.id,
              planId: plan.id,
              orderNo: `SUB${Date.now()}${randomInt(100, 999)}`,
              amountCents: plan.priceCents,
              startsAt,
              expiresAt
            }
          })
        }
      }
      return { ...tenant, initial_password: initialPassword || undefined }
    })
  }

  async setTenantStatus(id: string, status: string) {
    if (!['active', 'disabled'].includes(status)) throw new BadRequestException({ error: '无效状态' })
    return this.prisma.tenant.update({ where: { id }, data: { status } })
  }

  async listPlans() {
    return this.prisma.plan.findMany({ orderBy: { priceCents: 'asc' } })
  }

  async subscribe(tenantId: string, planId: string) {
    const [tenant, plan] = await Promise.all([
      this.prisma.tenant.findUnique({ where: { id: tenantId } }),
      this.prisma.plan.findUnique({ where: { id: planId } })
    ])
    if (!tenant) throw new NotFoundException({ error: '租户不存在' })
    if (!plan) throw new NotFoundException({ error: '套餐不存在' })
    const current = await this.prisma.subscription.findFirst({
      where: { tenantId, status: 'active', expiresAt: { gt: new Date() } },
      orderBy: { expiresAt: 'desc' }
    })
    const startsAt = current ? current.expiresAt : new Date()
    const expiresAt = new Date(startsAt.getTime() + plan.durationDays * 86400_000)
    return this.prisma.subscription.create({
      data: {
        tenantId,
        planId,
        orderNo: `SUB${Date.now()}${randomInt(100, 999)}`,
        amountCents: plan.priceCents,
        startsAt,
        expiresAt
      },
      include: { plan: true }
    })
  }

  listOrders() {
    return this.prisma.order.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        tenant: { select: { name: true } },
        product: { select: { title: true } },
        tourist: { select: { nickname: true, phone: true } }
      }
    })
  }

  /** 平台内容运营选品用：全部租户的产品（含草稿/下架），带品牌信息 */
  listProducts() {
    return this.prisma.product.findMany({
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: { tenant: { select: { id: true, name: true, slug: true, status: true } } }
    })
  }
}
