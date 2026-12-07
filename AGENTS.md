# AGENTS.md

> 本文件面向 AI 编程助手，快速了解 `outu-server` 项目（2026-12 重构版：内容浏览型，**无 AI 生成**）。

## 项目概述

「鸥途」后端服务，基于 **NestJS**（Node.js / TypeScript）。核心能力：

- **内容只读 API**：目的地宫格、顾问推荐行程（含逐日行程详情）、精选笔记、轻奢小团产品、本地搜索、运营配置。
- **微信登录**：`code` 换 `openid`（jscode2session），头像昵称资料保存。
- **用户互动**：笔记点赞、行程收藏、账号关注、协议同意记录。

## 技术栈

- 运行时 Node.js 20；NestJS 10.x（Express 平台）；TypeScript 5.4.x
- 内容存储：JSON 文件（`data/content/*.json`，启动时校验导入内存）
- 用户存储：JSON 文件（`data/users.json`，`src/user-store.ts`）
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
├── admin/index.html            # 管理台单页（免构建 vanilla JS，随后端分发）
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

## 接口一览

内容只读（GET）：`/api/home/feed?page=`、`/api/regions`、`/api/routes?region=&destination=`、`/api/routes/:id`、`/api/notes?tab=follow|featured&openid=`、`/api/notes/:id`、`/api/group-products?cat=`、`/api/search?q=`、`/api/site-config`、`/api/interaction?openid=`

互动写入（POST，body 带 `openid`）：`/api/notes/:id/like`、`/api/routes/:id/favorite`、`/api/accounts/:name/follow`、`/api/terms/agree`

其他（POST）：`/api/auth/login`（`{ code }`）、`/api/auth/profile`、`/api/auth/check`、`/api/poster/qrcode`

统一约定：内容接口返回 `{ items: [...] }` 或实体本身；错误返回 `{ error: '...' }` 或 `{ ok: false, error }`；鉴权失败 401。

## 内容包规范

- JSON schema 与前端 `outu/src/types/index.ts` 对应；`content.validate.ts` 是校验真源。
- 图片字段只存**键名**（如 `"dest-singapore"`），真实图片在前端 `outu/src/assets/content/` 打包映射。
- 新增内容步骤：改 `data/content/*.json` → `npm run build` → 重启/重部署。**启动日志会打印导入统计；坏数据直接抛错阻止启动。**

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
- Docker 镜像默认监听 80 端口。
