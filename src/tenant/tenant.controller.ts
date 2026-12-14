import { Body, Controller, Get, Param, Post, Put, UseGuards } from '@nestjs/common'
import { CurrentMembership, ROLES } from '../common/decorators'
import { JwtAuthGuard } from '../common/jwt-auth.guard'
import { RolesGuard } from '../common/roles.guard'
import { TenantGuard } from '../common/tenant.guard'
import { TenantMembership } from '../common/auth.types'
import { TenantService } from './tenant.service'

@Controller()
export class TenantController {
  constructor(private readonly tenantService: TenantService) {}

  @Get('api/brands')
  listBrands() {
    return this.tenantService.listPublicBrands()
  }

  @Get('api/brands/:slug')
  brandDetail(@Param('slug') slug: string) {
    return this.tenantService.getPublicBrand(slug)
  }

  @Get('api/tenant/brand')
  @UseGuards(JwtAuthGuard, TenantGuard)
  getBrand(@CurrentMembership() membership: TenantMembership) {
    return this.tenantService.getBrand(membership.tenantId)
  }

  @Put('api/tenant/brand')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @ROLES('owner')
  updateBrand(@CurrentMembership() membership: TenantMembership, @Body() body: Record<string, any>) {
    return this.tenantService.updateBrand(membership.tenantId, body)
  }

  @Get('api/tenant/teams')
  @UseGuards(JwtAuthGuard, TenantGuard)
  listTeams(@CurrentMembership() membership: TenantMembership) {
    return this.tenantService.listTeams(membership.tenantId)
  }

  @Post('api/tenant/teams')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @ROLES('owner')
  createTeam(@CurrentMembership() membership: TenantMembership, @Body() body: any) {
    return this.tenantService.createTeam(membership.tenantId, body)
  }

  @Put('api/tenant/teams/:id')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @ROLES('owner')
  updateTeam(@CurrentMembership() membership: TenantMembership, @Param('id') id: string, @Body() body: any) {
    return this.tenantService.updateTeam(membership.tenantId, id, body)
  }

  @Get('api/tenant/members')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @ROLES('owner', 'leader')
  listMembers(@CurrentMembership() membership: TenantMembership) {
    return this.tenantService.listMembers(membership)
  }

  @Post('api/tenant/members')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @ROLES('owner')
  createMember(@CurrentMembership() membership: TenantMembership, @Body() body: any) {
    return this.tenantService.createMember(membership.tenantId, body)
  }

  @Put('api/tenant/members/:id')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @ROLES('owner')
  updateMember(@CurrentMembership() membership: TenantMembership, @Param('id') id: string, @Body() body: any) {
    return this.tenantService.updateMember(membership.tenantId, id, body)
  }

  @Post('api/tenant/members/:id/reset-password')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @ROLES('owner')
  resetPassword(@CurrentMembership() membership: TenantMembership, @Param('id') id: string, @Body() body: any) {
    return this.tenantService.resetMemberPassword(membership.tenantId, id, body?.password)
  }
}
