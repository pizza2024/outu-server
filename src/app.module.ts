import { Module } from '@nestjs/common'
import { AdminModule } from './admin/admin.module'
import { AuthModule } from './auth/auth.module'
import { ContentModule } from './content/content.module'
import { OrderModule } from './order/order.module'
import { PlatformModule } from './platform/platform.module'
import { PosterController } from './poster/poster.controller'
import { PrismaModule } from './prisma/prisma.module'
import { ProductModule } from './product/product.module'
import { TenantModule } from './tenant/tenant.module'

@Module({
  imports: [PrismaModule, AuthModule, ContentModule, AdminModule, TenantModule, ProductModule, OrderModule, PlatformModule],
  controllers: [PosterController]
})
export class AppModule {}
