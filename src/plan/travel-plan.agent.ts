import { Injectable } from '@nestjs/common'
import { createAgent } from 'langchain'
import { ChatOpenAI } from '@langchain/openai'

/** PRD 3.3 核心原则（Agent 系统提示词，所有请求共享） */
const CORE_PRINCIPLES = `你是资深旅行规划专家。核心原则：
1. 以用户需求为绝对核心，不推荐与用户偏好冲突的内容
2. 路线规划遵循地理就近原则，减少无效往返
3. 时间安排合理，预留缓冲时间，不排满
4. 预算控制在用户指定范围内
5. 考虑季节性、天气、节假日因素
6. 优先推荐高评分、高口碑的POI
7. 对特殊人群（老人、儿童、孕妇）给予额外关照提示
8. 所有文本使用简体中文，精炼直给（每个文本字段不超过50字），时间用24小时制，价格用人民币
9. 只输出纯JSON，不要markdown代码块，不要任何额外解释
10. 若提示词里提供了"真实候选数据"或"已确定锚点"，航班/车次/酒店/景点的名称与 booking_link、deep_link 必须从中挑选并直接复用其真实跳转链接，禁止编造；锚点是跨部分共用的既定事实，各次生成必须保持完全一致
11. 每一天（含抵达日与返程日）都必须输出 4-6 个具体可执行的活动节点，schedule 不得为空数组；theme 与各节点 title 禁用"自由安排/自由活动/自由探索"等空泛表述，必须写明具体地点与活动`

const SCHEDULE_SCHEMA = `{
  "day": 数字, "date": "YYYY-MM-DD", "theme": "当日主题（必须具体，禁用'自由安排/自由活动'等空泛词）", "highlights": ["亮点"],
  "schedule": [{   // 至少 4 个节点，禁止空数组
    "time_slot": "morning|noon|afternoon|evening|night",
    "start_time": "HH:MM", "end_time": "HH:MM",
    "activity_type": "sightseeing|dining|transport|accommodation|shopping|entertainment|rest",
    "title": "", "description": "",
    "location": { "name": "", "address": "", "latitude": 0, "longitude": 0 },
    "estimated_cost": { "amount": 0, "currency": "CNY", "per_person": true },
    "booking_info": { "provider": "", "deep_link": "", "booking_type": "none" },
    "tips": "", "image_url": ""
  }]
}`

const GLOBAL_SCHEMA = `{
  "summary": { "title": "方案标题", "destination_label": "", "duration_label": "X天X晚", "theme_tags": [], "cover_image_url": "" },
  "preparation": [{ "title": "预订往返机票", "detail": "一句话说明", "due_date": "YYYY-MM-DD（建议完成日期）", "category": "booking|document|packing|other" }],
  "transportation": { "intercity": [{ "leg": "出发地→目的地", "mode": "flight|train|bus|self_drive",
      "recommendations": [{ "option": "航班号/车次", "departure_time": "HH:MM", "arrival_time": "HH:MM", "duration": "", "price_range": "", "booking_link": "" }] }],
    "local": { "recommendation": "市内交通建议", "tips": "" } },
  "accommodation": [{ "name": "", "address": "", "price_range": "", "rating": 0, "reason": "推荐理由", "booking_link": "", "image_url": "" }],
  "budget_breakdown": { "transport": 0, "accommodation": 0, "food": 0, "tickets": 0, "shopping": 0, "other": 0, "total_estimated": 0, "currency": "CNY" },
  "practical_info": { "weather_tips": "", "packing_list": [], "emergency_contacts": [{ "name": "", "number": "" }], "visa_info": "", "insurance_tips": "" }
}`

/**
 * 旅行规划 Agent：基于 LangChain createAgent 封装模型与全部提示词。
 * 无工具、单次问答，图在并发 invoke 间无共享状态，可安全并行调用。
 */
/** 候选数据类型（FlyaiSearchService 归一化后的结构） */
export interface RealCandidates {
  flights?: any[]
  hotels?: any[]
  poisByCity?: Record<string, any[]>
}

/** 已确定锚点：全局信息阶段从推荐主选里锁定，各天引用保持一致 */
export interface TravelAnchor {
  title?: string
  option: string
  departure_time?: string
  arrival_time?: string
  booking_link?: string
}

export interface TravelAnchors {
  outbound?: TravelAnchor
  inbound?: TravelAnchor
  hotel?: TravelAnchor
}

@Injectable()
export class TravelPlanAgent {
  private agent: ReturnType<typeof createAgent> | null = null

  get isConfigured(): boolean {
    return !!process.env.LLM_API_KEY
  }

