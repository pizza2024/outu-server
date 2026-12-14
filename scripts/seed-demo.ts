import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { hashPassword } from '../src/common/password'

const prisma = new PrismaClient()

async function main() {
  const basicPlan = await prisma.plan.upsert({
    where: { code: 'basic' },
    update: {},
    create: { code: 'basic', name: '基础版', durationDays: 90, maxTeams: 3, maxMembers: 15, priceCents: 199900 }
  })
  const proPlan = await prisma.plan.upsert({
    where: { code: 'pro' },
    update: {},
    create: { code: 'pro', name: '专业版', durationDays: 365, maxTeams: 15, maxMembers: 100, priceCents: 1299900 }
  })

  const admin = await prisma.user.upsert({
    where: { phone: '13800000000' },
    update: {},
    create: {
      phone: '13800000000',
      passwordHash: hashPassword('Demo@123456'),
      nickname: '平台运营',
      isPlatformAdmin: true
    }
  })

  const boss = await prisma.user.upsert({
    where: { phone: '13800000001' },
    update: {},
    create: {
      phone: '13800000001',
      passwordHash: hashPassword('Demo@123456'),
      nickname: '西域风光老板'
    }
  })

  const leader = await prisma.user.upsert({
    where: { phone: '13800000002' },
    update: {},
    create: {
      phone: '13800000002',
      passwordHash: hashPassword('Demo@123456'),
      nickname: '张队（新疆）'
    }
  })

  const guide = await prisma.user.upsert({
    where: { phone: '13800000003' },
    update: {},
    create: {
      phone: '13800000003',
      passwordHash: hashPassword('Demo@123456'),
      nickname: '小李（导游）'
    }
  })

  const tourist = await prisma.user.upsert({
    where: { phone: '13800000009' },
    update: {},
    create: {
      phone: '13800000009',
      passwordHash: hashPassword('Demo@123456'),
      nickname: '演示游客'
    }
  })

  const tenant = await prisma.tenant.upsert({
    where: { slug: 'xinjiang' },
    update: {},
    create: {
      name: '西域风光定制旅行',
      slug: 'xinjiang',
      brandColor: '#0F766E',
      slogan: '深耕新疆十年，只做纯玩小团',
      description: '拥有喀纳斯、伊犁、喀什多支自营车队与持证导游团队，提供 2-6 人精品小团、家庭包车与旅拍服务。',
      contactWechat: 'xinjiang-travel',
      contactPhone: '13800000001'
    }
  })

  await prisma.subscription.upsert({
    where: { orderNo: 'SUB-DEMO-001' },
    update: {},
    create: {
      tenantId: tenant.id,
      planId: proPlan.id,
      orderNo: 'SUB-DEMO-001',
      amountCents: proPlan.priceCents,
      startsAt: new Date(),
      expiresAt: new Date(Date.now() + 365 * 86400_000)
    }
  })

  await prisma.membership.upsert({
    where: { tenantId_userId: { tenantId: tenant.id, userId: boss.id } },
    update: {},
    create: { tenantId: tenant.id, userId: boss.id, role: 'owner' }
  })

  const team = await prisma.team.upsert({
    where: { tenantId_name: { tenantId: tenant.id, name: '伊犁地接一队' } },
    update: {},
    create: { tenantId: tenant.id, name: '伊犁地接一队', serviceCities: ['伊宁', '那拉提', '赛里木湖'] }
  })

  await prisma.membership.upsert({
    where: { tenantId_userId: { tenantId: tenant.id, userId: leader.id } },
    update: {},
    create: { tenantId: tenant.id, userId: leader.id, teamId: team.id, role: 'leader' }
  })
  await prisma.membership.upsert({
    where: { tenantId_userId: { tenantId: tenant.id, userId: guide.id } },
    update: {},
    create: { tenantId: tenant.id, userId: guide.id, teamId: team.id, role: 'member' }
  })
  await prisma.team.update({ where: { id: team.id }, data: { leaderId: leader.id } })

  const productCount = await prisma.product.count({ where: { tenantId: tenant.id } })
  if (productCount === 0) {
    await prisma.product.createMany({
      data: [
        {
          tenantId: tenant.id,
          teamId: team.id,
          title: '伊犁环线 6 日纯玩小团｜赛里木湖+那拉提+独库公路',
          cover: 'note-lijiang',
          days: 6,
          priceCents: 368000,
          locationLabel: '新疆 · 伊犁',
          serviceCities: ['伊宁', '赛里木湖', '那拉提'],
          highlights: ['2-6 人同龄拼车，随走随停', '本地持证导游带队，无购物无隐形消费', '赠送赛里木湖环湖旅拍'],
          includes: ['全程商务车交通', '5 晚精选住宿', '专业司导服务', '景点首道门票'],
          excludes: ['往返大交通', '个人餐饮消费'],
          status: 'published',
          dayPlans: [
            { day: 1, title: '伊宁集合', text: '接机入住酒店，自由逛六星街，品尝手工冰淇淋。' },
            { day: 2, title: '赛里木湖环湖', text: '全天环湖游览，打卡 S 弯公路与克勒涌珠，傍晚入住湖边民宿。' },
            { day: 3, title: '果子沟大桥 → 伊宁', text: '上午拍摄果子沟大桥，下午返回伊宁休整。' },
            { day: 4, title: '那拉提空中草原', text: '游览那拉提草原，体验哈萨克族家访。' },
            { day: 5, title: '独库公路北段', text: '穿越独库公路，一天看四季，抵达巴音布鲁克。' },
            { day: 6, title: '返程送机', text: '根据航班时间送机，结束愉快旅程。' }
          ]
        },
        {
          tenantId: tenant.id,
          teamId: team.id,
          title: '喀纳斯+禾木 4 日秋色包车｜图瓦人家访+白哈巴',
          cover: 'banner-snow',
          days: 4,
          priceCents: 298000,
          locationLabel: '新疆 · 阿勒泰',
          serviceCities: ['喀纳斯', '禾木', '白哈巴'],
          highlights: ['禾木小木屋连住两晚', '清晨神仙湾晨雾摄影'],
          includes: ['越野车包车', '3 晚住宿', '门票及区间车'],
          excludes: ['正餐自理'],
          status: 'published',
          dayPlans: [
            { day: 1, title: '布尔津 → 喀纳斯', text: '沿额尔齐斯河前行，下午登观鱼台俯瞰喀纳斯湖。' },
            { day: 2, title: '喀纳斯三湾 → 禾木', text: '徒步卧龙湾、月亮湾、神仙湾，傍晚前往禾木。' },
            { day: 3, title: '禾木全天', text: '哈登平台看日出，体验图瓦人家访与骑马。' },
            { day: 4, title: '禾木 → 阿勒泰送机', text: '返程送机。' }
          ]
        }
      ]
    })
  }

  const secondTenant = await prisma.tenant.upsert({
    where: { slug: 'dali' },
    update: {},
    create: {
      name: '大理慢行文旅',
      slug: 'dali',
      brandColor: '#2563EB',
      slogan: '苍山洱海，把时间留给风景',
      description: '专注大理、丽江、香格里拉深度慢游与民宿度假定制。',
      contactWechat: 'dali-slow-travel'
    }
  })
  await prisma.membership.upsert({
    where: { tenantId_userId: { tenantId: secondTenant.id, userId: admin.id } },
    update: {},
    create: { tenantId: secondTenant.id, userId: admin.id, role: 'owner' }
  })
  await prisma.subscription.upsert({
    where: { orderNo: 'SUB-DEMO-002' },
    update: {},
    create: {
      tenantId: secondTenant.id,
      planId: basicPlan.id,
      orderNo: 'SUB-DEMO-002',
      amountCents: basicPlan.priceCents,
      startsAt: new Date(),
      expiresAt: new Date(Date.now() + 90 * 86400_000)
    }
  })

  console.log('演示数据已就绪：')
  console.log('  平台超管：13800000000 / Demo@123456')
  console.log('  老板：    13800000001 / Demo@123456（西域风光定制旅行）')
  console.log('  队长：    13800000002 / Demo@123456（伊犁地接一队）')
  console.log('  组员导游：13800000003 / Demo@123456（伊犁地接一队）')
  console.log('  演示游客：13800000009 / Demo@123456')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
