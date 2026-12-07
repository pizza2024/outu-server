import { Controller, Get, Module, Res } from '@nestjs/common'
import { Response } from 'express'
import * as fs from 'fs'
import * as path from 'path'
import { AdminAuthService } from './admin-auth.service'
import { AdminController } from './admin.controller'
import { ContentModule } from '../content/content.module'

const ADMIN_HTML = path.join(__dirname, '..', '..', 'admin', 'index.html')

/** 管理台单页入口（静态页随服务分发，免构建） */
@Controller('admin')
export class AdminPageController {
  @Get()
  page(@Res() res: Response) {
    res.setHeader('content-type', 'text/html; charset=utf-8')
    res.send(fs.readFileSync(ADMIN_HTML, 'utf-8'))
  }
}

@Module({
  imports: [ContentModule],
  controllers: [AdminController, AdminPageController],
  providers: [AdminAuthService]
})
export class AdminModule {}
