import { Injectable, Logger } from '@nestjs/common'
import { TravelPlanAgent, RealCandidates, TravelAnchors, TravelAnchor } from './travel-plan.agent'
import { FlyaiSearchService } from '../flyai/flyai-search.service'

interface PlanJob {
  status: 'pending' | 'done' | 'error'
  plan?: any
  error?: string
  created_at: number
}

@Injectable()
export class PlanService {
  private readonly logger = new Logger(PlanService.name)
  /** 生成任务表（内存版，MVP 够用；容器重启任务丢失，前端会超时提示重试） */
  private jobs = new Map<string, PlanJob>()

  constructor(
    private readonly travelPlanAgent: TravelPlanAgent,
    private readonly flyaiSearch: FlyaiSearchService
  ) {}

  /** 创建异步生成任务：立即返回 job_id，后台执行 */
  createJob(request: any): string {
    const jobId = request.request_id || `job_${Date.now()}`
    this.jobs.set(jobId, { status: 'pending', created_at: Date.now() })
    this.pruneJobs()
    this.generatePlan(request)
      .then((r) => {
        if (r.plan) {
          this.jobs.set(jobId, { status: 'done', plan: r.plan, created_at: Date.now() })
        } else {
          this.jobs.set(jobId, { status: 'error', error: r.error || '生成失败', created_at: Date.now() })
        }
      })
      .catch((e) => {
        this.logger.error(`任务 ${jobId} 异常: ${e?.message}`)
        this.jobs.set(jobId, { status: 'error', error: String(e?.message || e), created_at: Date.now() })
      })
    return jobId
  }

  /** 查询任务结果 */
  getJob(jobId: string): PlanJob | null {
    return this.jobs.get(jobId) || null
  }

  /** 清理 2 小时前的任务 */
  private pruneJobs() {
    const cutoff = Date.now() - 2 * 3600 * 1000
    for (const [id, job] of this.jobs) {
      if (job.created_at < cutoff) this.jobs.delete(id)
    }
  }

  private reqDigest(request: any): string {
    return JSON.stringify({
      出发地: request.origin,
      目的地: request.destinations,
      日期: request.travel_dates,
      人员: request.travelers,
      预算: request.budget,
      偏好: request.preferences,
      特殊要求: request.special_requests
    })
  }

  /** 城市名归一化：兼容 "北京" 或 { name/city/city_name/title/label, ... } 结构 */
  private cityText(v: any): string {
    if (v == null) return ''
    if (typeof v === 'string') return v.trim()
    if (typeof v === 'object') {
      for (const k of ['name', 'city', 'city_name', 'cityName', 'title', 'label', 'text', 'address']) {
        const val = v[k]
        if (typeof val === 'string' && val.trim()) return val.trim()
      }
      return JSON.stringify(v).slice(0, 40)
    }
    return String(v).trim()
  }

