import { randomBytes, randomInt, scryptSync, timingSafeEqual } from 'crypto'

const PASSWORD_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'

/** 生成随机初始密码（去除易混淆字符），用于新建账号/重置密码 */
export function generatePassword(length = 10): string {
  let out = ''
  for (let i = 0; i < length; i++) out += PASSWORD_CHARS[randomInt(0, PASSWORD_CHARS.length)]
  return out
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex')
  const hash = scryptSync(password, salt, 32).toString('hex')
  return `${salt}:${hash}`
}

export function verifyPassword(password: string, stored?: string | null): boolean {
  if (!stored) return false
  const [salt, hash] = stored.split(':')
  if (!salt || !hash) return false
  const actual = Buffer.from(hash, 'hex')
  const computed = scryptSync(password, salt, 32)
  return actual.length === computed.length && timingSafeEqual(actual, computed)
}
