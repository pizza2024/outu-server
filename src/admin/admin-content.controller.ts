import {
  BadRequestException, Body, Controller, Delete, Get, Param, Post, Put, Req, Res, UploadedFile, UseGuards, UseInterceptors
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { Response } from 'express'
import { PLATFORM_ADMIN } from '../common/decorators'
import { JwtAuthGuard } from '../common/jwt-auth.guard'
import { TenantGuard } from '../common/tenant.guard'
import { ContentService } from '../content/content.service'
import { CONTENT_FILES, ContentFile } from '../content/content-store'

/** 统一后台内容管理接口：复用 ContentService，改用平台超管 JWT 鉴权 */
@Controller('api/admin')
@UseGuards(JwtAuthGuard, TenantGuard)
@PLATFORM_ADMIN()
export class AdminContentController {
  constructor(private readonly content: ContentService) {}

  @Get('content')
  bundle() {
    return this.content.exportBundle()
  }

  @Put('content/:file')
  async replaceFile(@Param('file') file: string, @Body() body: any, @Req() req: any) {
    if (!CONTENT_FILES.includes(file as ContentFile)) {
      throw new BadRequestException({ error: `未知内容文件：${file}` })
    }
    try {
      await this.content.replaceFile(file as ContentFile, body?.data ?? body, req.user?.id)
      return { ok: true, status: process.env.CONTENT_STORAGE === 'json' ? 'published' : 'draft' }
    } catch (e: any) {
      throw new BadRequestException({ error: e?.message || String(e) })
    }
  }

  @Post('publish')
  publish(@Body() body: { note?: string }, @Req() req: any) {
    return this.content.publish(req.user?.id, body?.note || '')
  }

  @Get('releases')
  releases() {
    return this.content.releases()
  }

  @Post('schedule-publish')
  schedulePublish(@Body() body: { publish_at?: string; note?: string }, @Req() req: any) {
    if (!body?.publish_at || Number.isNaN(new Date(body.publish_at).getTime())) throw new BadRequestException({ error: 'publish_at 无效' })
    return this.content.schedulePublish(new Date(body.publish_at), req.user?.id, body.note || '')
  }

  @Get('trash')
  trash() {
    return this.content.trash()
  }

  @Post('trash/:id/restore')
  restoreTrash(@Param('id') id: string, @Req() req: any) {
    return this.content.restoreTrash(id, req.user?.id)
  }

  @Post('locks')
  lock(@Body() body: { file?: string; item_id?: string }, @Req() req: any) {
    if (!body?.file || !body?.item_id) throw new BadRequestException({ error: '缺少 file 或 item_id' })
    return this.content.acquireLock(body.file, body.item_id, req.user.id)
  }

  @Delete('locks')
  unlock(@Body() body: { file?: string; item_id?: string }, @Req() req: any) {
    if (!body?.file || !body?.item_id) throw new BadRequestException({ error: '缺少 file 或 item_id' })
    return this.content.releaseLock(body.file, body.item_id, req.user.id)
  }

  @Get('releases/:id')
  release(@Param('id') id: string) {
    return this.content.release(id)
  }

  @Post('rollback/:id')
  rollback(@Param('id') id: string, @Req() req: any) {
    return this.content.rollback(id, req.user?.id)
  }

  @Get('images')
  images() {
    return this.content.listImageKeys()
  }

  @Post('images')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024 } }))
  async uploadImage(@UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException({ error: '缺少文件' })
    const key = file.originalname
      .replace(/\.[a-z0-9]+$/i, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
    try {
      await this.content.saveImage(key, file.buffer)
      return { ok: true, key }
    } catch (e: any) {
      throw new BadRequestException({ error: e?.message || String(e) })
    }
  }

  @Get('img/:key')
  async imagePreview(@Param('key') key: string, @Res() res: Response) {
    const safe = key.replace(/\.webp$/i, '').replace(/[^a-zA-Z0-9-]/g, '')
    try {
      const buf = await this.content.readImage(safe)
      res.setHeader('content-type', 'image/webp')
      res.setHeader('cache-control', 'private, max-age=3600')
      res.send(buf)
    } catch {
      res.status(404).json({ error: '图片不存在' })
    }
  }

  @Get('export')
  exportBackup(@Res() res: Response) {
    const bundle = this.content.exportBundle()
    res.setHeader('content-type', 'application/json; charset=utf-8')
    res.setHeader('content-disposition', `attachment; filename="outu-content-${new Date().toISOString().slice(0, 10)}.json"`)
    res.send(JSON.stringify({ exported_at: new Date().toISOString(), version: 1, ...bundle }, null, 2))
  }
}
