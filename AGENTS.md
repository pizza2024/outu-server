# AGENTS.md

> 本文件面向 AI 编程助手，快速了解 `outu-server` 项目（2026-12 重构版：内容浏览型，**无 AI 生成**）。

## 项目概述

「鸥途」后端服务，基于 **NestJS**（Node.js / TypeScript）。核心能力：

- **内容只读 API**：目的地宫格、顾问推荐行程（含逐日行程详情）、精选笔记、轻奢小团产品、本地搜索、运营配置。
- **微信登录**：`code` 换 `openid`（jscode2session），头像昵称资料保存。
- **用户互动**：笔记点赞、行程收藏、账号关注、协议同意记录。
- **地接业务（Demo 已落地，支付暂为模拟）**：多租户（老板品牌）、地接团队/成员账号、RBAC 权限、地接产品、游客下单/模拟支付、派单→队长接单→指派导游→履约完成全链路。

## 技术栈

- 运行时 Node.js 20；NestJS 10.x（Express 平台）；TypeScript 5.4.x
- 内容存储：PostgreSQL 16 + Prisma 6（内容空间、草稿、发布版本、审计；迁移输入保留在 `data/content/*.json`；首次启动内容为空时由 `src/content/content-bootstrap.ts` 自动从镜像内 JSON 初始化，幂等）
- 业务数据库：PostgreSQL 16 + Prisma 6（`prisma/schema.prisma`；本地 `docker compose up -d`）
- 游客资料与互动：PostgreSQL（微信绑定、点赞、收藏、关注、协议同意；`data/users.json` 仅作迁移输入）
- 部署：Docker（`node:20-alpine` 多阶段构建）+ 微信云托管

## 项目结构

```text
outu-server/
├── src/
│   ├── main.ts                 # 入口
│   ├── app.module.ts           # 根模块（Auth + Content）
│   ├── user-store.ts           # users.json 读写（微信资料 + 互动状态）
│   ├── auth/                   # 微信登录模块（login/check/profile）
│   ├── content/                # 内容模块
│   │   ├── content.module.ts
│   │   ├── content.controller.ts  # /api/home/feed、/api/regions、/api/routes*、
│   │   │                          # /api/notes*、/api/group-products、/api/search、
│   │   │                          # /api/site-config、/api/interaction、互动 POST
│   │   ├── content.service.ts     # 内容查询 + 互动读写 + replaceFile（管理台写入）
│   │   ├── content.validate.ts    # 内容包启动校验（坏数据抛错指明文件/字段）
│   │   └── content-store.ts       # 存储抽象：云开发云存储（生产）/ 本地 JSON（开发降级）
│   ├── admin/                  # 管理台模块
│   │   ├── admin.module.ts
│   │   ├── admin.controller.ts    # /admin/api/*（登录/内容 CRUD/图片/导出）+ /admin 页面
│   │   └── admin-auth.service.ts  # scrypt 密码校验 + token + 登录限流
│   └── poster/                 # 小程序码（PosterController，可选保留）
├── admin/index.html            # 内容管理台单页（/admin，免构建 vanilla JS，随后端分发）
├── admin-web/                  # 地接业务管理端源码（React 18 + Vite 5 + Ant Design 5，base=/console/）
├── console/                    # admin-web 构建产物（gitignore，由 NestJS /console 托管，含 SPA 回退）
├── prisma/schema.prisma        # 业务库模型：Tenant/Plan/Subscription/User/WechatBinding/Team/Membership/Product/Order/OrderEvent
├── src/
│   ├── common/                 # JWT 守卫、租户守卫、角色守卫、scrypt 密码工具
│   ├── tenant/                 # /api/brands、/api/tenant/{brand,teams,members}
│   ├── product/                # /api/products、/api/tenant/products
│   ├── order/                  # /api/orders（含 :id/mock-pay 模拟支付）、/api/workbench/*
│   └── platform/               # /api/platform/*（平台超管：租户开通、套餐续费、全平台订单）
├── scripts/migrate-content-to-cloud.ts  # M0 迁移脚本：本地内容包 → 云开发云存储
├── data/
│   ├── content/                # 本地降级内容包（云存储不可用时使用；云存储为生产真源）
│   └── users.json              # 用户（gitignore，运行时生成）
├── dist/                       # 编译输出
├── .env.example
├── package.json / tsconfig.json / Dockerfile
```

## 环境变量

