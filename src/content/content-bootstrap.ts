import * as fs from 'fs'
import * as path from 'path'
import { PrismaService } from '../prisma/prisma.service'
import { validateDestinations, validateGroupProducts, validateHome, validateNotes, validateRegions, validateRoutes, validateSiteConfig } from './content.validate'
import { ContentBundle, ContentFile } from './content-store'

const files: ContentFile[] = ['regions', 'destinations', 'routes', 'notes', 'group-products', 'site', 'home']
const keyFor = (file: ContentFile) => file === 'group-products' ? 'groupProducts' : file

function readJson(file: ContentFile) {
  const filename = path.join(process.cwd(), 'data', 'content', `${file}.json`)
  return JSON.parse(fs.readFileSync(filename, 'utf8'))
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

export async function bootstrapContentFromLocalFiles(prisma: PrismaService): Promise<ContentBundle> {
  const values = Object.fromEntries(files.map((file) => [file, readJson(file)])) as Record<ContentFile, any>
  for (const file of files) validate(file, values[file], values.regions)

  const space = await prisma.contentSpace.upsert({
    where: { key: 'platform' },
    update: { name: '平台小程序内容', status: 'active' },
    create: { key: 'platform', name: '平台小程序内容' }
  })
  const snapshot: ContentBundle = {
    regions: values.regions,
    destinations: values.destinations,
    routes: values.routes,
    notes: values.notes,
    groupProducts: values['group-products'],
    site: values.site,
    home: values.home
  }

  for (const file of files) {
    await prisma.contentDocument.upsert({
      where: { spaceId_file: { spaceId: space.id, file } },
      update: { data: values[file], status: 'published', version: 1 },
      create: { spaceId: space.id, file, data: values[file], status: 'published', version: 1 }
    })
  }

  const latest = await prisma.contentRelease.findFirst({ where: { spaceId: space.id }, orderBy: { version: 'desc' } })
  const version = latest?.version || 1
  await prisma.contentRelease.upsert({
    where: { spaceId_version: { spaceId: space.id, version } },
    update: { snapshot: snapshot as any, status: 'published', publishedAt: new Date(), note: '首次启动自动初始化内容' },
    create: { spaceId: space.id, version, snapshot: snapshot as any, status: 'published', publishedAt: new Date(), note: '首次启动自动初始化内容' }
  })
  await prisma.contentAuditLog.create({
    data: {
      spaceId: space.id,
      action: 'import',
      entityType: 'content_bundle',
      summary: `启动时初始化 ${files.length} 份内容`
    }
  })
  return snapshot
}

export { files, keyFor }
