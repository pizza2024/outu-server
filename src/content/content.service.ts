import { Injectable, Logger, OnModuleInit } from '@nestjs/common'
import { loadUsers, saveUsers } from '../user-store'
import {
  validateDestinations,
  validateGroupProducts,
  validateHome,
  validateNotes,
  validateRegions,
  validateRoutes,
  validateSiteConfig
} from './content.validate'
import {
  ContentBundle,
  ContentFile,
  ContentStore,
  LocalContentStore,
  createContentStore
} from './content-store'
import { ContentRepository } from './content.repository'

/** 内容实体（与前端 outu/src/types 对应，此处宽松声明） */
export interface RegionItem { id: string; name: string; sort: number }
export interface DestinationItem { id: string; name: string; cover: string; region_id: string; type: string }
export interface RouteItem {
  id: string; title: string; days: number; cover: string
  tags: string[]; highlights: string[]; spot_carousel: Array<{ name: string; image: string; city: string }>
  cities: string[]; day_plans: Array<{
    day: number; city: string; spot_count: number; activity_count: number
    periods: Array<{ label: string; text: string }>
    spots: Array<{ name: string; description: string; images: string[] }>
  }>
}
export interface NoteItem {
  id: string; title: string; cover: string; author: { name: string; avatar: string; verified: boolean }
  likes: number; location_tag: string; body: string
  follow_card?: { account: { name: string; avatar: string; verified: boolean }; description: string }
}
export interface GroupProductItem {
  id: string; title: string; days: number; cover: string; region_cat: string; location_label: string
  depart_date: string; group_size: number; highlights: string[]; price: number; price_tag?: string
  /** 关联的业务产品（可下单）；为空时小程序仅展示并引导咨询 */
  product_id?: string
  /** 关联品牌 slug，用于未关联产品时跳品牌页 */
  tenant_slug?: string
}
export interface SiteConfigItem {
  brand: string; consult: { wechat: string; qrcode: string }; agreement: string; privacy: string
}
export interface HomeLink { link_type: string; link_value: string }
export interface HomeBannerItem extends HomeLink { id: string; title: string; subtitle: string; cover: string; sort: number; enabled: boolean }
export interface HomeServiceItem extends HomeLink { id: string; title: string; subtitle: string; icon: string; badge: string; bg: string; enabled: boolean }
export interface HomeKingkongItem extends HomeLink { id: string; title: string; icon: string; bg: string; sort: number; enabled: boolean }
export interface HomeConsultBanner { avatar: string; title: string; ticker: string[] }
export interface HomeModule {
  banners: HomeBannerItem[]; services: HomeServiceItem[]; kingkong: HomeKingkongItem[]; consult_banner: HomeConsultBanner
}

@Injectable()
export class ContentService implements OnModuleInit {
  private readonly logger = new Logger(ContentService.name)
  private readonly store: ContentStore = createContentStore()
  private readonly localFallback = new LocalContentStore()
  regions: RegionItem[] = []
  destinations: DestinationItem[] = []
  routes: RouteItem[] = []
  notes: NoteItem[] = []
  groupProducts: GroupProductItem[] = []
  site: SiteConfigItem | null = null
  home: HomeModule | null = null

  constructor(private readonly repository: ContentRepository) {}

  /** PostgreSQL 为默认真源；仅显式 CONTENT_STORAGE=json 时使用旧文件。 */
  async onModuleInit() {
    if (process.env.CONTENT_STORAGE === 'json') {
      await this.loadFromStore(this.store)
      this.logger.warn(`[内容包] 使用显式 JSON 存储：${this.store.kind}`)
      return
    }
    try {
      let bundle: ContentBundle
      try {
        bundle = await this.repository.currentBundle()
      } catch (e: any) {
        this.logger.warn(`[内容包] PostgreSQL 内容不可用（${e?.message || e}），尝试使用镜像内内容包初始化`)
        bundle = await this.repository.bootstrapFromLocalFiles()
      }
      this.applyBundle(bundle)
      this.logger.log(`[内容包] 存储后端：postgresql，${this.routes.length} 行程 / ${this.notes.length} 笔记`)
      setInterval(() => this.activateScheduled().catch((error) => this.logger.error(`定时发布失败：${error.message}`)), 30_000).unref()
    } catch (e: any) {
      throw new Error(`[内容包] PostgreSQL 加载失败：${e?.message || e}`)
    }
  }

  private async loadFromStore(store: ContentStore) {
    const bundle: ContentBundle = await store.load()
    this.applyBundle(bundle)
    this.logger.log(
      `[内容包] 导入完成：${this.regions.length} 大区 / ${this.destinations.length} 目的地 / ` +
      `${this.routes.length} 行程 / ${this.notes.length} 笔记 / ${this.groupProducts.length} 小团`
    )
  }

