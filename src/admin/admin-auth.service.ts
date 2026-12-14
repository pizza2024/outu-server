import { Injectable, Logger, UnauthorizedException } from '@nestjs/common'
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'crypto'

/**
 * 管理台鉴权：单账号，账号密码来自环境变量；
 * 密码不落盘，仅比对 scrypt 哈希（ salts 内置，防彩虹表够用）。
 * token 存内存，默认 24h 过期，服务重启需重新登录。
 */
@Injectable()
export class AdminAuthService {
  private readonly logger = new Logger(AdminAuthService.name)
  private readonly tokens = new Map<string, number>() // token -> expireAt(ms)
  private readonly attempts = new Map<string, { count: number; resetAt: number }>()

  private get user(): string {
    return process.env.ADMIN_USER || ''
  }
  private get password(): string {
    return process.env.ADMIN_PASSWORD || ''
  }

  private hash(pwd: string): Buffer {
    return scryptSync(pwd, 'outu-admin-v1', 32)
  }

  /** 登录：限流（同 IP 10 分钟 10 次）+ 哈希比对，成功返回 token */
  login(ip: string, username: string, password: string): { token?: string; error?: string } {
    const now = Date.now()
    const rec = this.attempts.get(ip)
    if (rec && rec.resetAt > now && rec.count >= 10) {
      return { error: '尝试次数过多，请 10 分钟后再试' }
    }

    const ok =
      !!this.user && !!this.password &&
      username === this.user &&
      timingSafeEqual(this.hash(password), this.hash(this.password))

    if (!ok) {
      const next = rec && rec.resetAt > now ? { count: rec.count + 1, resetAt: rec.resetAt } : { count: 1, resetAt: now + 600_000 }
      this.attempts.set(ip, next)
      this.logger.warn(`[管理台] 登录失败（${ip}，第 ${next.count} 次）`)
      return { error: '账号或密码错误' }
    }

    this.attempts.delete(ip)
    const token = randomBytes(24).toString('hex')
    const ttl = Number(process.env.ADMIN_TOKEN_TTL_SECONDS || 86400) * 1000
    this.tokens.set(token, now + ttl)
    this.logger.log(`[管理台] 登录成功（${ip}）`)
    return { token }
  }

  assertToken(token?: string) {
    if (!token) throw new UnauthorizedException({ error: '未登录' })
    const expireAt = this.tokens.get(token)
    if (!expireAt || expireAt < Date.now()) {
      this.tokens.delete(token)
      throw new UnauthorizedException({ error: '登录已过期' })
    }
  }

  logout(token: string) {
    this.tokens.delete(token)
  }
}
