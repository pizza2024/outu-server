import { Body, Controller, Get, Param, Post, Put, UseGuards } from '@nestjs/common'
import { PLATFORM_ADMIN } from '../common/decorators'
import { JwtAuthGuard } from '../common/jwt-auth.guard'
import { TenantGuard } from '../common/tenant.guard'
import { PlatformService } from './platform.service'

@Controller('api/platform')
@UseGuards(JwtAuthGuard, TenantGuard)
@PLATFORM_ADMIN()
export class PlatformController {
  constructor(private readonly platformService: PlatformService) {}

  @Get('overview')
  overview() {
    return this.platformService.overview()
  }

  @Get('tenants')
  listTenants() {
    return this.platformService.listTenants()
  }

  @Post('tenants')
  createTenant(@Body() body: any) {
    return this.platformService.createTenant(body)
  }

  @Put('tenants/:id/status')
  setStatus(@Param('id') id: string, @Body() body: { status?: string }) {
    return this.platformService.setTenantStatus(id, body?.status || '')
  }

  @Get('plans')
  listPlans() {
    return this.platformService.listPlans()
  }

  @Post('tenants/:id/subscribe')
  subscribe(@Param('id') id: string, @Body() body: { plan_id?: string }) {
    return this.platformService.subscribe(id, body?.plan_id || '')
  }

  @Get('orders')
  listOrders() {
    return this.platformService.listOrders()
  }

  @Get('products')
  listProducts() {
    return this.platformService.listProducts()
  }
}
