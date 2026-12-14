import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import { PrismaService } from '../prisma/prisma.service'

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
    try {
      const payload = this.jwt.verify(token, {
        secret: process.env.JWT_SECRET || 'outu-dev-jwt-secret-change-in-production'
      })
      const user = await this.prisma.user.findUnique({ where: { id: payload.sub } })
      if (!user || user.status !== 'active') throw new Error('用户不存在或已停用')
      req.user = user
      return true
    } catch {
      throw new UnauthorizedException({ error: '登录已过期，请重新登录' })
    }
  }
}