| 变量名 | 说明 | 默认值 |
| --- | --- | --- |
| `PORT` | 监听端口（本地 dev） | 本地 `3100`，Docker `80` |
| `API_TOKEN` | 可选接口令牌，配置后需 `x-outu-token` | - |
| `WX_APPID` / `WX_SECRET` | 微信小程序登录（必填）；云开发 API 复用其换 access_token | - |
| `CLOUD_ENV` | 云开发环境 ID（配置后内容为云存储真源，否则本地降级） | - |
| `DEPLOY_MODE` | `saas`（多租户）或 `standalone`（单老板独立部署） | `saas` |
| `DATABASE_URL` | PostgreSQL 连接串 | 本地 Docker `outu/outu_dev_2026` |
| `JWT_SECRET` / `JWT_REFRESH_SECRET` | 用户登录令牌密钥（生产必改） | 开发默认值 |

## 地接业务本地启动

```bash
docker compose up -d          # 启动 outu-postgres（localhost:5432）
npm install                   # postinstall 自动 prisma generate
npm run db:migrate            # 执行数据库迁移
npm run db:seed               # 写入演示账号：平台 13800000000 / 老板 13800000001 / 队长 13800000002 / 导游 13800000003（密码均 Demo@123456）
npm run dev                   # http://127.0.0.1:3100/console 为业务管理端，/admin 为内容管理台

# 本地库密码：通过环境变量 ${POSTGRES_PASSWORD} 配置，默认 outu-local-dev-2026（已存在的数据卷不会被改密）
# 新建成员/开通老板账号不再使用固定默认密码：留空自动生成随机初始密码，首次登录强制修改

# 修改业务管理端前端（outu-server/admin-web/）：
cd admin-web && npm install
npm run dev                   # Vite 热更新（5173 端口，/api 自动代理到 3100）
npm run build                 # 构建到 ../console，由 NestJS 直接分发
```

## 接口一览

内容只读（GET）：`/api/home/feed?page=`、`/api/regions`、`/api/routes?region=&destination=`、`/api/routes/:id`、`/api/notes?tab=follow|featured&openid=`、`/api/notes/:id`、`/api/group-products?cat=`、`/api/search?q=`、`/api/site-config`、`/api/interaction?openid=`

互动写入（POST，body 带 `openid`）：`/api/notes/:id/like`、`/api/routes/:id/favorite`、`/api/accounts/:name/follow`、`/api/terms/agree`

其他（POST）：`/api/auth/login`（`{ code }`）、`/api/auth/profile`、`/api/auth/check`、`/api/poster/qrcode`

统一约定：内容接口返回 `{ items: [...] }` 或实体本身；错误返回 `{ error: '...' }` 或 `{ ok: false, error }`；鉴权失败 401。

## 内容包规范

- JSON schema 与前端 `outu/src/types/index.ts` 对应；`content.validate.ts` 是校验真源。
- 图片字段只存**键名**（如 `"dest-singapore"`），真实图片在前端 `outu/src/assets/content/` 打包映射。
- 新增内容步骤：改 `data/content/*.json` → `npm run build` → 重启/重部署。**启动日志会打印导入统计；坏数据直接抛错阻止启动。**
- 首次连接空库时，应用启动会自动执行 Prisma migrations 后从镜像内 `data/content` 初始化内容（`content-bootstrap.ts`），无需手动跑 `npm run db:migrate-content`；该脚本仍保留用于本地重灌。
- 轻奢小团（`group-products`）可选字段 `product_id` / `tenant_slug`：有关联时小程序卡片跳业务产品详情并走下单/派单链路；无关联时仅展示并弹在线咨询。`/api/platform/products` 供内容运营选择全平台产品。

## 代码风格

- TypeScript，单引号，行尾不加分号；NestJS 装饰器/类标准风格。
- 私有方法 `private methodName()`；环境变量读 `process.env.*`。
- 对微信 API（`api.weixin.qq.com`）的请求必须走 `rejectUnauthorized: false` 的 https.Agent（云托管网关注入自签名证书）。

## 测试

无测试框架。验收门槛：`npm run build` 通过 + 启动日志 `[内容包] 导入完成：…`。

## 安全与部署

- `.env`、`data/users.json`、`dist/` 已 gitignore，切勿提交密钥。
- `API_TOKEN` 未配置时接口可直接访问，仅适合内部/本地调试。
- 互动接口用 body 里的 openid 标识用户（MVP 级别），接数据库时需升级为 token 鉴权。
- Docker 镜像默认监听 80 端口；容器启动命令为 `npx prisma migrate deploy && node dist/main.js`（内容初始化在应用内完成，不再阻塞健康检查）。
