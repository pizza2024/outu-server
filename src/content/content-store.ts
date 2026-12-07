import { Injectable, Logger } from '@nestjs/common'
import * as fs from 'fs'
import * as https from 'https'
import * as path from 'path'

/** 内容包七份文件的统一键名（与 data/content/*.json 对应） */
export type ContentFile = 'regions' | 'destinations' | 'routes' | 'notes' | 'group-products' | 'site' | 'home'

export const CONTENT_FILES: ContentFile[] = ['regions', 'destinations', 'routes', 'notes', 'group-products', 'site', 'home']

export function jsonName(file: ContentFile): string {
  return `${file}.json`
}

export interface ContentBundle {
  regions: any
  destinations: any
  routes: any
  notes: any
  groupProducts: any
  site: any
  home: any
}

/**
 * 内容存储抽象：微信云开发云存储（生产）/ 本地 JSON（开发降级）。
 * 未配置 CLOUD_ENV 时自动选择本地实现。
 */
export interface ContentStore {
  readonly kind: string
  load(): Promise<ContentBundle>
  saveFile(file: ContentFile, data: any): Promise<void>
  putImage(key: string, buffer: Buffer): Promise<void>
  listImages(): Promise<string[]>
  readImage(key: string): Promise<Buffer>
}

const CONTENT_DIR = path.join(process.cwd(), 'data', 'content')

export class LocalContentStore implements ContentStore {
  readonly kind = 'local'

  private read(file: ContentFile): any {
    return JSON.parse(fs.readFileSync(path.join(CONTENT_DIR, jsonName(file)), 'utf-8'))
  }

  async load(): Promise<ContentBundle> {
    return {
      regions: this.read('regions'),
      destinations: this.read('destinations'),
      routes: this.read('routes'),
      notes: this.read('notes'),
      groupProducts: this.read('group-products'),
      site: this.read('site'),
      home: this.read('home')
    }
  }

  async saveFile(file: ContentFile, data: any): Promise<void> {
    fs.mkdirSync(CONTENT_DIR, { recursive: true })
    fs.writeFileSync(path.join(CONTENT_DIR, jsonName(file)), JSON.stringify(data, null, 2))
  }

  async putImage(key: string, buffer: Buffer): Promise<void> {
    throw new Error('本地降级模式不支持图片上传：请配置 CLOUD_ENV')
  }

  async listImages(): Promise<string[]> {
    const dir = path.resolve(process.cwd(), '..', 'outu', 'src', 'assets', 'content')
    if (!fs.existsSync(dir)) return []
    return fs
      .readdirSync(dir)
      .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
      .map((f) => f.replace(/\.(jpe?g|png|webp)$/i, ''))
  }

  async readImage(key: string): Promise<Buffer> {
    const dir = path.resolve(process.cwd(), '..', 'outu', 'src', 'assets', 'content')
    // 本地打包图已切换为 jpg（iOS 真机不解析本地 webp），兼容旧的 webp
    const file = ['jpg', 'jpeg', 'png', 'webp']
      .map((ext) => path.join(dir, `${key}.${ext}`))
      .find((f) => fs.existsSync(f))
    if (!file) throw new Error(`本地图片不存在：${key}`)
    return fs.readFileSync(file)
  }
}

/**
 * 微信 API 请求专用通道：
 * 微信云托管容器出网经过的网关会对 api.weixin.qq.com 注入自签名证书，
 * 直接 fetch 会报 DEPTH_ZERO_SELF_SIGNED_CERT。
 * 这里对该域名关闭证书校验（仅影响对微信 API 的调用，不影响其他请求）。
 */
const WX_API_AGENT = new https.Agent({ rejectUnauthorized: false })

