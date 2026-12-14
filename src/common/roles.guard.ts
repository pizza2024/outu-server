import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import { MemberRole } from './auth.types'
import { ROLES_KEY } from './decorators'

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(ctx: ExecutionContext): boolean {
    const roles = this.reflector.getAllAndOverride<MemberRole[]>(ROLES_KEY, [ctx.getHandler(), ctx.getClass()])
    if (!roles || roles.length === 0) return true
    const req = ctx.switchToHttp().getRequest()
    if (req.user?.isPlatformAdmin) return true
    if (!req.membership || !roles.includes(req.membership.role)) {
      throw new ForbiddenException({ error: '当前角色无权执行此操作' })
    }
    return true
  }
}
