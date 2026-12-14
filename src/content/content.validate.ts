/**
 * 内容包校验：启动导入时执行，坏数据直接抛错并指明文件与字段。
 * 不引入校验库，用最小断言保证零依赖。
 */
/* eslint-disable @typescript-eslint/no-explicit-any */

function fail(file: string, msg: string): never {
  throw new Error(`[内容包] ${file}: ${msg}`)
}

function need(cond: any, file: string, msg: string): void {
  if (!cond) fail(file, msg)
}

function isStr(v: any): v is string {
  return typeof v === 'string' && v.length > 0
}

function isArr(v: any): v is any[] {
  return Array.isArray(v)
}

/** 校验大区分组 */
export function validateRegions(file: string, data: any): void {
  need(isArr(data), file, '顶层必须是数组')
  data.forEach((r: any, i: number) => {
    need(isStr(r.id), file, `regions[${i}].id 缺失`)
    need(isStr(r.name), file, `regions[${i}].name 缺失`)
    need(typeof r.sort === 'number', file, `regions[${i}].sort 必须是数字`)
  })
}

/** 校验目的地 */
export function validateDestinations(file: string, data: any, regionIds: Set<string>): void {
  need(isArr(data), file, '顶层必须是数组')
  data.forEach((d: any, i: number) => {
    need(isStr(d.id), file, `destinations[${i}].id 缺失`)
    need(isStr(d.name), file, `destinations[${i}].name 缺失`)
    need(isStr(d.cover), file, `destinations[${i}].cover 缺失`)
    need(regionIds.has(d.region_id), file, `destinations[${i}].region_id「${d.region_id}」不属于任何大区`)
    need(['country', 'city', 'theme'].includes(d.type), file, `destinations[${i}].type 必须是 country/city/theme`)
    if (d.hot !== undefined) need(typeof d.hot === 'boolean', file, `destinations[${i}].hot 必须是布尔`)
  })
}

/** 校验行程产品（含逐日行程） */
export function validateRoutes(file: string, data: any): void {
  need(isArr(data), file, '顶层必须是数组')
  data.forEach((r: any, i: number) => {
    const p = `routes[${i}]`
    need(isStr(r.id), file, `${p}.id 缺失`)
    need(isStr(r.title), file, `${p}.title 缺失`)
    need(typeof r.days === 'number' && r.days > 0, file, `${p}.days 必须是正数`)
    need(isStr(r.cover), file, `${p}.cover 缺失`)
    need(isArr(r.tags), file, `${p}.tags 必须是数组`)
    need(isArr(r.highlights), file, `${p}.highlights 必须是数组`)
    need(isArr(r.cities), file, `${p}.cities 必须是数组`)
    need(isArr(r.spot_carousel), file, `${p}.spot_carousel 必须是数组`)
    need(isArr(r.day_plans), file, `${p}.day_plans 必须是数组`)
    need(r.day_plans.length <= r.days, file, `${p}.day_plans 天数(${r.day_plans.length}) 超过 days(${r.days})`)
    r.spot_carousel.forEach((s: any, j: number) => {
      need(isStr(s.name) && isStr(s.image), file, `${p}.spot_carousel[${j}] 缺 name/image`)
    })
    r.day_plans.forEach((d: any, j: number) => {
      const dp = `${p}.day_plans[${j}]`
      need(typeof d.day === 'number', file, `${dp}.day 必须是数字`)
      need(isStr(d.city), file, `${dp}.city 缺失`)
      need(isArr(d.periods), file, `${dp}.periods 必须是数组`)
      need(isArr(d.spots), file, `${dp}.spots 必须是数组`)
      d.periods.forEach((x: any, k: number) => {
        need(isStr(x.label) && isStr(x.text), file, `${dp}.periods[${k}] 缺 label/text`)
      })
      d.spots.forEach((x: any, k: number) => {
        need(isStr(x.name) && isStr(x.description), file, `${dp}.spots[${k}] 缺 name/description`)
        need(isArr(x.images), file, `${dp}.spots[${k}].images 必须是数组`)
      })
    })
  })
}

/** 校验精选笔记 */
export function validateNotes(file: string, data: any): void {
  need(isArr(data), file, '顶层必须是数组')
  data.forEach((n: any, i: number) => {
    const p = `notes[${i}]`
    need(isStr(n.id), file, `${p}.id 缺失`)
    need(isStr(n.title), file, `${p}.title 缺失`)
    need(isStr(n.cover), file, `${p}.cover 缺失`)
    need(isStr(n.location_tag), file, `${p}.location_tag 缺失`)
    need(typeof n.likes === 'number', file, `${p}.likes 必须是数字`)
    need(isStr(n.body), file, `${p}.body 缺失`)
    need(n.author && isStr(n.author.name), file, `${p}.author.name 缺失`)
    if (n.follow_card) {
      need(n.follow_card.account && isStr(n.follow_card.account.name), file, `${p}.follow_card.account.name 缺失`)
    }
  })
}

