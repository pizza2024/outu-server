import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common'
import { MemberRole } from './auth.types'

export const ROLES_KEY = 'outu_roles'
export const ROLES = (...roles: MemberRole[]) => SetMetadata(ROLES_KEY, roles)
export const PLATFORM_ADMIN_KEY = 'outu_platform_admin'
export const PLATFORM_ADMIN = () => SetMetadata(PLATFORM_ADMIN_KEY, true)

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext) => {
  return ctx.switchToHttp().getRequest().user
})

export const CurrentMembership = createParamDecorator((_: unknown, ctx: ExecutionContext) => {
  return ctx.switchToHttp().getRequest().membership
})
