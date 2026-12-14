import { Injectable, Logger, UnauthorizedException } from '@nestjs/common'
import { JwtService } from '@nestjs/jwt'
import * as https from 'https'
import { hashPassword, verifyPassword } from '../common/password'
import { PrismaService } from '../prisma/prisma.service'
import { touchUser, updateUser, loadUsers } from '../user-store'

const WX_API_AGENT = new https.Agent({ rejectUnauthorized: false })

function wxApiGet(url: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { agent: WX_API_AGENT, timeout: 10000 }, (res) => {
      let raw = ''
      res.on('data', (chunk) => (raw += chunk))
      res.on('end', () => {
        try {
          resolve(JSON.parse(raw))
        } catch {
          reject(new Error(`微信接口返回非 JSON（HTTP ${res.statusCode}）`))
        }
      })
    })
    req.on('timeout', () => req.destroy(new Error('ETIMEDOUT')))
    req.on('error', reject)
  })
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name)

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService
  ) {}

  private issueTokens(user: { id: string; phone: string | null; isPlatformAdmin: boolean }) {
    const payload = { sub: user.id, phone: user.phone, isPlatformAdmin: user.isPlatformAdmin }
    return {
      access_token: this.jwt.sign(payload),
      refresh_token: this.jwt.sign(payload, {
        secret: process.env.JWT_REFRESH_SECRET || 'outu-dev-refresh-secret-change-in-production',
        expiresIn: Number(process.env.JWT_REFRESH_TTL_SECONDS || 2592000)
      }),
      expires_in: Number(process.env.JWT_ACCESS_TTL_SECONDS || 7200)
    }
  }

  async buildSession(userId: string, legacyOpenid?: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        wechatBindings: { take: 1 },
        memberships: {
          where: { status: 'active' },
          include: { tenant: true, team: true }
        }
      }
    })
    if (!user || user.status !== 'active') throw new UnauthorizedException({ error: '账号不存在或已停用' })
    const openid = legacyOpenid || user.wechatBindings?.[0]?.openid || ''
    return {
      openid,
      user_id: user.id,
      phone: user.phone,
      nickname: user.nickname,
      avatar: user.avatar,
      is_platform_admin: user.isPlatformAdmin,
      must_change_password: user.mustChangePassword,
      memberships: user.memberships
        .filter((m) => m.tenant.status === 'active')
        .map((m) => ({
          tenant_id: m.tenantId,
          tenant_name: m.tenant.name,
          brand_color: m.tenant.brandColor,
          team_id: m.teamId,
          team_name: m.team?.name || '',
          role: m.role
        })),
      ...this.issueTokens(user)
    }
  }

  async loginByWechatCode(code: string) {
    const appid = process.env.WX_APPID
    const secret = process.env.WX_SECRET
    if (!appid || !secret) {
      this.logger.error('未配置 WX_APPID / WX_SECRET')
      return { openid: null, error: '服务端未配置微信登录，可在演示环境使用手机号登录' }
    }
    try {
      const url =
        'https://api.weixin.qq.com/sns/jscode2session' +
        `?appid=${appid}&secret=${secret}&js_code=${encodeURIComponent(code)}&grant_type=authorization_code`
      const data = (await wxApiGet(url)) as { openid?: string; unionid?: string; errcode?: number; errmsg?: string }
      if (!data.openid) {
        this.logger.warn(`jscode2session 失败: ${data.errcode} ${data.errmsg}`)
        return { openid: null, error: `微信登录失败（${data.errcode}: ${data.errmsg}）` }
      }

      const legacy = await touchUser(data.openid)
      const binding = await this.prisma.wechatBinding.findUnique({
        where: { appid_openid: { appid, openid: data.openid } }
      })
      let userId = binding?.userId
      if (!userId) {
        const created = await this.prisma.user.create({
          data: {
            nickname: legacy.nickname || `旅行者${data.openid.slice(-4)}`,
            avatar: legacy.avatar || '',
            wechatBindings: { create: { appid, openid: data.openid, unionid: data.unionid } }
          }
        })
        userId = created.id
      }
      return this.buildSession(userId, data.openid)
    } catch (e: any) {
      const msg = e?.cause?.code || e?.message || String(e)
      this.logger.error(`jscode2session 请求异常: ${msg}`)
      return { openid: null, error: `网络异常：${msg}` }
    }
  }

  async loginByPassword(phone: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { phone },
      include: { wechatBindings: { take: 1 } }
    })
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return { error: '手机号或密码错误' }
    }
    if (user.status !== 'active') return { error: '账号已停用，请联系管理员' }
    return this.buildSession(user.id, user.wechatBindings[0]?.openid)
  }

  async refresh(refreshToken: string) {
    try {
      const payload = this.jwt.verify(refreshToken, {
        secret: process.env.JWT_REFRESH_SECRET || 'outu-dev-refresh-secret-change-in-production'
      })
      return this.buildSession(payload.sub)
    } catch {
      throw new UnauthorizedException({ error: '刷新令牌无效，请重新登录' })
    }
  }

  async changePassword(userId: string, oldPassword: string, newPassword: string) {
    if (!newPassword || newPassword.length < 6) return { ok: false, error: '新密码至少 6 位' }
    const user = await this.prisma.user.findUnique({ where: { id: userId } })
    if (!user) return { ok: false, error: '用户不存在' }
    if (user.passwordHash && !verifyPassword(oldPassword, user.passwordHash)) {
      return { ok: false, error: '原密码错误' }
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: hashPassword(newPassword), mustChangePassword: false }
    })
    // 返回新会话：旧 token 里带有 mustChangePassword 标记，必须换发
    return this.buildSession(userId)
  }

  async selfCheck() {
    const result: Record<string, any> = {
      node: process.version,
      has_fetch: typeof fetch === 'function',
      wx_appid_set: !!process.env.WX_APPID,
      wx_secret_set: !!process.env.WX_SECRET,
      wechat_api: '未测试'
    }
    try {
      await wxApiGet('https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=invalid&secret=invalid')
      result.wechat_api = '可达（微信应答正常）'
    } catch (e: any) {
      result.wechat_api = `不可达：${e?.cause?.code || e?.message || String(e)}`
    }
    return result
  }

  async saveProfile(userId: string, openid: string | undefined, profile: { nickname: string; avatar: string }) {
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(profile.nickname ? { nickname: profile.nickname } : {}),
        ...(profile.avatar ? { avatar: profile.avatar } : {})
      }
    }).catch(() => null)
    if (openid && (await loadUsers())[openid]) {
      const user = await updateUser(openid, {
        ...(profile.nickname ? { nickname: profile.nickname } : {}),
        ...(profile.avatar ? { avatar: profile.avatar } : {})
      })
      return { ok: !!user }
    }
    return { ok: true }
  }
}