/** 校验轻奢小团产品 */
export function validateGroupProducts(file: string, data: any): void {
  need(isArr(data), file, '顶层必须是数组')
  data.forEach((g: any, i: number) => {
    const p = `group_products[${i}]`
    need(isStr(g.id), file, `${p}.id 缺失`)
    need(isStr(g.title), file, `${p}.title 缺失`)
    need(typeof g.days === 'number' && g.days > 0, file, `${p}.days 必须是正数`)
    need(isStr(g.cover), file, `${p}.cover 缺失`)
    need(isStr(g.region_cat), file, `${p}.region_cat 缺失`)
    need(isStr(g.location_label), file, `${p}.location_label 缺失`)
    need(isStr(g.depart_date), file, `${p}.depart_date 缺失`)
    need(typeof g.group_size === 'number' && g.group_size > 0, file, `${p}.group_size 必须是正数`)
    need(isArr(g.highlights), file, `${p}.highlights 必须是数组`)
    need(typeof g.price === 'number' && g.price > 0, file, `${p}.price 必须是正数`)
    if (g.product_id !== undefined) need(isStr(g.product_id), file, `${p}.product_id 必须是非空字符串`)
    if (g.tenant_slug !== undefined) need(isStr(g.tenant_slug), file, `${p}.tenant_slug 必须是非空字符串`)
  })
}

/** 校验运营配置 */
export function validateSiteConfig(file: string, data: any): void {
  need(data && typeof data === 'object', file, '顶层必须是对象')
  need(isStr(data.brand), file, 'brand 缺失')
  need(data.consult && isStr(data.consult.wechat), file, 'consult.wechat 缺失')
  need(isStr(data.agreement), file, 'agreement 缺失')
  need(isStr(data.privacy), file, 'privacy 缺失')
}

/** 首页运营模块：banner 走马灯 / 服务卡 / 金刚区 / 咨询滚动条 */
const LINK_TYPES = ['tab', 'page', 'consult', 'none']

function validateLinkEntry(file: string, p: string, it: any): void {
  need(LINK_TYPES.includes(it.link_type), file, `${p}.link_type 必须是 ${LINK_TYPES.join('/')}`)
  if (it.link_type !== 'none' && it.link_type !== 'consult') {
    need(isStr(it.link_value), file, `${p}.link_value 缺失`)
  }
}

export function validateHome(file: string, data: any): void {
  need(data && typeof data === 'object', file, '顶层必须是对象')
  need(isArr(data.banners), file, 'banners 必须是数组')
  need(isArr(data.services), file, 'services 必须是数组')
  need(isArr(data.kingkong), file, 'kingkong 必须是数组')
  need(data.consult_banner && typeof data.consult_banner === 'object', file, 'consult_banner 必须是对象')

  data.banners.forEach((b: any, i: number) => {
    const p = `banners[${i}]`
    need(isStr(b.id), file, `${p}.id 缺失`)
    need(isStr(b.title), file, `${p}.title 缺失`)
    need(isStr(b.cover), file, `${p}.cover 缺失`)
    need(typeof b.sort === 'number', file, `${p}.sort 必须是数字`)
    need(typeof b.enabled === 'boolean', file, `${p}.enabled 必须是布尔`)
    validateLinkEntry(file, p, b)
  })
  data.services.forEach((s: any, i: number) => {
    const p = `services[${i}]`
    need(isStr(s.id), file, `${p}.id 缺失`)
    need(isStr(s.title), file, `${p}.title 缺失`)
    need(isStr(s.subtitle), file, `${p}.subtitle 缺失`)
    need(isStr(s.icon), file, `${p}.icon 缺失`)
    need(typeof s.enabled === 'boolean', file, `${p}.enabled 必须是布尔`)
    validateLinkEntry(file, p, s)
  })
  data.kingkong.forEach((k: any, i: number) => {
    const p = `kingkong[${i}]`
    need(isStr(k.id), file, `${p}.id 缺失`)
    need(isStr(k.title), file, `${p}.title 缺失`)
    need(isStr(k.icon), file, `${p}.icon 缺失`)
    need(typeof k.sort === 'number', file, `${p}.sort 必须是数字`)
    need(typeof k.enabled === 'boolean', file, `${p}.enabled 必须是布尔`)
    validateLinkEntry(file, p, k)
  })
  const cb = data.consult_banner
  need(isStr(cb.avatar), file, 'consult_banner.avatar 缺失')
  need(isStr(cb.title), file, 'consult_banner.title 缺失')
  need(isArr(cb.ticker), file, 'consult_banner.ticker 必须是数组')
  cb.ticker.forEach((t: any, i: number) => {
    need(isStr(t), file, `consult_banner.ticker[${i}] 必须是字符串`)
  })
}