  private getAgent() {
    if (!this.agent) {
      const model = new ChatOpenAI({
        model: process.env.LLM_MODEL || 'kimi-k2.6',
        apiKey: process.env.LLM_API_KEY,
        configuration: {
          baseURL: (process.env.LLM_BASE_URL || 'https://api.moonshot.cn/v1').replace(/\/$/, '')
        },
        timeout: 280_000,
        maxRetries: 1
      })
      this.agent = createAgent({
        model,
        name: 'travel-planner',
        systemPrompt: CORE_PRINCIPLES
      })
    }
    return this.agent
  }

  /** 全局信息提示词（不含每日行程） */
  buildGlobalPrompt(digest: string, candidates?: RealCandidates): string {
    const real = candidates ? this.buildContextText(candidates) : ''
    return `用户需求：${digest}
${real}
请只生成旅行方案的"全局信息"部分（不含每日行程）。
其中 preparation 是"出发前待办清单"，要求：
- 把所有需要用户提前办理的事项都列出来，4-8 项，按紧迫程度排序
- 必须包含：往返大交通订票、住宿预订；如行程涉及热门景点/场馆/演出，列出对应预约或购票
- 每项给出建议完成日期 due_date（必须在出发日期之前，订票类建议提前 7-15 天）
- category 取值：booking=订票订房预约，document=证件签证，packing=行李装备，other=其他

交通与住宿的跨部分一致性约束（重要）：
- transportation.intercity 各段必须按时间先后排列：第 1 段 = 去程（出发地→目的地），最后 1 段 = 返程（目的地→出发地）
- 往返行程 intercity 必须至少包含"去程"与"返程"两段（各段 recommendations 非空），缺返程段视为不完整结果；单程/自驾也请分别列出往返两段
- 每一段的 recommendations 中，第 1 项 = 本段唯一选定的航班/车次（主选），后续项仅为备选
- preparation 中"预订往返机票/大交通"所写航班号/车次，必须与 transportation.intercity 对应段的第 1 项 recommendation 完全一致
- 预订住宿对应的酒店名，必须与 accommodation 列表第 1 项一致
JSON 结构：
${GLOBAL_SCHEMA}`
  }

  /** 单日行程提示词 */
  buildDayPrompt(
    digest: string,
    dayIndex: number,
    totalDays: number,
    date: string,
    candidates?: RealCandidates,
    anchors?: TravelAnchors
  ): string {
    const first =
      dayIndex === 0
        ? '当天为抵达日，必须包含带精确时间的关键交通节点：从家出发前往机场/车站、值机/检票（预留充足提前量）、航班/车次起降时间、抵达目的地、前往酒店办理入住；'
        : ''
    const last =
      dayIndex === totalDays - 1
        ? '当天为返程日，必须包含带精确时间的关键交通节点：酒店退房、前往机场/车站、值机/检票、返程起降/发车与抵达时间；下午不排重活动；但离开前的上午仍必须安排 1-2 个具体景点/体验活动，禁止把返程日写成"自由安排/自由活动"；'
        : ''
    const real = candidates ? this.buildContextText(candidates) : ''
    const perDay = this.anchorForDay(anchors, dayIndex, totalDays)
    const anchorText = perDay ? this.buildAnchorText(perDay) : ''
    return `用户需求：${digest}
${real}
${anchorText}
请只生成第 ${dayIndex + 1} 天（${date}）的行程安排，4-6 个活动节点，餐饮覆盖三餐。每个节点必须有具体的 start_time 和 end_time（24小时制），相邻节点之间预留合理的交通与缓冲时间。禁止以"自由安排/自由活动"等空泛内容充数，每一天都必须给出具体地点与活动。${first}${last}
跨部分一致性约束：
- 本天出现航班/车次时，航班号与 booking_info.deep_link 必须与上方"已确定"的锚点完全一致，禁止改用候选列表里的其它航班
- 本天出现入住/酒店节点时，酒店名与 booking_info.deep_link 必须与"已确定住宿"锚点一致
JSON 结构：
${SCHEDULE_SCHEMA}`
  }

  /** 按天取需要的锚点：首日去程+住宿、末日返程+住宿，中段不注入大交通锚点 */
  private anchorForDay(
    anchors: TravelAnchors | undefined,
    dayIndex: number,
    totalDays: number
  ): TravelAnchors | undefined {
    if (!anchors) return undefined
    const out: TravelAnchors = {}
    if (dayIndex === 0) out.outbound = anchors.outbound
    if (dayIndex === totalDays - 1) out.inbound = anchors.inbound
    if (dayIndex === 0 || dayIndex === totalDays - 1) out.hotel = anchors.hotel
    return out.outbound || out.inbound || out.hotel ? out : undefined
  }

