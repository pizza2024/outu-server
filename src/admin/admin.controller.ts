import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Put,
  Res,
  UploadedFile,
  UseInterceptors,
  BadRequestException
} from '@nestjs/common'
import { FileInterceptor } from '@nestjs/platform-express'
import { Response } from 'express'
import { AdminAuthService } from './admin-auth.service'
import { ContentService } from '../content/content.service'
import { CONTENT_FILES, ContentFile } from '../content/content-store'

@Controller('admin/api')
export class AdminController {
  constructor(
    private readonly auth: AdminAuthService,
    private readonly content: ContentService
  ) {}

  private clientIp(headers: Record<string, string | undefined>): string {
    return (headers['x-real-ip'] || headers['x-forwarded-for']?.split(',')[0] || '').trim()
  }

  @Post('login')
  login(
    @Headers() headers: Record<string, string | undefined>,
    @Res({ passthrough: true }) res: Response,
    @Body() body: { username?: string; password?: string }
  ) {
    const result = this.auth.login(this.clientIp(headers), body?.username || '', body?.password || '')
    if (result.token) {
      const ttl = Number(process.env.ADMIN_TOKEN_TTL_SECONDS || 86400)
      // 同时下发 HttpOnly Cookie：管理台 <img> 缩略图无法带请求头，靠 Cookie 鉴权
      res.setHeader(
        'set-cookie',
        `outu_admin_token=${encodeURIComponent(result.token)}; Path=/admin; HttpOnly; SameSite=Lax; Max-Age=${ttl}`
      )
    }
    return result
  }

  @Post('logout')
  logout(@Headers() headers: Record<string, string | undefined>, @Res({ passthrough: true }) res: Response) {
    this.auth.assertToken(this.tokenOf(headers))
    this.auth.logout(this.tokenOf(headers) as string)
    res.setHeader('set-cookie', 'outu_admin_token=; Path=/admin; HttpOnly; SameSite=Lax; Max-Age=0')
    return { ok: true }
  }

  /** 鉴权 token 取法：优先 Authorization: Bearer，其次 HttpOnly Cookie（<img> 等无法带头部的请求） */
  private tokenOf(headers: Record<string, string | undefined>): string | undefined {
    const bearer = headers['authorization']?.replace(/^Bearer\s+/i, '')
    if (bearer) return bearer
    const m = (headers['cookie'] || '').match(/(?:^|;\s*)outu_admin_token=([^;]+)/)
    return m ? decodeURIComponent(m[1]) : undefined
  }

  /** 完整内容包（六份） */
  @Get('content')
  contentBundle(@Headers() headers: Record<string, string | undefined>) {
    this.auth.assertToken(this.tokenOf(headers))
    return this.content.exportBundle()
  }

  /** 整体替换某份内容（服务端校验，坏数据拒绝写入） */
  @Put('content/:file')
  async replaceFile(
    @Headers() headers: Record<string, string | undefined>,
    @Param('file') file: string,
    @Body() body: any
  ) {
    this.auth.assertToken(this.tokenOf(headers))
    if (!CONTENT_FILES.includes(file as ContentFile)) {
      throw new BadRequestException({ error: `未知内容文件：${file}（可选：${CONTENT_FILES.join(' / ')}）` })
    }
    const data = body?.data ?? body
    try {
      await this.content.replaceFile(file as ContentFile, data)
      return { ok: true }
    } catch (e: any) {
      throw new BadRequestException({ error: e?.message || String(e) })
    }
  }

  /** 图片上传：multipart，字段名 file；键名取文件名（小写、去扩展），存为 webp */
  @Post('images')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 8 * 1024 * 1024 } }))
  async uploadImage(
    @Headers() headers: Record<string, string | undefined>,
    @UploadedFile() file?: Express.Multer.File
  ) {
    this.auth.assertToken(this.tokenOf(headers))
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

  /** 已有图片键名列表 */
  @Get('images')
  images(@Headers() headers: Record<string, string | undefined>) {
    this.auth.assertToken(this.tokenOf(headers))
    return this.content.listImageKeys()
  }

  /** 图片预览：云存储模式从云存储拉流，本地模式读前端 assets（管理台缩略图用） */
  @Get('img/:key')
  async imagePreview(
    @Headers() headers: Record<string, string | undefined>,
    @Param('key') key: string,
    @Res() res: Response
  ) {
    this.auth.assertToken(this.tokenOf(headers))
    const safe = key.replace(/\.webp$/i, '').replace(/[^a-zA-Z0-9-]/g, '')
    try {
      const buf = await this.content.readImage(safe)
      res.setHeader('content-type', 'image/webp')
      res.setHeader('cache-control', 'private, max-age=3600')
      res.send(buf)
    } catch (e: any) {
      res.status(404).json({ error: e?.message || '图片不存在' })
    }
  }

  /** 导出备份：完整内容包 JSON 下载 */
  @Get('export')
  exportBackup(@Headers() headers: Record<string, string | undefined>, @Res() res: Response) {
    this.auth.assertToken(this.tokenOf(headers))
    const bundle = this.content.exportBundle()
    res.setHeader('content-type', 'application/json; charset=utf-8')
    res.setHeader('content-disposition', `attachment; filename="outu-content-${new Date().toISOString().slice(0, 10)}.json"`)
    res.send(JSON.stringify({ exported_at: new Date().toISOString(), version: 1, ...bundle }, null, 2))
  }
}
