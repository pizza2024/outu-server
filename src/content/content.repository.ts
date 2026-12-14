import { Injectable } from '@nestjs/common'
import { PrismaService } from '../prisma/prisma.service'
import { ContentBundle, ContentFile } from './content-store'
import { bootstrapContentFromLocalFiles } from './content-bootstrap'

const keyFor = (file: ContentFile) => file === 'group-products' ? 'groupProducts' : file
const files: ContentFile[] = ['regions', 'destinations', 'routes', 'notes', 'group-products', 'site', 'home']

@Injectable()
export class ContentRepository {
  constructor(private readonly prisma: PrismaService) {}

  async ensurePlatformSpace() {
    return this.prisma.contentSpace.upsert({
      where: { key: 'platform' },
      update: {},
      create: { key: 'platform', name: '平台小程序内容' }
    })
  }

  async loadPublished(spaceKey = 'platform'): Promise<ContentBundle> {
    const space = await this.prisma.contentSpace.findUnique({ where: { key: spaceKey } })
    if (!space) throw new Error(`内容空间不存在：${spaceKey}`)
    const documents = await this.prisma.contentDocument.findMany({ where: { spaceId: space.id, status: 'published', file: { in: files } } })
    const byFile = new Map(documents.map((document) => [document.file, document.data]))
    const missing = files.filter((file) => !byFile.has(file))
    if (missing.length) throw new Error(`内容空间缺少文件：${missing.join(', ')}`)
    return {
      regions: byFile.get('regions'),
      destinations: byFile.get('destinations'),
      routes: byFile.get('routes'),
      notes: byFile.get('notes'),
      groupProducts: byFile.get('group-products'),
      site: byFile.get('site'),
      home: byFile.get('home')
    }
  }

  async saveFile(file: ContentFile, data: any, actorId?: string, spaceKey = 'platform') {
    const space = await this.ensurePlatformSpace()
    const previous = await this.prisma.contentDocument.findUnique({ where: { spaceId_file: { spaceId: space.id, file } } })
    const document = await this.prisma.contentDocument.upsert({
      where: { spaceId_file: { spaceId: space.id, file } },
      update: { data, status: 'draft', version: { increment: 1 }, updatedById: actorId },
      create: { spaceId: space.id, file, data, status: 'draft', updatedById: actorId }
    })
    if (Array.isArray(previous?.data) && Array.isArray(data)) {
      const nextIds = new Set(data.map((item: any) => item?.id).filter(Boolean))
      const removed = previous.data.filter((item: any) => item?.id && !nextIds.has(item.id))
      if (removed.length) await this.prisma.contentTrash.createMany({ data: removed.map((item: any) => ({ spaceId: space.id, file, itemId: item.id, data: item, deletedById: actorId })) })
    }
    await this.prisma.contentAuditLog.create({ data: { spaceId: space.id, actorId, action: 'edit', entityType: file, entityId: document.id, summary: `编辑 ${file}`, beforeData: previous?.data, afterData: data } })
    return document
  }

  async schedulePublish(at: Date, actorId?: string, note = '', spaceKey = 'platform') {
    const space = await this.ensurePlatformSpace()
    const documents = await this.prisma.contentDocument.findMany({ where: { spaceId: space.id, file: { in: files } } })
    if (documents.length !== files.length) throw new Error('内容不完整，无法定时发布')
    const snapshot = Object.fromEntries(documents.map((document) => [keyFor(document.file as ContentFile), document.data]))
    const latest = await this.prisma.contentRelease.findFirst({ where: { spaceId: space.id }, orderBy: { version: 'desc' } })
    return this.prisma.contentRelease.create({ data: { spaceId: space.id, version: (latest?.version || 0) + 1, status: 'scheduled', snapshot, note, scheduledAt: at, publishedById: actorId } })
  }

  async dueScheduled(spaceKey = 'platform') {
    const space = await this.ensurePlatformSpace()
    return this.prisma.contentRelease.findMany({ where: { spaceId: space.id, status: 'scheduled', scheduledAt: { lte: new Date() } }, orderBy: { scheduledAt: 'asc' } })
  }

  async activateRelease(releaseId: string, actorId?: string) {
    const space = await this.ensurePlatformSpace()
    return this.prisma.$transaction(async (tx) => {
      const release = await tx.contentRelease.findFirst({ where: { id: releaseId, spaceId: space.id, status: 'scheduled' } })
      if (!release) return null
      const snapshot = release.snapshot as Record<string, any>
      for (const file of files) await tx.contentDocument.update({ where: { spaceId_file: { spaceId: space.id, file } }, data: { data: snapshot[keyFor(file)], status: 'published', publishAt: new Date(), updatedById: actorId } })
      await tx.contentRelease.updateMany({ where: { spaceId: space.id, status: 'published' }, data: { status: 'archived' } })
      return tx.contentRelease.update({ where: { id: release.id }, data: { status: 'published', publishedAt: new Date() } })
    })
  }

  async trash(spaceKey = 'platform') {
    const space = await this.ensurePlatformSpace()
    return this.prisma.contentTrash.findMany({ where: { spaceId: space.id, restoredAt: null }, orderBy: { deletedAt: 'desc' } })
  }

  async restoreTrash(id: string, actorId?: string) {
    const item = await this.prisma.contentTrash.findUnique({ where: { id } })
    if (!item || item.restoredAt) throw new Error('回收站记录不存在')
    const document = await this.prisma.contentDocument.findUnique({ where: { spaceId_file: { spaceId: item.spaceId, file: item.file } } })
    if (!document || !Array.isArray(document.data)) throw new Error('原内容文档不存在')
    const data = [...document.data, item.data]
    await this.prisma.$transaction([this.prisma.contentDocument.update({ where: { id: document.id }, data: { data, status: 'draft', updatedById: actorId } }), this.prisma.contentTrash.update({ where: { id }, data: { restoredAt: new Date() } }), this.prisma.contentAuditLog.create({ data: { spaceId: item.spaceId, actorId, action: 'restore', entityType: item.file, entityId: item.itemId, summary: `从回收站恢复 ${item.itemId}` } })])
    return item
  }

