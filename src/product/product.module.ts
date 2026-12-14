import { Module } from '@nestjs/common'
import { JwtModule } from '@nestjs/jwt'
import { JwtAuthGuard } from '../common/jwt-auth.guard'
import { RolesGuard } from '../common/roles.guard'
import { TenantGuard } from '../common/tenant.guard'
import { ProductController } from './product.controller'
import { ProductService } from './product.service'

@Module({
  imports: [JwtModule.register({ secret: process.env.JWT_SECRET || 'outu-dev-jwt-secret-change-in-production' })],
  controllers: [ProductController],
  providers: [ProductService, JwtAuthGuard, TenantGuard, RolesGuard]
})
export class ProductModule {}
