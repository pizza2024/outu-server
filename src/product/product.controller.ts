import { Body, Controller, Get, Param, Post, Put, Query, UseGuards } from '@nestjs/common'
import { CurrentMembership, ROLES } from '../common/decorators'
import { JwtAuthGuard } from '../common/jwt-auth.guard'
import { RolesGuard } from '../common/roles.guard'
import { TenantGuard } from '../common/tenant.guard'
import { TenantMembership } from '../common/auth.types'
import { ProductService } from './product.service'

@Controller()
export class ProductController {
  constructor(private readonly productService: ProductService) {}

  @Get('api/products')
  listPublic(@Query('tenant_id') tenantId?: string, @Query('city') city?: string) {
    return this.productService.listPublicProducts(tenantId, city)
  }

  @Get('api/products/:id')
  detail(@Param('id') id: string) {
    return this.productService.getPublicProduct(id)
  }

  @Get('api/tenant/products')
  @UseGuards(JwtAuthGuard, TenantGuard)
  listTenant(@CurrentMembership() membership: TenantMembership) {
    return this.productService.listTenantProducts(membership)
  }

  @Post('api/tenant/products')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @ROLES('owner', 'leader')
  create(@CurrentMembership() membership: TenantMembership, @Body() body: Record<string, any>) {
    return this.productService.createProduct(membership.tenantId, body)
  }

  @Put('api/tenant/products/:id')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @ROLES('owner', 'leader')
  update(@CurrentMembership() membership: TenantMembership, @Param('id') id: string, @Body() body: Record<string, any>) {
    return this.productService.updateProduct(membership.tenantId, id, body)
  }

  @Post('api/tenant/products/:id/status')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @ROLES('owner', 'leader')
  setStatus(@CurrentMembership() membership: TenantMembership, @Param('id') id: string, @Body() body: { status?: string }) {
    return this.productService.setProductStatus(membership.tenantId, id, body?.status || '')
  }
}
