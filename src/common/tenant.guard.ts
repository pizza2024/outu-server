import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { PLATFORM_ADMIN_KEY } from './decorators'
import { PrismaService } from '../prisma/prisma.service'

@Injectable()
export class TenantGuard implements CanActivate {
  constructor(
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest()
    const user = req.user
    if (!user) return false

    const platformOnly = this.reflector.getAllAndOverride<boolean>(PLATFORM_ADMIN_KEY, [
      ctx.getHandler(),
      ctx.getClass()
    ])
    if (platformOnly) {
      if (!user.isPlatformAdmin) throw new ForbiddenException({ error: '仅平台管理员可操作' })
      return true
    }

    let tenantId = req.headers['x-tenant-id']
    if (!tenantId && process.env.DEPLOY_MODE === 'standalone') {
      const first = await this.prisma.tenant.findFirst({ where: { status: 'active' }, orderBy: { createdAt: 'asc' } })
      tenantId = first?.id
    }
    if (!tenantId) throw new ForbiddenException({ error: '缺少租户标识（x-tenant-id）' })

    const membership = await this.prisma.membership.findUnique({
      where: { tenantId_userId: { tenantId, userId: user.id } },
      include: { tenant: true }
    })
    if (!membership || membership.status !== 'active' || membership.tenant.status !== 'active') {
      if (user.isPlatformAdmin) {
        req.membership = { tenantId, teamId: null, role: 'owner', userId: user.id }
        return true
      }
      throw new ForbiddenException({ error: '无权访问该租户或账号已停用' })
    }
    req.membership = { tenantId, teamId: membership.teamId, role: membership.role, userId: user.id }
    return true
  }
}
