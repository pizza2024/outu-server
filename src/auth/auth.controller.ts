import { Body, Controller, Get, Headers, Post, UnauthorizedException, UseGuards } from '@nestjs/common'
import { CurrentUser } from '../common/decorators'
import { JwtAuthGuard } from '../common/jwt-auth.guard'
import { AuthService } from './auth.service'

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  async login(
    @Headers('x-outu-token') token: string,
    @Body() body: { code?: string }
  ) {
    this.checkLegacyToken(token)
    if (!body?.code) return { openid: null, error: '缺少 code' }
    return this.authService.loginByWechatCode(body.code)
  }

  @Post('password-login')
  async passwordLogin(@Body() body: { phone?: string; password?: string }) {
    if (!body?.phone || !body?.password) return { error: '请输入手机号和密码' }
    return this.authService.loginByPassword(body.phone.trim(), body.password)
  }

  @Post('refresh')
  async refresh(@Body() body: { refresh_token?: string }) {
    if (!body?.refresh_token) throw new UnauthorizedException({ error: '缺少刷新令牌' })
    return this.authService.refresh(body.refresh_token)
  }

  @Get('me')
  @UseGuards(JwtAuthGuard)
  async me(@CurrentUser() user: { id: string }) {
    return this.authService.buildSession(user.id)
  }

  @Post('change-password')
  @UseGuards(JwtAuthGuard)
  async changePassword(
    @CurrentUser() user: { id: string },
    @Body() body: { old_password?: string; new_password?: string }
  ) {
    return this.authService.changePassword(user.id, body?.old_password || '', body?.new_password || '')
  }

  @Post('check')
  async check(@Headers('x-outu-token') token: string) {
    this.checkLegacyToken(token)
    return this.authService.selfCheck()
  }

  @Post('profile')
  @UseGuards(JwtAuthGuard)
  async saveProfile(
    @CurrentUser() user: { id: string },
    @Body() body: { openid?: string; nickname?: string; avatar?: string }
  ) {
    return this.authService.saveProfile(user.id, body?.openid, {
      nickname: body?.nickname || '',
      avatar: body?.avatar || ''
    })
  }

  private checkLegacyToken(token: string) {
    const expected = process.env.API_TOKEN
    if (expected && token !== expected) {
      throw new UnauthorizedException({ error: '接口鉴权失败' })
    }
  }
}
