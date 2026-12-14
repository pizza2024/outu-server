import { Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'
import { JwtAuthGuard } from '../common/jwt-auth.guard'
import { RolesGuard } from '../common/roles.guard'
import { TenantGuard } from '../common/tenant.guard'
import { TenantController } from './tenant.controller'
import { TenantService } from './tenant.service'

@Module({
  imports: [JwtModule.register({ secret: process.env.JWT_SECRET || 'outu-dev-jwt-secret-change-in-production' })],
  controllers: [TenantController],
  providers: [TenantService, JwtAuthGuard, TenantGuard, RolesGuard]
})
export class TenantModule {}
