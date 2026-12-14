import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common'
import { PrismaClient } from '@prisma/client'

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name)

  async onModuleInit() {
    if (!process.env.DATABASE_URL) {
      this.logger.warn('未配置 DATABASE_URL，数据库模块将不可用')
      return
    }
    await this.$connect()
  }

  async onModuleDestroy() {
    await this.$disconnect()
  }
}