  private applyBundle(b: ContentBundle) {
    this.regions = b.regions
    this.destinations = b.destinations
    this.routes = b.routes
    this.notes = b.notes
    this.groupProducts = b.groupProducts
    this.site = b.site
    this.home = b.home
  }

  /* ===== 管理台写入 ===== */

  private validateFile(file: ContentFile, data: any) {
    const name = `${file}.json`
    switch (file) {
      case 'regions':
        validateRegions(name, data)
        break
      case 'destinations':
        validateDestinations(name, data, new Set(this.regions.map((r) => r.id)))
        break
      case 'routes':
        validateRoutes(name, data)
        break
      case 'notes':
        validateNotes(name, data)
        break
      case 'group-products':
        validateGroupProducts(name, data)
        break
      case 'site':
        validateSiteConfig(name, data)
        break
      case 'home':
        validateHome(name, data)
        break
    }
  }

  /** 校验并保存内容草稿；数据库模式下保存后不直接影响线上发布版本。 */
  async replaceFile(file: ContentFile, data: any, actorId?: string): Promise<void> {
    this.validateFile(file, data)
    if (process.env.CONTENT_STORAGE === 'json') {
      await this.store.saveFile(file, data)
      const bundle = this.exportBundle()
      ;(bundle as any)[file === 'group-products' ? 'groupProducts' : file] = data
      this.applyBundle(bundle)
      return
    }
    await this.repository.saveFile(file, data, actorId)
    this.logger.log(`[内容包] ${file} 草稿已保存（postgresql）`)
  }

  async publish(actorId?: string, note = '') {
    const release = await this.repository.publish(actorId, note)
    this.applyBundle(await this.repository.currentBundle())
    return release
  }

  async schedulePublish(at: Date, actorId?: string, note = '') {
    return this.repository.schedulePublish(at, actorId, note)
  }

  private async activateScheduled() {
    for (const release of await this.repository.dueScheduled()) {
      await this.repository.activateRelease(release.id)
      this.applyBundle(await this.repository.currentBundle())
    }
  }

  async trash() {
    return this.repository.trash()
  }

  async restoreTrash(id: string, actorId?: string) {
    return this.repository.restoreTrash(id, actorId)
  }

  async acquireLock(file: string, itemId: string, userId: string) {
    return this.repository.acquireLock(file, itemId, userId)
  }

  async releaseLock(file: string, itemId: string, userId: string) {
    return this.repository.releaseLock(file, itemId, userId)
  }

  async releases() {
    return this.repository.releases()
  }

  async release(id: string) {
    return this.repository.release(id)
  }

  async rollback(releaseId: string, actorId?: string) {
    const release = await this.repository.rollback(releaseId, actorId)
    this.applyBundle(await this.repository.currentBundle())
    return release
  }

  /** 完整内容包导出（备份用） */
  exportBundle(): ContentBundle {
    return {
      regions: this.regions,
      destinations: this.destinations,
      routes: this.routes,
      notes: this.notes,
      groupProducts: this.groupProducts,
      site: this.site,
      home: this.home
    }
  }

