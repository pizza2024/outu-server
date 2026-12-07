import { Injectable, Logger } from '@nestjs/common'
import * as https from 'https'
import { touchUser, updateUser, loadUsers } from '../user-store'

/**
 * 微信 API 请求专用通道：
 * 微信云托管容器出网经过的网关会对 api.weixin.qq.com 注入自签名证书，
 * 直接 fetch 会报 DEPTH_ZERO_SELF_SIGNED_CERT。
 * 这里对该固定域名关闭证书校验（仅影响对微信 API 的调用，不影响其他请求）。
 */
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

  /** code → openid（调微信 jscode2session，AppSecret 只存在服务端） */
  async loginByCode(
    code: string
  ): Promise<{ openid: string | null; nickname?: string; avatar?: string; error?: string }> {
    const appid = process.env.WX_APPID
    const secret = process.env.WX_SECRET
    if (!appid || !secret) {
      this.logger.error('未配置 WX_APPID / WX_SECRET')
      return { openid: null, error: '服务端未配置微信登录' }
    }
    try {
      const url =
        'https://api.weixin.qq.com/sns/jscode2session' +
        `?appid=${appid}&secret=${secret}&js_code=${encodeURIComponent(code)}&grant_type=authorization_code`
      const data = (await wxApiGet(url)) as { openid?: string; errcode?: number; errmsg?: string }
      if (!data.openid) {
        this.logger.warn(`jscode2session 失败: ${data.errcode} ${data.errmsg}`)
        return { openid: null, error: `微信登录失败（${data.errcode}: ${data.errmsg}）` }
      }
      const u = touchUser(data.openid)
      return { openid: u.openid, nickname: u.nickname, avatar: u.avatar }
    } catch (e: any) {
      const msg = e?.cause?.code || e?.message || String(e)
      this.logger.error(`jscode2session 请求异常: ${msg}`)
      return { openid: null, error: `网络异常：${msg}` }
    }
  }

  /** 部署自检：报告 Node 版本、环境变量配置、外网连通性（仅用于排查部署问题） */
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

  /** 保存头像昵称 */
  saveProfile(openid: string, profile: { nickname: string; avatar: string }) {
    if (!loadUsers()[openid]) return { ok: false, error: '用户不存在，请先登录' }
    const user = updateUser(openid, {
      nickname: profile.nickname || '',
      avatar: profile.avatar || ''
    })
    return { ok: !!user }
  }
}
