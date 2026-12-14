import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { TenantMembership } from '../common/auth.types'
import { PrismaService } from '../prisma/prisma.service'

@Injectable()
export class ProductService {
  constructor(private readonly prisma: PrismaService) {}

  async listPublicProducts(tenantId?: string, city?: string) {
    const products = await this.prisma.product.findMany({
      where: {
        status: 'published',
        tenant: { status: 'active' },
        ...(tenantId ? { tenantId } : {}),
        ...(city ? { serviceCities: { has: city } } : {})
      },
      orderBy: { createdAt: 'desc' },
      include: { tenant: { select: { id: true, name: true, slug: true, brandColor: true } } }
    })
    return { items: products }
  }

  async getPublicProduct(id: string) {
    const product = await this.prisma.product.findFirst({
      where: { id, status: 'published', tenant: { status: 'active' } },
      include: {
        tenant: { select: { id: true, name: true, slug: true, brandColor: true, contactWechat: true, contactPhone: true } },
        team: { select: { id: true, name: true } }
      }
    })
    if (!product) throw new NotFoundException({ error: '产品不存在或未上架' })
    return product
  }

  listTenantProducts(membership: TenantMembership) {
    return this.prisma.product.findMany({
      where: {
        tenantId: membership.tenantId,
        ...(membership.role === 'leader' && membership.teamId ? { teamId: membership.teamId } : {})
      },
      orderBy: { createdAt: 'desc' },
      include: { team: { select: { id: true, name: true } } }
    })
  }

  private pickData(body: Record<string, any>) {
    const data: Record<string, any> = {}
    if (typeof body.title === 'string') data.title = body.title.trim()
    if (typeof body.cover === 'string') data.cover = body.cover.trim()
    if (body.days !== undefined) data.days = Math.max(1, Math.floor(Number(body.days) || 1))
    if (body.price !== undefined) data.priceCents = Math.max(0, Math.round(Number(body.price) * 100))
    if (body.price_cents !== undefined) data.priceCents = Math.max(0, Math.floor(Number(body.price_cents) || 0))
    if (typeof body.location_label === 'string') data.locationLabel = body.location_label.trim()
    if (Array.isArray(body.service_cities)) data.serviceCities = body.service_cities.map((s: string) => s.trim()).filter(Boolean)
    if (Array.isArray(body.highlights)) data.highlights = body.highlights.map((s: string) => s.trim()).filter(Boolean)
    if (Array.isArray(body.includes)) data.includes = body.includes.map((s: string) => s.trim()).filter(Boolean)
    if (Array.isArray(body.excludes)) data.excludes = body.excludes.map((s: string) => s.trim()).filter(Boolean)
    if (Array.isArray(body.day_plans)) data.dayPlans = body.day_plans
    if (typeof body.team_id === 'string') data.teamId = body.team_id || null
    if (typeof body.status === 'string' && ['draft', 'published', 'off'].includes(body.status)) data.status = body.status
    return data
  }

  async createProduct(tenantId: string, body: Record<string, any>) {
    if (!body.title?.trim()) throw new BadRequestException({ error: '请输入产品标题' })
    if (body.team_id) {
      const team = await this.prisma.team.findFirst({ where: { id: body.team_id, tenantId } })
      if (!team) throw new BadRequestException({ error: '关联团队不存在' })
    }
    const data = this.pickData(body)
    return this.prisma.product.create({
      data: {
        tenantId,
        title: data.title,
        cover: data.cover || '',
        days: data.days || 1,
        priceCents: data.priceCents || 0,
        locationLabel: data.locationLabel || '',
        serviceCities: data.serviceCities || [],
        highlights: data.highlights || [],
        includes: data.includes || [],
        excludes: data.excludes || [],
        dayPlans: data.dayPlans || [],
        teamId: data.teamId || null,
        status: data.status || 'draft'
      }
    })
  }

  async updateProduct(tenantId: string, id: string, body: Record<string, any>) {
    const product = await this.prisma.product.findFirst({ where: { id, tenantId } })
    if (!product) throw new NotFoundException({ error: '产品不存在' })
    const data = this.pickData(body)
    if (data.teamId) {
      const team = await this.prisma.team.findFirst({ where: { id: data.teamId, tenantId } })
      if (!team) throw new BadRequestException({ error: '关联团队不存在' })
    }
    return this.prisma.product.update({ where: { id }, data })
  }

  async setProductStatus(tenantId: string, id: string, status: string) {
    if (!['draft', 'published', 'off'].includes(status)) throw new BadRequestException({ error: '无效的状态' })
    const product = await this.prisma.product.findFirst({ where: { id, tenantId } })
    if (!product) throw new NotFoundException({ error: '产品不存在' })
    return this.prisma.product.update({ where: { id }, data: { status } })
  }
}
