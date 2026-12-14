import { Body, Controller, Get, Headers, Param, Post, Query, UnauthorizedException } from '@nestjs/common'
import { ContentService } from './content.service'

@Controller('api')
export class ContentController {
  constructor(private readonly content: ContentService) {}

  private checkToken(token: string) {
    const expected = process.env.API_TOKEN
    if (expected && token !== expected) {
      throw new UnauthorizedException({ error: '接口鉴权失败' })
    }
  }

  @Get('home/feed')
  feed(@Query('page') page?: string) {
    return this.content.homeFeed(Math.max(1, Number(page) || 1))
  }

  @Get('home/modules')
  homeModules() {
    return { items: this.content.homeModules() }
  }

  @Get('regions')
  regions() {
    return {
      regions: this.content.regions,
      destinations: this.content.destinations
    }
  }

  @Get('routes')
  routes(@Query('region') region?: string, @Query('destination') destination?: string) {
    return { items: this.content.routeList(region, destination) }
  }

  @Get('routes/:id')
  routeDetail(@Param('id') id: string) {
    const route = this.content.routeDetail(id)
    if (!route) return { error: '行程不存在' }
    return route
  }

  @Get('notes')
  async notes(@Query('tab') tab?: string, @Query('openid') openid?: string) {
    return { items: await this.content.noteList(tab || 'featured', openid) }
  }

  @Get('notes/:id')
  noteDetail(@Param('id') id: string) {
    const note = this.content.noteDetail(id)
    if (!note) return { error: '笔记不存在' }
    return note
  }

  @Get('group-products')
  groupProducts(@Query('cat') cat?: string, @Query('days') days?: string, @Query('month') month?: string) {
    return { items: this.content.groupList(cat, days, month) }
  }

  @Get('search')
  search(@Query('q') q?: string) {
    return this.content.search(q || '')
  }

  @Get('site-config')
  siteConfig() {
    return this.content.site
  }

  /* ===== 用户互动（openid 来自登录后的本地存储，MVP 级别鉴权） ===== */

  @Get('interaction')
  interaction(@Query('openid') openid?: string) {
    if (!openid) return { error: '缺少 openid' }
    return this.content.interaction(openid)
  }

  @Post('notes/:id/like')
  likeNote(
    @Headers('x-outu-token') token: string,
    @Param('id') id: string,
    @Body() body: { openid?: string }
  ) {
    this.checkToken(token)
    if (!body?.openid) return { ok: false, error: '缺少 openid' }
    return this.content.likeNote(body.openid, id)
  }

  @Post('routes/:id/favorite')
  favoriteRoute(
    @Headers('x-outu-token') token: string,
    @Param('id') id: string,
    @Body() body: { openid?: string }
  ) {
    this.checkToken(token)
    if (!body?.openid) return { ok: false, error: '缺少 openid' }
    return this.content.favoriteRoute(body.openid, id)
  }

  @Post('accounts/:name/follow')
  followAccount(
    @Headers('x-outu-token') token: string,
    @Param('name') name: string,
    @Body() body: { openid?: string }
  ) {
    this.checkToken(token)
    if (!body?.openid) return { ok: false, error: '缺少 openid' }
    return this.content.followAccount(body.openid, decodeURIComponent(name))
  }

  @Post('terms/agree')
  agreeTerms(@Headers('x-outu-token') token: string, @Body() body: { openid?: string }) {
    this.checkToken(token)
    if (!body?.openid) return { ok: false, error: '缺少 openid' }
    return this.content.agreeTerms(body.openid)
  }
}
