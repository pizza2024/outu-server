/**
 * M0 迁移脚本：把本地内容包上传到微信云开发云存储
 *
 * 前置（用户操作）：
 *   1. mp.weixin.qq.com → 云开发，开通/复用与云托管相同的环境（记环境 ID）
 *   2. .env 配置 CLOUD_ENV=环境ID（WX_APPID / WX_SECRET 已有）
 *   3. 云存储默认权限「所有用户可读」即可（小程序直链 https://{env}.tcb.qcloud.la/...）
 *
 * 用法（在 outu-server 目录下）：
 *   npx ts-node scripts/migrate-content-to-cloud.ts
 *
 * 上传内容：
 *   data/content/*.json                   → 云存储: content/*.json
 *   ../outu/src/assets/content/*.webp   → 云存储: images/*.webp
 *   图片键清单                            → 云存储: images/index.json
 */
import 'dotenv/config'
import * as fs from 'fs'
import * as path from 'path'
import { CloudStorageStore, ContentFile, CONTENT_FILES, jsonName } from '../src/content/content-store'

if (!process.env.CLOUD_ENV || !process.env.WX_APPID || !process.env.WX_SECRET) {
  console.error('缺少云开发配置：请在 .env 中配置 CLOUD_ENV（环境 ID），并确保 WX_APPID / WX_SECRET 已填')
  process.exit(1)
}

const CONTENT_DIR = path.join(__dirname, '..', 'data', 'content')
const IMAGE_DIR = path.resolve(__dirname, '..', '..', 'outu', 'src', 'assets', 'content')

async function main() {
  const store = new CloudStorageStore()
  const imgFiles = fs.existsSync(IMAGE_DIR) ? fs.readdirSync(IMAGE_DIR).filter((f) => f.endsWith('.webp')) : []

  console.log(`开始迁移 → 云开发环境 ${process.env.CLOUD_ENV}：${CONTENT_FILES.length} 份 JSON + ${imgFiles.length} 张图片`)

  for (const file of CONTENT_FILES) {
    const local = path.join(CONTENT_DIR, jsonName(file))
    const data = JSON.parse(fs.readFileSync(local, 'utf-8'))
    await store.saveFile(file as ContentFile, data)
    console.log('✓ content/' + jsonName(file))
  }
  for (const f of imgFiles) {
    await store.uploadRaw(`images/${f}`, fs.readFileSync(path.join(IMAGE_DIR, f)))
    console.log('✓ images/' + f)
  }
  const keys = imgFiles.map((f) => f.replace(/\.webp$/, ''))
  await store.uploadRaw('images/index.json', JSON.stringify(keys, null, 2))
  console.log(`✓ images/index.json（${keys.length} 个键）`)

  const imageBase = await store.discoverImageBase()
  console.log('迁移完成')
  console.log('')
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
  console.log(`小程序图片基址（填入 outu/config/prod.js 的 __IMAGE_BASE__）：`)
  console.log(`  '${imageBase}'`)
  console.log(`小程序后台 downloadFile 合法域名白名单添加：`)
  console.log(`  https://${new URL(imageBase).host}`)
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━')
}

main().catch((e) => {
  console.error('迁移失败：', e?.message || e)
  process.exit(1)
})
