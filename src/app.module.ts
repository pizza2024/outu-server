import { Module } from '@nestjs/common'
import { AdminModule } from './admin/admin.module'
import { AuthModule } from './auth/auth.module'
import { ContentModule } from './content/content.module'
import { PosterController } from './poster/poster.controller'

@Module({
  imports: [AuthModule, ContentModule, AdminModule],
  controllers: [PosterController]
})
export class AppModule {}
