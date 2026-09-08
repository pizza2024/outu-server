import { Injectable, Logger } from '@nestjs/common'
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import * as path from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

/** CLI bundle 绝对路径（随 @fly-ai/flyai-cli 安装到 node_modules） */
const CLI_BUNDLE = (() => {
  try {
    const pkgDir = path.dirname(require.resolve('@fly-ai/flyai-cli/package.json'))
    const bundle = path.join(pkgDir, 'dist', 'flyai-bundle.cjs')
    return existsSync(bundle) ? bundle : ''
  } catch {
    return ''
  }
})()

export interface FlightOption {
  type: 'flight'
  airline: string
  flightNo: string
  from: string
  fromStation: string
  fromTime: string
  to: string
  toStation: string
  toTime: string
  seatClass: string
  journeyType: string
  duration: string
  price: string
  bookingUrl: string
}

export interface HotelOption {
  type: 'hotel'
  name: string
  address: string
  price: string
  rating: string
  star: string
  brandName: string
  imageUrl: string
  latitude: number
  longitude: number
  bookingUrl: string
  shId: string
}

export interface PoiOption {
  type: 'poi'
  name: string
  address: string
  category: string
  description: string
  freePoiStatus: string
  rank: string
  imageUrl: string
  latitude: number
  longitude: number
  bookingUrl: string
  id: string
}

/**
 * 飞猪 FlyAI 搜索：以子进程调用官方 flyai CLI（streamable_http MCP），
 * 解析 stdout 单行 JSON 并归一化为精简字段。
 * 运行需 Node >=18；未配置 FLY_API_KEY 时 CLI 处于体验模式，结果受限。
 */
@Injectable()
export class FlyaiSearchService {
  private readonly logger = new Logger(FlyaiSearchService.name)

  get isConfigured(): boolean {
    return !!(process.env.FLY_API_KEY && CLI_BUNDLE)
  }

  get cliReady(): boolean {
    return !!CLI_BUNDLE
  }

  /** 调用 CLI 一次，返回解析后的响应体 { status, message, data, systemMessage } */
  private async runCli(args: string[]): Promise<any> {
    if (!CLI_BUNDLE) {
      throw new Error('flyai CLI 未安装（@fly-ai/flyai-cli）')
    }
    const env: NodeJS.ProcessEnv = { ...process.env }
    if (process.env.FLY_API_KEY) env.FLYAI_API_KEY = process.env.FLY_API_KEY
    try {
      const { stdout, stderr } = await execFileAsync(process.execPath, [CLI_BUNDLE, ...args], {
        env,
        timeout: 60_000,
        maxBuffer: 10 * 1024 * 1024
      })
      const body = this.parseJson(stdout)
      if (body?.status !== 0 || !body?.data) {
        const msg = body?.message || stderr || '搜索无结果'
        throw new Error(msg)
      }
      return body
    } catch (e: any) {
      if (e?.code === 'ETIMEDOUT' || e?.killed) throw new Error('flyai 搜索超时')
      throw e
    }
  }

  /** 从 stdout 提取 JSON：优先整体，失败则取第一个 { 到最后一个 } */
  private parseJson(text: string): any {
    if (!text) return null
    const trimmed = text.trim()
    try {
      return JSON.parse(trimmed)
    } catch {
      /* fall through */
    }
    const start = trimmed.indexOf('{')
    const end = trimmed.lastIndexOf('}')
    if (start < 0 || end <= start) return null
    try {
      return JSON.parse(trimmed.slice(start, end + 1))
    } catch {
      return null
    }
  }

  private static num(v: any): number {
    const n = Number(v)
    return Number.isFinite(n) ? n : 0
  }

