import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common'
import { CurrentMembership, CurrentUser, ROLES } from '../common/decorators'
import { JwtAuthGuard } from '../common/jwt-auth.guard'
import { RolesGuard } from '../common/roles.guard'
import { TenantGuard } from '../common/tenant.guard'
import { TenantMembership } from '../common/auth.types'
import { OrderService } from './order.service'

@Controller()
export class OrderController {
  constructor(private readonly orderService: OrderService) {}

  @Post('api/orders')
  @UseGuards(JwtAuthGuard)
  create(@CurrentUser() user: { id: string }, @Body() body: Record<string, any>) {
    return this.orderService.createOrder(user.id, body)
  }

  @Get('api/orders/my')
  @UseGuards(JwtAuthGuard)
  myOrders(@CurrentUser() user: { id: string }) {
    return this.orderService.listMyOrders(user.id)
  }

  /** 游客查看自己的订单详情（无需租户头） */
  @Get('api/orders/my/:id')
  @UseGuards(JwtAuthGuard)
  myOrder(@CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.orderService.getMyOrder(user.id, id)
  }

  @Get('api/orders/:id')
  @UseGuards(JwtAuthGuard, TenantGuard)
  detail(
    @CurrentUser() user: { id: string; isPlatformAdmin: boolean },
    @CurrentMembership() membership: TenantMembership,
    @Param('id') id: string
  ) {
    return this.orderService.getOrder(user, membership, id)
  }

  @Post('api/orders/:id/mock-pay')
  @UseGuards(JwtAuthGuard)
  mockPay(@CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.orderService.mockPay(user.id, id)
  }

  @Post('api/orders/:id/cancel')
  @UseGuards(JwtAuthGuard)
  cancel(@CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.orderService.cancelOrder(user.id, id)
  }

  @Get('api/workbench/orders')
  @UseGuards(JwtAuthGuard, TenantGuard)
  workbenchOrders(@CurrentMembership() membership: TenantMembership, @Query('status') status?: string) {
    return this.orderService.listWorkbenchOrders(membership, status)
  }

  @Get('api/workbench/guides')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @ROLES('owner', 'leader')
  guides(@CurrentMembership() membership: TenantMembership, @CurrentUser() user: { id: string }) {
    return this.orderService.listGuides(membership, user.id)
  }

  @Post('api/workbench/orders/:id/assign-team')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @ROLES('owner')
  assignTeam(@CurrentMembership() membership: TenantMembership, @CurrentUser() user: { id: string }, @Param('id') id: string, @Body() body: { team_id?: string }) {
    if (!body?.team_id) return { error: '请选择团队' }
    return this.orderService.assignTeam(user.id, membership.tenantId, id, body.team_id)
  }

  @Post('api/workbench/orders/:id/accept')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @ROLES('leader')
  accept(@CurrentMembership() membership: TenantMembership, @CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.orderService.acceptTeam(user.id, membership, id)
  }

  @Post('api/workbench/orders/:id/assign-guide')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @ROLES('owner', 'leader')
  assignGuide(@CurrentMembership() membership: TenantMembership, @CurrentUser() user: { id: string }, @Param('id') id: string, @Body() body: { guide_id?: string }) {
    if (!body?.guide_id) return { error: '请选择导游' }
    return this.orderService.assignGuide(user.id, membership, id, body.guide_id)
  }

  @Post('api/workbench/orders/:id/confirm')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @ROLES('owner', 'leader', 'member')
  confirm(@CurrentMembership() membership: TenantMembership, @CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.orderService.confirmGuide(user.id, membership, id)
  }

  @Post('api/workbench/orders/:id/complete')
  @UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
  @ROLES('owner', 'leader', 'member')
  complete(@CurrentMembership() membership: TenantMembership, @CurrentUser() user: { id: string }, @Param('id') id: string) {
    return this.orderService.completeOrder(user.id, membership, id)
  }
}
