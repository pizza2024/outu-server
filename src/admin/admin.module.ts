import { Controller, Get, Module, Req, Res } from '@nestjs/common'
import { Request, Response } from 'express'
import * as fs from 'fs'
import * as path from 'path'
import { AdminAuthService } from './admin-auth.service'
import { AdminController } from './admin.controller'
import { JwtModule } from '@nestjs/jwt'
import { JwtAuthGuard } from '../common/jwt-auth.guard'
import { TenantGuard } from '../common/tenant.guard'
import { ContentModule } from '../content/content.module'
import { AdminContentController } from './admin-content.controller'

const ADMIN_HTML = path.join(__dirname, '..', '..', 'admin', 'index.html')
const CONSOLE_DIR = path.resolve(__dirname, '..', '..', 'console')
const CONSOLE_HTML = path.join(CONSOLE_DIR, 'index.html')

/** 内容管理台单页入口（免构建 vanilla JS，随服务分发） */
@Controller('admin')
export class AdminPageController {
  @Get()
  page(@Res() res: Response) {
    res.setHeader('content-type', 'text/html; charset=utf-8')
    res.send(fs.readFileSync(ADMIN_HTML, 'utf-8'))
  }
}

/** 地接业务管理端（React + Vite 构建产物，支持静态资源与 SPA 路由回退） */
@Controller('console')
export class ConsolePageController {
  @Get(['', '*'])
  page(@Req() req: Request, @Res() res: Response) {
    const sub = String(req.params[0] || '').replace(/^\/+/, '')
    if (sub && /\.[a-zA-Z0-9]+$/.test(sub)) {
      const file = path.resolve(CONSOLE_DIR, sub)
      if (file.startsWith(CONSOLE_DIR + path.sep) && fs.existsSync(file)) {
        return res.sendFile(file)
      }
      return res.status(404).json({ error: '静态资源不存在' })
    }
    if (!fs.existsSync(CONSOLE_HTML)) {
      return res.status(503).send('业务管理端尚未构建，请在 outu-server/admin-web 目录执行 npm run build')
    }
    res.setHeader('content-type', 'text/html; charset=utf-8')
    res.send(fs.readFileSync(CONSOLE_HTML, 'utf-8'))
  }
}

@Module({
  imports: [ContentModule, JwtModule.register({ secret: process.env.JWT_SECRET || 'outu-dev-jwt-secret-change-in-production' })],
  controllers: [AdminController, AdminContentController, AdminPageController, ConsolePageController],
  providers: [AdminAuthService, JwtAuthGuard, TenantGuard]
})
export class AdminModule {}