  /** 机票搜索 */
  async searchFlights(params: {
    origin: string
    destination: string
    depDate: string
    backDate?: string
    sortType?: string
    maxPrice?: number
    limit?: number
  }): Promise<FlightOption[]> {
    const args = [
      'search-flight',
      '--origin',
      params.origin,
      '--destination',
      params.destination,
      '--dep-date',
      params.depDate,
      '--sort-type',
      params.sortType || '3'
    ]
    if (params.backDate) args.push('--back-date', params.backDate)
    if (params.maxPrice) args.push('--max-price', String(params.maxPrice))
    const body = await this.runCli(args)
    const items: any[] = body.data?.itemList || []
    const out: FlightOption[] = []
    for (const f of items) {
      const seg = f.journeys?.[0]?.segments?.[0]
      if (!seg) continue
      out.push({
        type: 'flight',
        airline: seg.marketingTransportName || '',
        flightNo: seg.marketingTransportNo || '',
        from: seg.depCityName || '',
        fromStation: FlyaiSearchService.station(seg.depStationName, seg.depTerm),
        fromTime: seg.depDateTime || '',
        to: seg.arrCityName || '',
        toStation: FlyaiSearchService.station(seg.arrStationName, seg.arrTerm),
        toTime: seg.arrDateTime || '',
        seatClass: seg.seatClassName || '',
        journeyType: f.journeys?.[0]?.journeyType || '',
        duration: f.totalDuration ? `${f.totalDuration}分钟` : '',
        price: f.ticketPrice ? `¥${f.ticketPrice}` : '',
        bookingUrl: f.jumpUrl || ''
      })
      if (params.limit && out.length >= params.limit) break
    }
    return out
  }

  /** 酒店搜索 */
  async searchHotels(params: {
    destName: string
    checkInDate: string
    checkOutDate: string
    poiName?: string
    hotelStars?: string
    maxPrice?: number
    sort?: string
    limit?: number
  }): Promise<HotelOption[]> {
    const args = [
      'search-hotel',
      '--dest-name',
      params.destName,
      '--check-in-date',
      params.checkInDate,
      '--check-out-date',
      params.checkOutDate
    ]
    if (params.poiName) args.push('--poi-name', params.poiName)
    if (params.hotelStars) args.push('--hotel-stars', params.hotelStars)
    if (params.sort) args.push('--sort', params.sort)
    if (params.maxPrice) args.push('--max-price', String(params.maxPrice))
    const body = await this.runCli(args)
    const items: any[] = body.data?.itemList || []
    const out: HotelOption[] = []
    for (const h of items) {
      out.push({
        type: 'hotel',
        name: h.name || '',
        address: h.address || '',
        price: h.price || '',
        rating: h.rate || h.score || '',
        star: h.star || '',
        brandName: h.brandName || '',
        imageUrl: h.mainPic || '',
        latitude: FlyaiSearchService.num(h.latitude),
        longitude: FlyaiSearchService.num(h.longitude),
        bookingUrl: h.detailUrl || '',
        shId: String(h.shId || '')
      })
      if (params.limit && out.length >= params.limit) break
    }
    return out
  }

  /** POI / 景点搜索 */
  async searchPois(params: {
    cityName: string
    keyword?: string
    category?: string
    poiLevel?: number
    limit?: number
  }): Promise<PoiOption[]> {
    const args = ['search-poi', '--city-name', params.cityName]
    if (params.keyword) args.push('--keyword', params.keyword)
    if (params.category) args.push('--category', params.category)
    if (params.poiLevel) args.push('--poi-level', String(params.poiLevel))
    const body = await this.runCli(args)
    const items: any[] = body.data?.itemList || []
    const out: PoiOption[] = []
    for (const p of items) {
      out.push({
        type: 'poi',
        name: p.name || '',
        address: p.address || '',
        category: p.category || '',
        description: (p.description || '').slice(0, 80),
        freePoiStatus: p.freePoiStatus || '',
        rank: p.listRank || '',
        imageUrl: p.mainPic || '',
        latitude: FlyaiSearchService.num(p.latitude),
        longitude: FlyaiSearchService.num(p.longitude),
        bookingUrl: p.jumpUrl || '',
        id: String(p.id || '')
      })
      if (params.limit && out.length >= params.limit) break
    }
    return out
  }

  /** 关键词全域搜索（跟团游/玩法/酒店套餐等） */
  async keywordSearch(params: { query: string; limit?: number }): Promise<any[]> {
    const body = await this.runCli(['keyword-search', '--query', params.query])
    const items: any[] = body.data?.itemList || []
    const out = items.map((it) => {
      const info = it.info || {}
      return {
        type: 'product' as const,
        title: info.title || '',
        price: info.price || '',
        star: info.star || '',
        tags: info.tags || [],
        imageUrl: info.picUrl || '',
        bookingUrl: info.jumpUrl || ''
      }
    })
    return params.limit ? out.slice(0, params.limit) : out
  }

  private static station(name: string, term: string): string {
    const parts = [name, term].filter(Boolean)
    return parts.join(' ')
  }
}
