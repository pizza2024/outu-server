import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { PrismaService } from '../prisma/prisma.service'

/** 首次登录强制改密时仍允许访问的接口 */
const MUST_CHANGE_ALLOWLIST = ['/api/auth/me', '/api/auth/change-password']

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const req = ctx.switchToHttp().getRequest()
    const token = (req.headers['authorization'] || '').replace(/^Bearer\s+/i, '')
    if (!token) throw new UnauthorizedException({ error: '请先登录' })

    let user: any
    try {
      const payload = this.jwt.verify(token, {
        secret: process.env.JWT_SECRET || 'outu-dev-jwt-secret-change-in-production'
      })
      user = await this.prisma.user.findUnique({ where: { id: payload.sub } })
      if (!user || user.status !== 'active') throw new Error('用户不存在或已停用')
    } catch {
      throw new UnauthorizedException({ error: '登录已过期，请重新登录' })
    }

    if (user.mustChangePassword) {
      const path = String(req.path || req.url || '').split('?')[0]
      if (!MUST_CHANGE_ALLOWLIST.includes(path)) {
        throw new ForbiddenException({ error: '首次登录请先修改初始密码' })
      }
    }

    req.user = user
    return true
  }
}