function wxApiGet(url: string): Promise<any> {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { agent: WX_API_AGENT, timeout: 15000 }, (res) => {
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

function wxApiPost(url: string, body: unknown): Promise<any> {
  return new Promise((resolve, reject) => {
    const payload = JSON.stringify(body)
    const req = https.request(
      url,
      {
        method: 'POST',
        agent: WX_API_AGENT,
        timeout: 15000,
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }
      },
      (res) => {
        let raw = ''
        res.on('data', (chunk) => (raw += chunk))
        res.on('end', () => {
          try {
            resolve(JSON.parse(raw))
          } catch {
            reject(new Error(`微信接口返回非 JSON（HTTP ${res.statusCode}）`))
          }
        })
      }
    )
    req.on('timeout', () => req.destroy(new Error('ETIMEDOUT')))
    req.on('error', reject)
    req.write(payload)
    req.end()
  })
}

/**
 * 向云存储上传回调地址 POST 文件（multipart/form-data，字段名与顺序按官方文档）：
 *   key / Signature(authorization) / x-cos-security-token(token) / x-cos-meta-fileid(cos_file_id) / file
 */
function cloudUpload(url: string, fields: Record<string, string>, file: Buffer | string): Promise<void> {
  const boundary = '----OutuBoundary' + Date.now().toString(16)
  const parts: Buffer[] = []
  for (const [name, value] of Object.entries(fields)) {
    parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${name}"\r\n\r\n${value}\r\n`))
  }
  parts.push(
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="file"\r\nContent-Type: application/octet-stream\r\n\r\n`)
  )
  parts.push(Buffer.isBuffer(file) ? file : Buffer.from(file))
  parts.push(Buffer.from(`\r\n--${boundary}--\r\n`))
  const body = Buffer.concat(parts)
  return new Promise((resolve, reject) => {
    const req = https.request(
      url,
      {
        method: 'POST',
        timeout: 60000,
        headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}`, 'Content-Length': body.length }
      },
      (res) => {
        let raw = ''
        res.on('data', (chunk) => (raw += chunk))
        res.on('end', () => {
          if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) return resolve()
          reject(new Error(`云存储上传失败（HTTP ${res.statusCode}）：${raw.slice(0, 300)}`))
        })
      }
    )
    req.on('timeout', () => req.destroy(new Error('ETIMEDOUT')))
    req.on('error', reject)
    req.write(body)
    req.end()
  })
}

function downloadBuffer(url: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: 30000 }, (res) => {
      if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        res.resume()
        return downloadBuffer(res.headers.location).then(resolve, reject)
      }
      if (res.statusCode !== 200) {
        res.resume()
        return reject(new Error(`下载失败（HTTP ${res.statusCode}）`))
      }
      const chunks: Buffer[] = []
      res.on('data', (chunk) => chunks.push(chunk))
      res.on('end', () => resolve(Buffer.concat(chunks)))
    })
    req.on('timeout', () => req.destroy(new Error('ETIMEDOUT')))
    req.on('error', reject)
  })
}

/** 云存储 fileid 前缀：cloud://{env}. */
function cloudId(env: string, bucket: string, remotePath: string): string {
  return `cloud://${env}.${bucket}/${remotePath}`
}

/**
 * 云开发云存储内容存储（生产）。
 * 走微信云开发 HTTP API（uploadfile / batchdownloadfile / batchdeletefile），
 * 用 WX_APPID/WX_SECRET 换 access_token 并缓存（提前 5 分钟过期刷新）。
 * 图片清单维护在云存储的 images/index.json（云存储无列表 API）。
 * bucket 名启动时经 uploadfile 凭证自动发现（见 ensureBucket）。
 * 小程序端图片直链基址由 discoverImageBase() 发现：https://{bucket}-{appid}.tcb.qcloud.la/images
 */
export class CloudStorageStore implements ContentStore {
  readonly kind = 'cloudstorage'
  private readonly logger = new Logger(CloudStorageStore.name)
  private readonly env: string
  private token: { value: string; expiresAt: number } | null = null
  private bucket: string | null = null

  constructor() {
    this.env = process.env.CLOUD_ENV as string
  }

  /** access_token 缓存获取（云开发 API 与小程序全局 token 共用） */
  private async getAccessToken(): Promise<string> {
    if (this.token && Date.now() < this.token.expiresAt) return this.token.value
    const appid = process.env.WX_APPID as string
    const secret = process.env.WX_SECRET as string
    const data = await wxApiGet(
      `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${appid}&secret=${secret}`
    )
    if (!data.access_token) {
      throw new Error(`获取 access_token 失败：${data.errcode} ${data.errmsg}`)
    }
    const ttl = Math.max(60, Number(data.expires_in) || 7200)
    this.token = { value: data.access_token, expiresAt: Date.now() + (ttl - 300) * 1000 }
    return this.token.value
  }

  private async apiPost(api: string, body: unknown): Promise<any> {
    const token = await this.getAccessToken()
    const data = await wxApiPost(`https://api.weixin.qq.com/tcb/${api}?access_token=${token}`, {
      env: this.env,
      ...(body as object)
    })
    if (data.errcode !== undefined && data.errcode !== 0) {
      throw new Error(`云开发 ${api} 失败：${data.errcode} ${data.errmsg}`)
    }
    return data
  }

