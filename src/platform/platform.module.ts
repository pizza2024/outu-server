import { Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'
import { JwtAuthGuard } from '../common/jwt-auth.guard'
import { TenantGuard } from '../common/tenant.guard'
import { PlatformController } from './platform.controller'
import { PlatformService } from './platform.service'

@Module({
  imports: [JwtModule.register({ secret: process.env.JWT_SECRET || 'outu-dev-jwt-secret-change-in-production' })],
  controllers: [PlatformController],
  providers: [PlatformService, JwtAuthGuard, TenantGuard]
})
export class PlatformModule {}