  async acquireLock(file: string, itemId: string, userId: string, minutes = 30, spaceKey = 'platform') {
    const space = await this.ensurePlatformSpace()
    const expiresAt = new Date(Date.now() + minutes * 60 * 1000)
    const existing = await this.prisma.contentLock.findUnique({ where: { spaceId_file_itemId: { spaceId: space.id, file, itemId } } })
    if (existing && existing.expiresAt > new Date() && existing.userId !== userId) throw new Error('该内容正在被其他管理员编辑')
    return this.prisma.contentLock.upsert({ where: { spaceId_file_itemId: { spaceId: space.id, file, itemId } }, update: { userId, expiresAt }, create: { spaceId: space.id, file, itemId, userId, expiresAt } })
  }

  async releaseLock(file: string, itemId: string, userId: string, spaceKey = 'platform') {
    const space = await this.ensurePlatformSpace()
    return this.prisma.contentLock.deleteMany({ where: { spaceId: space.id, file, itemId, userId } })
  }

  async publish(actorId?: string, note = '', spaceKey = 'platform') {
    const space = await this.ensurePlatformSpace()
    return this.prisma.$transaction(async (tx) => {
      const documents = await tx.contentDocument.findMany({ where: { spaceId: space.id, file: { in: files } } })
      if (documents.length !== files.length) throw new Error('内容不完整，无法发布')
      const snapshot: Record<string, any> = {}
      for (const document of documents) snapshot[keyFor(document.file as ContentFile)] = document.data
      const latest = await tx.contentRelease.findFirst({ where: { spaceId: space.id }, orderBy: { version: 'desc' } })
      const version = (latest?.version || 0) + 1
      await tx.contentDocument.updateMany({ where: { spaceId: space.id }, data: { status: 'published' } })
      const release = await tx.contentRelease.create({ data: { spaceId: space.id, version, status: 'published', snapshot, note, publishedById: actorId, publishedAt: new Date() } })
      await tx.contentRelease.updateMany({ where: { spaceId: space.id, id: { not: release.id }, status: 'published' }, data: { status: 'archived' } })
      await tx.contentAuditLog.create({ data: { spaceId: space.id, actorId, action: 'publish', entityType: 'content_release', entityId: release.id, summary: `发布第 ${version} 版`, afterData: snapshot } })
      return release
    })
  }

  async recordAsset(key: string, metadata: { mimeType?: string; sizeBytes?: number; storage?: string; actorId?: string } = {}) {
    const space = await this.ensurePlatformSpace()
    return this.prisma.contentAsset.upsert({
      where: { spaceId_key: { spaceId: space.id, key } },
      update: { mimeType: metadata.mimeType || '', sizeBytes: metadata.sizeBytes || 0, storage: metadata.storage || 'cloud', createdById: metadata.actorId },
      create: { spaceId: space.id, key, mimeType: metadata.mimeType || '', sizeBytes: metadata.sizeBytes || 0, storage: metadata.storage || 'cloud', createdById: metadata.actorId }
    })
  }

  async bootstrapFromLocalFiles() {
    return bootstrapContentFromLocalFiles(this.prisma)
  }

  async currentBundle(spaceKey = 'platform') {
    return this.loadPublished(spaceKey)
  }

  async releases(spaceKey = 'platform') {
    const space = await this.ensurePlatformSpace()
    return this.prisma.contentRelease.findMany({ where: { spaceId: space.id }, orderBy: { version: 'desc' }, select: { id: true, version: true, status: true, note: true, publishedAt: true, scheduledAt: true, createdAt: true } })
  }

  async release(id: string, spaceKey = 'platform') {
    const space = await this.ensurePlatformSpace()
    return this.prisma.contentRelease.findFirst({ where: { id, spaceId: space.id }, select: { id: true, version: true, status: true, note: true, publishedAt: true, createdAt: true, snapshot: true } })
  }

  async rollback(releaseId: string, actorId?: string, spaceKey = 'platform') {
    const space = await this.ensurePlatformSpace()
    return this.prisma.$transaction(async (tx) => {
      const release = await tx.contentRelease.findFirst({ where: { id: releaseId, spaceId: space.id } })
      if (!release) throw new Error('发布版本不存在')
      const snapshot = release.snapshot as Record<string, any>
      for (const file of files) {
        const data = snapshot[keyFor(file)]
        if (data === undefined) throw new Error(`版本缺少 ${file}`)
        await tx.contentDocument.upsert({ where: { spaceId_file: { spaceId: space.id, file } }, update: { data, status: 'published', version: { increment: 1 }, updatedById: actorId }, create: { spaceId: space.id, file, data, status: 'published', updatedById: actorId } })
      }
      await tx.contentRelease.updateMany({ where: { spaceId: space.id, status: 'published' }, data: { status: 'archived' } })
      const next = await tx.contentRelease.create({ data: { spaceId: space.id, version: (await tx.contentRelease.count({ where: { spaceId: space.id } })) + 1, status: 'published', snapshot, note: `回滚自第 ${release.version} 版`, publishedById: actorId, publishedAt: new Date() } })
      await tx.contentAuditLog.create({ data: { spaceId: space.id, actorId, action: 'rollback', entityType: 'content_release', entityId: next.id, summary: `回滚至第 ${release.version} 版` } })
      return next
    })
  }
}
