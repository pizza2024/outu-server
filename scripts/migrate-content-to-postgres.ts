import 'dotenv/config'
import * as fs from 'fs'
import * as path from 'path'
import { PrismaClient } from '@prisma/client'
import { validateDestinations, validateGroupProducts, validateHome, validateNotes, validateRegions, validateRoutes, validateSiteConfig } from '../src/content/content.validate'
import { UserRecord } from '../src/user-store'

const prisma = new PrismaClient()
const contentDir = path.join(process.cwd(), 'data', 'content')
const files = ['regions', 'destinations', 'routes', 'notes', 'group-products', 'site', 'home'] as const

type ContentFile = typeof files[number]

function readJson(file: ContentFile) {
  return JSON.parse(fs.readFileSync(path.join(contentDir, `${file}.json`), 'utf8'))
}

function validate(file: ContentFile, data: any, regions: any[]) {
  const name = `${file}.json`
  if (file === 'regions') validateRegions(name, data)
  if (file === 'destinations') validateDestinations(name, data, new Set(regions.map((item) => item.id)))
  if (file === 'routes') validateRoutes(name, data)
  if (file === 'notes') validateNotes(name, data)
  if (file === 'group-products') validateGroupProducts(name, data)
  if (file === 'site') validateSiteConfig(name, data)
  if (file === 'home') validateHome(name, data)
}

async function migrateContent() {
  const values = Object.fromEntries(files.map((file) => [file, readJson(file)])) as Record<ContentFile, any>
  for (const file of files) validate(file, values[file], values.regions)

  const space = await prisma.contentSpace.upsert({
    where: { key: 'platform' },
    update: { name: '平台小程序内容', status: 'active' },
    create: { key: 'platform', name: '平台小程序内容' }
  })
  const snapshot = {
    regions: values.regions,
    destinations: values.destinations,
    routes: values.routes,
    notes: values.notes,
    groupProducts: values['group-products'],
    site: values.site,
    home: values.home
  }

  for (const file of files) {
    const data = file === 'group-products' ? values[file] : values[file]
    await prisma.contentDocument.upsert({
      where: { spaceId_file: { spaceId: space.id, file } },
      update: { data, status: 'published', version: 1 },
      create: { spaceId: space.id, file, data, status: 'published', version: 1 }
    })
  }
  const latest = await prisma.contentRelease.findFirst({ where: { spaceId: space.id }, orderBy: { version: 'desc' } })
  const version = latest?.version || 0
  await prisma.contentRelease.upsert({
    where: { spaceId_version: { spaceId: space.id, version: version || 1 } },
    update: { snapshot, status: 'published', publishedAt: new Date(), note: '从 data/content 迁移' },
    create: { spaceId: space.id, version: version || 1, snapshot, status: 'published', publishedAt: new Date(), note: '从 data/content 迁移' }
  })

  const assetDir = path.resolve(process.cwd(), '..', 'outu', 'src', 'assets', 'content')
  let assets = 0
  if (fs.existsSync(assetDir)) {
    for (const name of fs.readdirSync(assetDir)) {
      const match = /^(.*)\.(jpe?g|png|webp)$/i.exec(name)
      if (!match) continue
      await prisma.contentAsset.upsert({
        where: { spaceId_key: { spaceId: space.id, key: match[1] } },
        update: { mimeType: `image/${match[2].toLowerCase() === 'jpg' ? 'jpeg' : match[2].toLowerCase()}` },
        create: { spaceId: space.id, key: match[1], storage: 'local', mimeType: `image/${match[2].toLowerCase() === 'jpg' ? 'jpeg' : match[2].toLowerCase()}` }
      })
      assets++
    }
  }
  await prisma.contentAuditLog.create({ data: { spaceId: space.id, action: 'import', entityType: 'content_bundle', summary: `导入 ${files.length} 份内容，${assets} 个图片资源`, afterData: snapshot } })
  return { spaceId: space.id, files: files.length, assets }
}

async function migrateUsers() {
  const file = path.join(process.cwd(), 'data', 'users.json')
  if (!fs.existsSync(file)) return { users: 0, likes: 0, favorites: 0, follows: 0, agreements: 0 }
  const users = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, UserRecord>
  const appid = process.env.WX_APPID || 'legacy'
  const counts = { users: 0, likes: 0, favorites: 0, follows: 0, agreements: 0 }
  for (const record of Object.values(users)) {
    const binding = await prisma.wechatBinding.findUnique({ where: { appid_openid: { appid, openid: record.openid } } })
    const user = binding
      ? await prisma.user.update({ where: { id: binding.userId }, data: { nickname: record.nickname || undefined, avatar: record.avatar || undefined } })
      : await prisma.user.create({ data: { nickname: record.nickname || '', avatar: record.avatar || '', wechatBindings: { create: { appid, openid: record.openid } } } })
    counts.users++
    for (const noteId of record.liked_note_ids || []) {
      await prisma.userNoteLike.upsert({ where: { userId_noteId: { userId: user.id, noteId } }, update: {}, create: { userId: user.id, noteId } })
      counts.likes++
    }
    for (const routeId of record.favorite_route_ids || []) {
      await prisma.userRouteFavorite.upsert({ where: { userId_routeId: { userId: user.id, routeId } }, update: {}, create: { userId: user.id, routeId } })
      counts.favorites++
    }
    for (const accountName of record.followed_accounts || []) {
      await prisma.userAccountFollow.upsert({ where: { userId_accountName: { userId: user.id, accountName } }, update: {}, create: { userId: user.id, accountName } })
      counts.follows++
    }
    if (record.agreed_terms_at) {
      await prisma.userTermsAgreement.upsert({ where: { userId: user.id }, update: { agreedAt: new Date(record.agreed_terms_at) }, create: { userId: user.id, agreedAt: new Date(record.agreed_terms_at) } })
      counts.agreements++
    }
  }
  return counts
}

async function main() {
  const content = await migrateContent()
  const users = await migrateUsers()
  console.log(JSON.stringify({ content, users }, null, 2))
}

main().catch((error) => { console.error(error); process.exitCode = 1 }).finally(() => prisma.$disconnect())
