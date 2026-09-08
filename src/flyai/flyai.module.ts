import { Module } from '@nestjs/common'
import { FlyaiController } from './flyai.controller'
import { FlyaiSearchService } from './flyai-search.service'

@Module({
  controllers: [FlyaiController],
  providers: [FlyaiSearchService],
  exports: [FlyaiSearchService]
})
export class FlyaiModule {}