  /** 上传任意文件到云存储（uploadfile 拿临时凭证 + multipart POST 二进制） */
  async uploadRaw(remotePath: string, body: Buffer | string): Promise<void> {
    const data = await this.apiPost('uploadfile', { path: remotePath })
    await cloudUpload(
      data.url,
      {
        key: remotePath,
        Signature: data.authorization,
        'x-cos-security-token': data.token,
        'x-cos-meta-fileid': data.cos_file_id
      },
      body
    )
  }

  /**
   * 云存储 bucket 名自动发现。
   * batchdownloadfile 只认长格式 fileid（cloud://{env}.{bucket}/{path}），
   * bucket 无法从环境 ID 推导，从 uploadfile 返回的 file_id 解析（只取凭证不上传文件）。
   */
  private async ensureBucket(): Promise<string> {
    if (this.bucket) return this.bucket
    const data = await this.apiPost('uploadfile', { path: 'images/index.json' })
    const m = /^cloud:\/\/[^.]+\.([^/]+)\//.exec(data.file_id || '')
    if (!m) throw new Error(`无法从 file_id 解析 bucket：${data.file_id}`)
    this.bucket = m[1]
    return this.bucket
  }

  /** 批量取下载链接并拉取内容（长格式 fileid → download_url） */
  private async downloadMany(remotePaths: string[], maxAge = 600): Promise<Map<string, { buffer: Buffer; url: string }>> {
    const bucket = await this.ensureBucket()
    const data = await this.apiPost('batchdownloadfile', {
      file_list: remotePaths.map((p) => ({ fileid: cloudId(this.env, bucket, p), max_age: maxAge }))
    })
    const out = new Map<string, { buffer: Buffer; url: string }>()
    const list: any[] = data.file_list || []
    await Promise.all(
      list.map(async (item) => {
        const p = String(item.fileid).replace(/^cloud:\/\/[^.]+\.[^/]+\//, '')
        if (item.status !== 0 || !item.download_url) {
          throw new Error(`云存储文件不可读：${p}（${item.status} ${item.errmsg}）`)
        }
        out.set(p, { buffer: await downloadBuffer(item.download_url), url: item.download_url })
      })
    )
    return out
  }

  /**
   * 发现公网图片直链基址（小程序 __IMAGE_BASE__ 用）：
   * https://{bucket}-{appid}.tcb.qcloud.la/images
   * 需要云存储权限「所有用户可读」才能公网直接访问。
   */
  async discoverImageBase(): Promise<string> {
    const files = await this.downloadMany(['images/index.json'])
    const url = files.get('images/index.json')?.url
    if (!url) throw new Error('无法发现图片基址')
    return url.replace(/\/images\/index\.json.*$/, '/images')
  }

  async load(): Promise<ContentBundle> {
    const paths = CONTENT_FILES.map((f) => `content/${jsonName(f)}`)
    const buffers = await this.downloadMany(paths)
    const bundle = {} as ContentBundle
    for (const file of CONTENT_FILES) {
      const key = file === 'group-products' ? 'groupProducts' : file
      ;(bundle as any)[key] = JSON.parse(buffers.get(`content/${jsonName(file)}`)!.buffer.toString())
    }
    return bundle
  }

  async saveFile(file: ContentFile, data: any): Promise<void> {
    await this.uploadRaw(`content/${jsonName(file)}`, JSON.stringify(data, null, 2))
  }

  async putImage(key: string, buffer: Buffer): Promise<void> {
    await this.uploadRaw(`images/${key}.webp`, buffer)
    const manifest = await this.readManifest()
    if (!manifest.includes(key)) {
      manifest.push(key)
      await this.uploadRaw('images/index.json', JSON.stringify(manifest, null, 2))
    }
  }

  async listImages(): Promise<string[]> {
    return this.readManifest()
  }

  async readImage(key: string): Promise<Buffer> {
    const buffers = await this.downloadMany([`images/${key}.webp`])
    const file = buffers.get(`images/${key}.webp`)
    if (!file) throw new Error(`图片不存在：${key}`)
    return file.buffer
  }

  /** 图片键清单（images/index.json，不存在视为空清单） */
  private async readManifest(): Promise<string[]> {
    try {
      const buffers = await this.downloadMany(['images/index.json'])
      const raw = buffers.get('images/index.json')
      if (!raw) return []
      const list = JSON.parse(raw.buffer.toString())
      return Array.isArray(list) ? list.filter((k) => typeof k === 'string') : []
    } catch (e: any) {
      this.logger.warn(`[图片清单] 读取失败，按空清单处理：${e?.message || e}`)
      return []
    }
  }
}

export function createContentStore(): ContentStore {
  if (process.env.CLOUD_ENV && process.env.WX_APPID && process.env.WX_SECRET) {
    return new CloudStorageStore()
  }
  return new LocalContentStore()
}