  /** 把已确定锚点（全局锁定的大交通/住宿）格式化为提示词 */
  private buildAnchorText(anchors: TravelAnchors): string {
    const lines: string[] = []
    lines.push('【本次行程已确定项——涉及大交通/住宿的节点必须严格采用，禁止换用其他候选】')
    if (anchors.outbound) {
      const a = anchors.outbound
      lines.push(
        `去程（抵达日使用）：${a.option}${a.departure_time ? ` ${a.departure_time} 出发` : ''}${a.arrival_time ? ` ${a.arrival_time} 到达` : ''}${a.booking_link ? `，预订链接：${a.booking_link}` : ''}`
      )
    }
    if (anchors.inbound) {
      const a = anchors.inbound
      lines.push(
        `返程（返程日使用）：${a.option}${a.departure_time ? ` ${a.departure_time} 出发` : ''}${a.arrival_time ? ` ${a.arrival_time} 到达` : ''}${a.booking_link ? `，预订链接：${a.booking_link}` : ''}`
      )
    }
    if (anchors.hotel) {
      const h = anchors.hotel
      lines.push(
        `住宿：${h.option}${h.booking_link ? `，预订链接：${h.booking_link}` : ''}`
      )
    }
    return lines.join('\n')
  }

  /**
   * 把真实候选转成紧凑文本注入提示词。约定：
   * - 交通（航班/车次）带编号、时刻、价格、直达/中转与可用的真实跳转链接
   * - 酒店带名称、价格、评分、图片与 detailUrl
   * - 各城市 POI 带名称、类别、简介（截断）、评分榜与 jumpUrl
   */
  private buildContextText(candidates: RealCandidates): string {
    const lines: string[] = []
    lines.push('【参考的真实可预订数据——生成结果必须优先采用，勿编造编号/链接】')

    const flights = candidates.flights || []
    if (flights.length) {
      lines.push('可选交通（航班/车次）：')
      flights.forEach((f, i) => {
        const price = f.price || '价格待定'
        const dur = f.duration ? `，约${f.duration}` : ''
        const cls = f.seatClass ? `（${f.seatClass}）` : ''
        lines.push(
          `${i + 1}. ${f.airline} ${f.flightNo} ${f.from || f.fromStation} ${f.fromTime} → ${f.to || f.toStation} ${f.toTime}${dur}${cls}，${price}，${f.journeyType || ''}`
        )
        if (f.bookingUrl) lines.push(`   跳转链接：${f.bookingUrl}`)
      })
    }

    const hotels = candidates.hotels || []
    if (hotels.length) {
      lines.push('可选住宿（酒店/民宿）：')
      hotels.forEach((h, i) => {
        const rating = h.rating ? `，评分${h.rating}` : ''
        lines.push(`${i + 1}. ${h.name}，${h.address || '位置见链接'}，价格${h.price || '待定'}${rating}，星级：${h.star || '未标'}，图片：${h.imageUrl || '无'}`)
        if (h.bookingUrl) lines.push(`   预订链接：${h.bookingUrl}`)
      })
    }

    const byCity = candidates.poisByCity || {}
    for (const city of Object.keys(byCity)) {
      const pois = byCity[city] || []
      if (!pois.length) continue
      lines.push(`可选景点/玩法（${city}）：`)
      pois.forEach((p, i) => {
        const desc = p.description ? `，${p.description}` : ''
        const rank = p.rank ? `（${p.rank}）` : ''
        lines.push(`${i + 1}. ${p.name}${rank}，${p.category || '景点'}${desc}`)
        if (p.bookingUrl) lines.push(`   门票/跳转链接：${p.bookingUrl}，图片：${p.imageUrl || '无'}`)
      })
    }

    const body = lines.join('\n')
    return body.length > 6000 ? `${body.slice(0, 6000)}\n（候选过多，其余省略）` : body
  }

  /** 调一次 Agent，返回解析后的 JSON */
  async askJson(userPrompt: string): Promise<any> {
    const result: any = await this.getAgent().invoke({
      messages: [{ role: 'user', content: userPrompt }]
    })
    const last = result.messages?.[result.messages.length - 1]
    return this.extractJson(this.toText(last?.content))
  }

  /** 消息 content 可能是字符串或 content block 数组，统一转成文本 */
  private toText(content: any): string {
    if (typeof content === 'string') return content
    if (Array.isArray(content)) {
      return content
        .filter((b) => b?.type === 'text' || typeof b === 'string')
        .map((b) => (typeof b === 'string' ? b : b.text))
        .join('')
    }
    return ''
  }

  /** 从模型返回文本中提取 JSON 对象 */
  private extractJson(text: string): any {
    if (!text) return null
    const match = text.match(/\{[\s\S]*\}/)
    if (!match) return null
    try {
      return JSON.parse(match[0])
    } catch {
      return null
    }
  }
}
