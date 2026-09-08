import { Module } from '@nestjs/common'
import { PlanModule } from './plan/plan.module'
import { AuthModule } from './auth/auth.module'
import { FlyaiModule } from './flyai/flyai.module'
import { PosterController } from './poster/poster.controller'

@Module({
  imports: [PlanModule, AuthModule, FlyaiModule],
  controllers: [PosterController]
})
export class AppModule {}
