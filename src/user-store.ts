import { PrismaClient } from '@prisma/client'

/** 兼容旧内容服务的用户视图；正式持久化使用 PostgreSQL。 */
export interface UserRecord {
  openid: string
  nickname: string
  avatar: string
  created_at: string
  last_login_at: string
  liked_note_ids?: string[]
  favorite_route_ids?: string[]
  followed_accounts?: string[]
  agreed_terms_at?: string
}

const prisma = new PrismaClient()
const appid = () => process.env.WX_APPID || 'legacy'

async function toRecord(user: any): Promise<UserRecord> {
  const binding = user.wechatBindings?.[0]
  const [likes, favorites, follows, agreement] = await Promise.all([
    prisma.userNoteLike.findMany({ where: { userId: user.id }, select: { noteId: true } }),
    prisma.userRouteFavorite.findMany({ where: { userId: user.id }, select: { routeId: true } }),
    prisma.userAccountFollow.findMany({ where: { userId: user.id }, select: { accountName: true } }),
    prisma.userTermsAgreement.findUnique({ where: { userId: user.id } })
  ])
  return {
    openid: binding?.openid || '',
    nickname: user.nickname || '',
    avatar: user.avatar || '',
    created_at: user.createdAt.toISOString(),
    last_login_at: user.updatedAt.toISOString(),
    liked_note_ids: likes.map((item) => item.noteId),
    favorite_route_ids: favorites.map((item) => item.routeId),
    followed_accounts: follows.map((item) => item.accountName),
    ...(agreement ? { agreed_terms_at: agreement.agreedAt.toISOString() } : {})
  }
}

export async function loadUsers(): Promise<Record<string, UserRecord>> {
  const users = await prisma.user.findMany({ include: { wechatBindings: { where: { appid: appid() }, take: 1 } } })
  const records = await Promise.all(users.map(toRecord))
  return Object.fromEntries(records.filter((record) => record.openid).map((record) => [record.openid, record]))
}

export async function saveUsers(users: Record<string, UserRecord>): Promise<void> {
  for (const record of Object.values(users)) {
    const binding = await prisma.wechatBinding.findUnique({ where: { appid_openid: { appid: appid(), openid: record.openid } } })
    if (!binding) continue
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: binding.userId }, data: { nickname: record.nickname, avatar: record.avatar } })
      await tx.userNoteLike.deleteMany({ where: { userId: binding.userId } })
      await tx.userRouteFavorite.deleteMany({ where: { userId: binding.userId } })
      await tx.userAccountFollow.deleteMany({ where: { userId: binding.userId } })
      if (record.liked_note_ids?.length) await tx.userNoteLike.createMany({ data: record.liked_note_ids.map((noteId) => ({ userId: binding.userId, noteId })), skipDuplicates: true })
      if (record.favorite_route_ids?.length) await tx.userRouteFavorite.createMany({ data: record.favorite_route_ids.map((routeId) => ({ userId: binding.userId, routeId })), skipDuplicates: true })
      if (record.followed_accounts?.length) await tx.userAccountFollow.createMany({ data: record.followed_accounts.map((accountName) => ({ userId: binding.userId, accountName })), skipDuplicates: true })
      if (record.agreed_terms_at) await tx.userTermsAgreement.upsert({ where: { userId: binding.userId }, update: { agreedAt: new Date(record.agreed_terms_at) }, create: { userId: binding.userId, agreedAt: new Date(record.agreed_terms_at) } })
    })
  }
}

export async function touchUser(openid: string): Promise<UserRecord> {
  const existing = await prisma.wechatBinding.findUnique({ where: { appid_openid: { appid: appid(), openid } }, include: { user: { include: { wechatBindings: { where: { appid: appid() }, take: 1 } } } } })
  const user = existing?.user || await prisma.user.create({ data: { nickname: '', avatar: '', wechatBindings: { create: { appid: appid(), openid } } }, include: { wechatBindings: { where: { appid: appid() }, take: 1 } } })
  await prisma.user.update({ where: { id: user.id }, data: { updatedAt: new Date() } })
  return toRecord(user)
}

export async function updateUser(openid: string, patch: Partial<UserRecord>): Promise<UserRecord | null> {
  const binding = await prisma.wechatBinding.findUnique({ where: { appid_openid: { appid: appid(), openid } }, include: { user: { include: { wechatBindings: { where: { appid: appid() }, take: 1 } } } } })
  if (!binding) return null
  const user = await prisma.user.update({ where: { id: binding.userId }, data: { ...(patch.nickname !== undefined ? { nickname: patch.nickname } : {}), ...(patch.avatar !== undefined ? { avatar: patch.avatar } : {}) }, include: { wechatBindings: { where: { appid: appid() }, take: 1 } } })
  return toRecord(user)
}
