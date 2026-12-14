import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common'
import { generatePassword, hashPassword } from '../common/password'
import { TenantMembership } from '../common/auth.types'
import { PrismaService } from '../prisma/prisma.service'

@Injectable()
export class TenantService {
  constructor(private readonly prisma: PrismaService) {}

  listPublicBrands() {
    return this.prisma.tenant.findMany({
      where: { status: 'active' },
      orderBy: { createdAt: 'asc' },
      include: {
        teams: { where: { status: 'active' }, select: { id: true, name: true, serviceCities: true } },
        products: { where: { status: 'published' }, orderBy: { createdAt: 'desc' }, take: 6 }
      }
    })
  }

  async getPublicBrand(slug: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { slug },
      include: {
        teams: { where: { status: 'active' } },
        products: { where: { status: 'published' }, orderBy: { createdAt: 'desc' } }
      }
    })
    if (!tenant || tenant.status !== 'active') throw new NotFoundException({ error: '品牌不存在或已停用' })
    return tenant
  }

  async getBrand(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      include: {
        subscriptions: { where: { status: 'active' }, orderBy: { expiresAt: 'desc' }, take: 1, include: { plan: true } }
      }
    })
    if (!tenant) throw new NotFoundException({ error: '租户不存在' })
    return tenant
  }

  async updateBrand(tenantId: string, body: Record<string, any>) {
    const data: Record<string, any> = {}
    for (const key of ['name', 'logo', 'brandColor', 'slogan', 'description', 'contactWechat', 'contactPhone']) {
      if (typeof body[key] === 'string') data[key] = body[key].trim()
    }
    if (body.brand_color && !body.brandColor) data.brandColor = body.brand_color
    if (body.contact_wechat && !body.contactWechat) data.contactWechat = body.contact_wechat
    if (body.contact_phone && !body.contactPhone) data.contactPhone = body.contact_phone
    return this.prisma.tenant.update({ where: { id: tenantId }, data })
  }

  async listTeams(tenantId: string) {
    const teams = await this.prisma.team.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'asc' },
      include: { memberships: { where: { status: 'active' }, include: { user: true } } }
    })
    return teams.map((t) => ({
      ...t,
      member_count: t.memberships.length,
      leader: t.memberships.find((m) => m.role === 'leader')?.user || t.memberships.find((m) => m.userId === t.leaderId)?.user || null
    }))
  }

  private async assertTeamQuota(tenantId: string) {
    const sub = await this.prisma.subscription.findFirst({
      where: { tenantId, status: 'active', expiresAt: { gt: new Date() } },
      orderBy: { expiresAt: 'desc' },
      include: { plan: true }
    })
    if (!sub) return
    const count = await this.prisma.team.count({ where: { tenantId, status: 'active' } })
    if (count >= sub.plan.maxTeams) throw new BadRequestException({ error: `当前套餐最多支持 ${sub.plan.maxTeams} 个团队，请升级套餐` })
  }

  async createTeam(tenantId: string, body: { name?: string; service_cities?: string[]; leader_id?: string }) {
    if (!body.name?.trim()) throw new BadRequestException({ error: '请输入团队名称' })
    await this.assertTeamQuota(tenantId)
    const dup = await this.prisma.team.findFirst({ where: { tenantId, name: body.name.trim() } })
    if (dup) throw new BadRequestException({ error: '团队名称已存在' })
    return this.prisma.team.create({
      data: {
        tenantId,
        name: body.name.trim(),
        leaderId: body.leader_id || null,
        serviceCities: Array.isArray(body.service_cities) ? body.service_cities.filter(Boolean) : []
      }
    })
  }

  async updateTeam(tenantId: string, teamId: string, body: Record<string, any>) {
    const team = await this.prisma.team.findFirst({ where: { id: teamId, tenantId } })
    if (!team) throw new NotFoundException({ error: '团队不存在' })
    const data: Record<string, any> = {}
    if (typeof body.name === 'string' && body.name.trim()) data.name = body.name.trim()
    if (Array.isArray(body.service_cities)) data.serviceCities = body.service_cities.filter(Boolean)
    if (typeof body.status === 'string') data.status = body.status
    if (body.leader_id) {
      const member = await this.prisma.membership.findUnique({
        where: { tenantId_userId: { tenantId, userId: body.leader_id } }
      })
      if (!member || member.teamId !== teamId) throw new BadRequestException({ error: '队长必须是该团队的成员' })
      data.leaderId = body.leader_id
      await this.prisma.membership.updateMany({
        where: { tenantId, teamId, role: 'leader' },
        data: { role: 'member' }
      })
      await this.prisma.membership.update({ where: { id: member.id }, data: { role: 'leader' } })
    }
    return this.prisma.team.update({ where: { id: teamId }, data })
  }

  async listMembers(membership: TenantMembership) {
    const where: Record<string, any> = { tenantId: membership.tenantId }
    if (membership.role === 'leader') where.teamId = membership.teamId
    return this.prisma.membership.findMany({
      where,
      orderBy: { createdAt: 'asc' },
      include: { user: true, team: { select: { id: true, name: true } } }
    })
  }

  async createMember(tenantId: string, body: { phone?: string; nickname?: string; password?: string; role?: string; team_id?: string }) {
    const phone = body.phone?.trim()
    if (!phone || !/^1\d{10}$/.test(phone)) throw new BadRequestException({ error: '请输入正确的 11 位手机号' })
    const role = body.role === 'leader' ? 'leader' : body.role === 'owner' ? 'owner' : 'member'
    if (role !== 'owner') {
      const team = await this.prisma.team.findFirst({ where: { id: body.team_id, tenantId, status: 'active' } })
      if (!team) throw new BadRequestException({ error: '请选择有效的地接团队' })
    }
    const exists = await this.prisma.membership.findFirst({
      where: { tenantId, user: { phone } }
    })
    if (exists) throw new BadRequestException({ error: '该手机号已在当前租户中' })

    const sub = await this.prisma.subscription.findFirst({
      where: { tenantId, status: 'active', expiresAt: { gt: new Date() } },
      orderBy: { expiresAt: 'desc' },
      include: { plan: true }
    })
    if (sub) {
      const count = await this.prisma.membership.count({ where: { tenantId, status: 'active' } })
      if (count >= sub.plan.maxMembers) throw new BadRequestException({ error: `当前套餐最多支持 ${sub.plan.maxMembers} 个成员` })
    }

    let user = await this.prisma.user.findUnique({ where: { phone } })
    const initialPassword = user ? '' : (body.password?.trim() || generatePassword())
    if (initialPassword && initialPassword.length < 6) throw new BadRequestException({ error: '初始密码至少 6 位' })
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          phone,
          nickname: body.nickname?.trim() || `导游${phone.slice(-4)}`,
          passwordHash: hashPassword(initialPassword),
          mustChangePassword: true
        }
      })
    }
    const membership = await this.prisma.membership.create({
      data: { tenantId, userId: user.id, teamId: role === 'owner' ? null : body.team_id, role }
    })
    if (role === 'leader') {
      await this.prisma.team.update({ where: { id: body.team_id! }, data: { leaderId: user.id } })
    }
    return { ...membership, user, initial_password: initialPassword || undefined }
  }

  async updateMember(tenantId: string, membershipId: string, body: { role?: string; team_id?: string; status?: string; nickname?: string }) {
    const member = await this.prisma.membership.findFirst({ where: { id: membershipId, tenantId } })
    if (!member) throw new NotFoundException({ error: '成员不存在' })
    if (member.role === 'owner' && body.role && body.role !== 'owner') {
      const owners = await this.prisma.membership.count({ where: { tenantId, role: 'owner', status: 'active' } })
      if (owners <= 1) throw new BadRequestException({ error: '至少保留一名老板账号' })
    }
    const data: Record<string, any> = {}
    if (body.role && ['owner', 'leader', 'member'].includes(body.role)) data.role = body.role
    if (body.status && ['active', 'disabled'].includes(body.status)) data.status = body.status
    if (body.team_id !== undefined) {
      if (body.team_id) {
        const team = await this.prisma.team.findFirst({ where: { id: body.team_id, tenantId } })
        if (!team) throw new BadRequestException({ error: '目标团队不存在' })
      }
      data.teamId = body.team_id || null
    }
    const nextRole = data.role || member.role
    const nextTeamId = data.teamId !== undefined ? data.teamId : member.teamId
    if (nextRole === 'leader' && nextTeamId) {
      await this.prisma.team.update({ where: { id: nextTeamId }, data: { leaderId: member.userId } })
    } else if (member.role === 'leader' && member.teamId) {
      const otherLeader = await this.prisma.membership.findFirst({
        where: { tenantId, teamId: member.teamId, role: 'leader', id: { not: member.id } }
      })
      await this.prisma.team.update({
        where: { id: member.teamId },
        data: { leaderId: otherLeader?.userId || null }
      })
    }
    if (body.nickname) {
      await this.prisma.user.update({ where: { id: member.userId }, data: { nickname: body.nickname.trim() } })
    }
    return this.prisma.membership.update({ where: { id: membershipId }, data, include: { user: true, team: true } })
  }

  async resetMemberPassword(tenantId: string, membershipId: string, newPassword?: string) {
    const member = await this.prisma.membership.findFirst({ where: { id: membershipId, tenantId } })
    if (!member) throw new NotFoundException({ error: '成员不存在' })
    const password = newPassword?.trim() || generatePassword()
    if (password.length < 6) throw new BadRequestException({ error: '密码至少 6 位' })
    await this.prisma.user.update({
      where: { id: member.userId },
      data: { passwordHash: hashPassword(password), mustChangePassword: true }
    })
    return { ok: true, password }
  }
}
