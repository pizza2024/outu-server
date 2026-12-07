import * as fs from 'fs'
import * as path from 'path'

/** 用户记录：含微信资料与本地互动状态（点赞/收藏/关注/协议同意） */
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

/**
 * 用户存储：MVP 用 JSON 文件（云托管实例重启会丢，正式环境建议接数据库）
 * 文件放在容器可写的 data 目录
 */
const DATA_FILE = path.join(process.cwd(), 'data', 'users.json')

export function loadUsers(): Record<string, UserRecord> {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf-8'))
  } catch {
    return {}
  }
}

export function saveUsers(users: Record<string, UserRecord>) {
  fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true })
  fs.writeFileSync(DATA_FILE, JSON.stringify(users, null, 2))
}

export function touchUser(openid: string): UserRecord {
  const users = loadUsers()
  if (!users[openid]) {
    users[openid] = {
      openid,
      nickname: '',
      avatar: '',
      created_at: new Date().toISOString(),
      last_login_at: new Date().toISOString()
    }
  } else {
    users[openid].last_login_at = new Date().toISOString()
  }
  saveUsers(users)
  return users[openid]
}

/** 更新单个用户的互动字段 */
export function updateUser(openid: string, patch: Partial<UserRecord>): UserRecord | null {
  const users = loadUsers()
  if (!users[openid]) return null
  users[openid] = { ...users[openid], ...patch }
  saveUsers(users)
  return users[openid]
}