  async saveImage(key: string, buffer: Buffer): Promise<void> {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(key)) {
      throw new Error('图片键名只能包含小写字母、数字、中划线')
    }
    await this.store.putImage(key, buffer)
    if (process.env.CONTENT_STORAGE !== 'json') {
      await this.repository.recordAsset(key, { sizeBytes: buffer.length, storage: this.store.kind === 'local' ? 'local' : 'cloud' })
    }
  }

  /** 图片预览读取（管理台缩略图）：云存储拉流或本地文件 */
  readImage(key: string): Promise<Buffer> {
    return this.store.readImage(key)
  }

  listImageKeys(): Promise<string[]> {
    return this.store.listImages()
  }

  /* ===== 只读查询 ===== */

  /** 首页瀑布流：行程与笔记混合，按传入顺序交错，支持分页 */
  homeFeed(page = 1, pageSize = 10) {
    const items: Array<{ kind: 'route'; route: RouteItem } | { kind: 'note'; note: NoteItem }> = []
    const max = Math.max(this.routes.length, this.notes.length)
    for (let i = 0; i < max; i++) {
      if (i < this.routes.length) items.push({ kind: 'route', route: this.routes[i] })
      if (i < this.notes.length) items.push({ kind: 'note', note: this.notes[i] })
    }
    const start = (page - 1) * pageSize
    return { items: items.slice(start, start + pageSize), has_more: start + pageSize < items.length }
  }

  /** 首页运营模块：只下发启用项；banner / 金刚区按 sort 排序 */
  homeModules() {
    const h = this.home
    if (!h) return null
    return {
      banners: [...(h.banners || [])].filter((b) => b.enabled).sort((a, b) => a.sort - b.sort),
      services: (h.services || []).filter((s) => s.enabled),
      kingkong: [...(h.kingkong || [])].filter((k) => k.enabled).sort((a, b) => a.sort - b.sort),
      consult_banner: h.consult_banner || null
    }
  }

  routeList(region?: string, destination?: string) {
    let list = this.routes
    if (region) {
      const destIds = new Set(this.destinations.filter((d) => d.region_id === region).map((d) => d.name))
      list = list.filter((r) => r.cities.some((c) => destIds.has(c)))
    }
    if (destination) {
      list = list.filter((r) => r.cities.includes(destination))
    }
    return list
  }

  routeDetail(id: string) {
    return this.routes.find((r) => r.id === id) || null
  }

  async noteList(tab: string, openid?: string) {
    if (tab === 'follow' && openid) {
      const followed = new Set((await loadUsers())[openid]?.followed_accounts || [])
      return this.notes.filter((n) => followed.has(n.author.name))
    }
    return this.notes
  }

  noteDetail(id: string) {
    return this.notes.find((n) => n.id === id) || null
  }

  groupList(cat?: string, days?: string, month?: string) {
    let list = this.groupProducts
    if (cat) list = list.filter((g) => g.region_cat === cat)
    if (days) list = list.filter((g) => this.groupDaysMatch(g.days, days))
    if (month) {
      const m = Number(month)
      if (m >= 1 && m <= 12) list = list.filter((g) => this.groupDepartMonth(g.depart_date) === m)
    }
    return list
  }

  /** 行程天数区间匹配：under7 / 8-14 / 15-21 / 22plus */
  private groupDaysMatch(days: number, range: string): boolean {
    switch (range) {
      case 'under7':
        return days <= 7
      case '8-14':
        return days >= 8 && days <= 14
      case '15-21':
        return days >= 15 && days <= 21
      case '22plus':
        return days >= 22
      default:
        return true
    }
  }

  /** 出发日期（如「12月17日」）→ 月份数字 */
  private groupDepartMonth(departDate: string): number {
    const m = /(\d{1,2})\s*月/.exec(departDate || '')
    return m ? Number(m[1]) : 0
  }

  /** 本地内容搜索：目的地 / 行程 / 笔记 名称与标题 LIKE 匹配 */
  search(q: string) {
    const kw = q.trim().toLowerCase()
    if (!kw) return { destinations: [], routes: [], notes: [] }
    return {
      destinations: this.destinations.filter((d) => d.name.toLowerCase().includes(kw)),
      routes: this.routes.filter((r) => r.title.toLowerCase().includes(kw)),
      notes: this.notes.filter((n) => n.title.toLowerCase().includes(kw))
    }
  }

  /* ===== 用户互动（需 openid） ===== */

  private async toggle(openid: string, field: 'liked_note_ids' | 'favorite_route_ids' | 'followed_accounts', id: string) {
    const users = await loadUsers()
    const user = users[openid]
    if (!user) return { ok: false, error: '用户不存在，请先登录' }
    const list: string[] = user[field] || []
    user[field] = list.includes(id) ? list.filter((x) => x !== id) : [...list, id]
    await saveUsers(users)
    return { ok: true, list: user[field] }
  }

  async likeNote(openid: string, noteId: string) {
    if (!this.notes.some((n) => n.id === noteId)) return { ok: false, error: '笔记不存在' }
    return this.toggle(openid, 'liked_note_ids', noteId)
  }

  async favoriteRoute(openid: string, routeId: string) {
    if (!this.routes.some((r) => r.id === routeId)) return { ok: false, error: '行程不存在' }
    return this.toggle(openid, 'favorite_route_ids', routeId)
  }

  async followAccount(openid: string, accountName: string) {
    const exists = this.notes.some((n) => n.author.name === accountName) ||
      this.notes.some((n) => n.follow_card?.account.name === accountName)
    if (!exists) return { ok: false, error: '账号不存在' }
    return this.toggle(openid, 'followed_accounts', accountName)
  }

  async agreeTerms(openid: string) {
    const users = await loadUsers()
    if (!users[openid]) return { ok: false, error: '用户不存在，请先登录' }
    users[openid].agreed_terms_at = new Date().toISOString()
    await saveUsers(users)
    return { ok: true, agreed_terms_at: users[openid].agreed_terms_at }
  }

  async interaction(openid: string) {
    const u = (await loadUsers())[openid]
    return {
      liked_note_ids: u?.liked_note_ids || [],
      favorite_route_ids: u?.favorite_route_ids || [],
      followed_accounts: u?.followed_accounts || [],
      agreed_terms_at: u?.agreed_terms_at || ''
    }
  }
}