  /**
   * 生成前并行抓取飞猪真实候选（机票/酒店/POI）。
   * 任何品类失败都单独降级：返回空数组并告警，不影响 LLM 生成。
   */
  private async fetchCandidates(request: any, start: Date, totalDays: number): Promise<RealCandidates> {
    const candidates: RealCandidates = { flights: [], hotels: [], poisByCity: {} }
    if (!this.flyaiSearch.isConfigured) return candidates

    const origin = this.cityText(request.origin)
    const dests: string[] = (request.destinations || [])
      .map((d: any) => this.cityText(d))
      .filter(Boolean)
    const depDate = new Date(start.getTime()).toISOString().slice(0, 10)
    const backDate = new Date(start.getTime() + (totalDays - 1) * 86400000).toISOString().slice(0, 10)
    const checkOut = new Date(start.getTime() + totalDays * 86400000).toISOString().slice(0, 10)
    const mainDest = dests[0]

    if (!mainDest) {
      this.logger.warn('飞猪候选跳过：未识别到有效目的地城市')
      return candidates
    }

    /**
     * 单次候选调用：失败退避重试 2 次（限流/抖动场景下提高命中率）。
     * 顺序执行 + 每次间隔 300ms，避免同一瞬间并发触发飞猪流控。
     */
    const safe = async (label: string, fn: () => Promise<any[]>): Promise<any[]> => {
      const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const r = await fn()
          if (r && r.length) return r
          if (attempt < 2) this.logger.warn(`飞猪候选[${label}]为空，重试 ${attempt + 1}`)
        } catch (e: any) {
          this.logger.warn(`飞猪候选[${label}]失败(第${attempt + 1}次): ${e?.message}`)
        }
        if (attempt < 2) await sleep(300 + attempt * 500)
      }
      return []
    }

    // 交通/住宿顺序执行
    if (origin) {
      candidates.flights = await safe('去程机票', () =>
        this.flyaiSearch.searchFlights({ origin, destination: mainDest, depDate, limit: 6 })
      )
    }
    if (origin && totalDays >= 2) {
      await this.sleepFn()
      const back = await safe('返程机票', () =>
        this.flyaiSearch.searchFlights({
          origin: mainDest,
          destination: origin,
          depDate: backDate,
          limit: 6
        })
      )
      candidates.flights = [...(candidates.flights || []), ...back]
    }
    await this.sleepFn()
    candidates.hotels = await safe('酒店', () =>
      this.flyaiSearch.searchHotels({
        destName: mainDest,
        checkInDate: depDate,
        checkOutDate: checkOut,
        sort: 'rate_desc',
        limit: 8
      })
    )

    // 各城市 POI
    for (const city of dests.slice(0, 3)) {
      await this.sleepFn()
      const pois = await safe(`POI-${city}`, () =>
        this.flyaiSearch.searchPois({ cityName: city, limit: 10 })
      )
      if (pois.length) candidates.poisByCity[city] = pois
    }

    const flightCount = candidates.flights?.length || 0
    const hotelCount = candidates.hotels?.length || 0
    const poiCount = Object.values(candidates.poisByCity).reduce((s, a) => s + a.length, 0)
    if (flightCount || hotelCount || poiCount) {
      this.logger.log(`飞猪候选就绪: 交通${flightCount} 住宿${hotelCount} POI${poiCount}`)
    }
    return candidates
  }

  private sleepFn = () => new Promise<void>((r) => setTimeout(r, 400))

  /**
   * 两阶段生成，保证全局信息与每日行程的交通/住宿跨部分一致：
   * 阶段一：先生成全局信息（大交通/住宿在此选定，段按时间排序、第 1 项为主选）；
   * 阶段二：从全局结果提取"已确定锚点"，各天并行生成并复用同一航班/酒店。
   * 总耗时 ≈ 全局 1 次 + 最慢单天 1 次。
   */
  async generatePlan(request: any): Promise<{ plan: any; error?: string }> {
    if (!this.travelPlanAgent.isConfigured) {
      return { plan: null, error: 'LLM_API_KEY 未配置' }
    }

    const totalDays = Math.min(Math.max(request.travel_dates?.total_days || 2, 1), 7)
    const digest = this.reqDigest(request)
    const start = new Date(request.travel_dates?.departure_date || Date.now())
    const dayDates = Array.from({ length: totalDays }, (_, i) =>
      new Date(start.getTime() + i * 86400000).toISOString().slice(0, 10)
    )

    try {
      const agent = this.travelPlanAgent
      const candidates = await this.fetchCandidates(request, start, totalDays)

      // 阶段一：全局信息（大交通/住宿的选定依据）
      let global = await agent.askJson(agent.buildGlobalPrompt(digest, candidates))

      // 往返行程缺返程段时重试一次（返程锚点缺失会导致末日内容空洞）
      if (totalDays >= 2 && this.cityText(request.origin) && !this.hasRoundTrip(global)) {
        this.logger.warn('全局信息缺返程段，重试一次')
        global = await agent.askJson(agent.buildGlobalPrompt(digest, candidates))
      }

      if (!global?.summary) {
        return { plan: null, error: '全局信息生成失败，请重试' }
      }

      // 阶段二：锁定锚点，各天并行生成
      const anchors = this.extractAnchors(global, dayDates, totalDays)
      const dayTasks = dayDates.map((date, i) =>
        agent.askJson(agent.buildDayPrompt(digest, i, totalDays, date, candidates, anchors))
      )
      const days = await Promise.all(dayTasks)

      // 对不合格的天（空 schedule / 空泛 theme）重试一次
      for (let i = 0; i < days.length; i++) {
        if (this.isDayInvalid(days[i])) {
          this.logger.warn(`第 ${i + 1} 天结果不合格，重试一次`)
          days[i] = await agent.askJson(agent.buildDayPrompt(digest, i, totalDays, dayDates[i], candidates, anchors))
        }
      }

      const daily_plans = days.map((d, i) => {
        const day = d?.schedule ? d : { schedule: [] }
        day.day = i + 1
        day.date = dayDates[i]
        day.theme = this.fixDayTheme(day)
        day.highlights = day.highlights || []
        return day
      })

      const plan = {
        plan_id: request.request_id,
        request_id: request.request_id,
        generated_at: new Date().toISOString(),
        summary: global.summary,
        preparation: Array.isArray(global.preparation) ? global.preparation : [],
        daily_plans,
        transportation: global.transportation || { intercity: [], local: { recommendation: '', tips: '' } },
        accommodation: global.accommodation || [],
        budget_breakdown: global.budget_breakdown || {
          transport: 0, accommodation: 0, food: 0, tickets: 0, shopping: 0, other: 0, total_estimated: 0, currency: 'CNY'
        },
        practical_info: global.practical_info || {
          weather_tips: '', packing_list: [], emergency_contacts: [], visa_info: '', insurance_tips: ''
        }
      }
      return { plan }
    } catch (e: any) {
      return { plan: null, error: String(e?.message || e) }
    }
  }

  /** 是否有去返程两段（至少两段带推荐项的 intercity） */
  private hasRoundTrip(global: any): boolean {
    const legs: any[] = global?.transportation?.intercity || []
    return legs.filter((l) => Array.isArray(l.recommendations) && l.recommendations.length).length >= 2
  }

  /** 判断单日结果是否不合格：空 schedule、节点过少，或 theme 为空泛表述 */
  private isDayInvalid(day: any): boolean {
    const schedule = day?.schedule
    if (!Array.isArray(schedule) || schedule.length < 3) return true
    return /自由安排|自由活动|自由探索|自行安排|待定/.test(day?.theme || '')
  }

  /** 修正每日主题：缺失或空泛时，从当天首个景点节点推断，仍无则给中性兜底 */
  private fixDayTheme(day: any): string {
    const theme = day?.theme
    if (theme && !/自由安排|自由活动|自由探索|自行安排|待定/.test(theme)) return theme
    const firstSpot = (day?.schedule || []).find(
      (s: any) => s.activity_type === 'sightseeing' || s.activity_type === 'entertainment'
    )
    if (firstSpot?.title) return firstSpot.title.slice(0, 20)
    return `第 ${day?.day || 1} 天 · 城市漫游`
  }

  /**
   * 从全局结果提取"已确定锚点"：
   * - 去程 = intercity 第 1 段 recommendations[0]
   * - 返程 = intercity 最后 1 段 recommendations[0]（若有至少 2 段）
   * - 住宿 = accommodation[0]
   */
  private extractAnchors(global: any, dayDates: string[], totalDays: number): TravelAnchors {
    const anchors: TravelAnchors = {}
    const legs: any[] = global?.transportation?.intercity || []
    const withRecs = legs.filter((l) => Array.isArray(l.recommendations) && l.recommendations.length)

    const pick = (leg: any): TravelAnchor | undefined => {
      const r = leg?.recommendations?.[0]
      if (!r?.option) return undefined
      return {
        option: r.option,
        departure_time: r.departure_time || '',
        arrival_time: r.arrival_time || '',
        booking_link: r.booking_link || ''
      }
    }

    // 多段时假设：第 1 段=去程，末段=返程（已在全局提示词里强制按时间排序）
    if (withRecs.length) {
      const first = pick(withRecs[0])
      if (first) anchors.outbound = first
      if (withRecs.length >= 2) {
        const last = pick(withRecs[withRecs.length - 1])
        if (last) anchors.inbound = last
      }
    }

    const hotel = global?.accommodation?.[0]
    if (hotel?.name) {
      anchors.hotel = {
        option: hotel.name,
        booking_link: hotel.booking_link || ''
      }
    }

    if (anchors.outbound || anchors.inbound || anchors.hotel) {
      this.logger.log(
        `生成锚点: 去程=${anchors.outbound?.option || '-'} 返程=${anchors.inbound?.option || '-'} 住宿=${anchors.hotel?.option || '-'}`
      )
    }
    return anchors
  }
}
