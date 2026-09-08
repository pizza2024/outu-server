# AGENTS.md

> 本文件面向 AI 编程助手，用于快速了解 `outu-server` 项目的结构、约定与运行方式。

## 项目概述

`outu-server` 是「鸥途」应用的后端服务，基于 **NestJS**（Node.js / TypeScript）构建。

当前核心能力：

- 提供 `POST /api/plan/generate` 接口，根据用户提交的旅行需求调用大语言模型生成完整旅行方案。
- 旅行方案包含：全局信息（标题、城际/市内交通、住宿、预算、实用信息）以及按天拆分的行程节点。
- 通过并发调用 LLM 生成多天行程，缩短响应时间。
- 生成前通过飞猪 FlyAI（`@fly-ai/flyai-cli`）并行抓取真实机票/酒店/POI 候选并注入提示词，方案中的航班号、住宿、景点与跳转链接为真实可预订项；搜索失败时自动降级为纯 LLM 生成。
- 提供 `POST /api/search/flights|hotels|poi|keyword` 独立搜索接口供前端直接使用。

## 技术栈

- **运行时**：Node.js 20
- **框架**：NestJS 10.x（平台 Express）
- **语言**：TypeScript 5.4.x
- **开发工具**：`ts-node` 本地运行
- **AI 编排**：LangChain（`langchain` + `@langchain/openai`，`createAgent` 封装提示词与模型）
- **部署方式**：Docker 容器化（`node:20-alpine` 多阶段构建）
- **对外协议**：HTTP RESTful JSON

## 项目结构

```text
outu-server/
├── src/
│   ├── main.ts              # 应用入口，创建 Nest 应用并监听端口
│   ├── app.module.ts        # 根模块，导入 Plan/Auth/Flyai 模块
│   ├── plan/                # 旅行方案生成模块
│   │   ├── plan.module.ts   # Plan 模块定义（imports FlyaiModule）
│   │   ├── plan.controller.ts # /api/plan 路由及鉴权
│   │   ├── plan.service.ts  # 方案编排：抓飞猪候选 + 并发调用 Agent 组装 TravelPlan
│   │   └── travel-plan.agent.ts # LangChain Agent：封装模型配置与全部提示词
│   ├── flyai/               # 飞猪 FlyAI 搜索模块
│   │   ├── flyai.module.ts
│   │   ├── flyai.controller.ts   # /api/search/* 独立搜索接口
│   │   └── flyai-search.service.ts # 子进程调用 flyai CLI，解析并归一化 JSON
│   ├── auth/                # 微信登录与用户资料
│   └── poster/              # 海报/二维码等
├── dist/                    # TypeScript 编译输出（运行产物）
├── .env.example             # 环境变量示例
├── .env                     # 本地环境变量（不提交）
├── tsconfig.json            # TypeScript 配置
├── package.json             # 依赖与 npm 脚本
├── Dockerfile               # 多阶段构建镜像
├── .gitignore               # Git 忽略规则
└── .dockerignore            # Docker 构建上下文忽略规则
```

### 模块说明

- `AppModule`：根模块，负责聚合子模块。
- `PlanModule`：方案生成模块，包含控制器、服务与 Agent。
  - `PlanController`：定义 `/api/plan/generate` 与 `/api/plan/result` 接口，负责鉴权和参数校验。
  - `PlanService`：方案编排层——生成前调用 `FlyaiSearchService` 并行抓取真实候选（机票/酒店/POI），再按天并发调用 Agent（1 个全局信息 + N 个单日行程），组装最终 `TravelPlan`。
  - `TravelPlanAgent`：基于 `langchain` 的 `createAgent` 封装模型（ChatOpenAI 指向 Moonshot / Kimi 兼容端点）、系统提示词 `CORE_PRINCIPLES` 与 JSON Schema 提示词；`askJson()` 负责调用并解析 JSON。`buildGlobalPrompt/buildDayPrompt` 可接收 `RealCandidates`，把飞猪真实候选格式化为提示词供模型择取。
- `FlyaiModule`：飞猪 FlyAI 搜索模块（独立能力，同时供 PlanModule 使用）。
  - `FlyaiController`：定义 `/api/search/flights|hotels|poi|keyword` 独立搜索接口。
  - `FlyaiSearchService`：以子进程（`execFile` 调 `process.execPath` 运行 `@fly-ai/flyai-cli` 的 `dist/flyai-bundle.cjs`）执行搜索，解析 stdout 单行 JSON 并归一化（`FlightOption/HotelOption/PoiOption`）。`isConfigured` 需要 `process.env.FLY_API_KEY` 且 CLI 已安装。

## 环境变量

本地开发需复制 `.env.example` 为 `.env` 并填写真实值：

| 变量名       | 说明                                    | 默认值                        |
| ------------ | --------------------------------------- | ----------------------------- |
| `LLM_API_KEY` | 大模型 API Key，必填                     | -                             |
| `LLM_BASE_URL` | Chat Completions 接口地址               | `https://api.moonshot.cn/v1`  |
| `LLM_MODEL`   | 模型 ID                                  | `kimi-k2.6`                   |
| `PORT`        | 服务监听端口（本地 dev）                 | `3100`                        |
| `API_TOKEN`   | 可选的接口访问令牌，配置后需校验         | -                             |
| `FLY_API_KEY` | 飞猪 FlyAI API Key（可选；未配置则方案退化为纯 LLM 生成） | - |

生产环境（Docker）默认 `PORT=80`。

## 构建与运行

### 本地开发

```bash
# 安装依赖
npm install

# 复制并填写环境变量
cp .env.example .env

# 本地热运行（使用 ts-node + dotenv）
npm run dev
```

本地默认监听 `http://127.0.0.1:3100`。

### 编译

```bash
npm run build
```

输出到 `dist/`。

### 生产启动

```bash
npm start
# 等价于 node dist/main.js
```

### Docker

```bash
docker build -t outu-server .
docker run -p 80:80 -e LLM_API_KEY=xxx outu-server
```

Dockerfile 使用多阶段构建：

1. `builder` 阶段安装全部依赖并编译 TypeScript。
2. 运行阶段仅复制 `package.json` 与生产依赖，再复制 `dist/` 产物。

## 接口约定

### POST /api/plan/generate

生成旅行方案。

**请求头**

- `x-outu-token`：当配置了 `API_TOKEN` 时必填，用于接口鉴权。

**请求体**

```json
{
  "request": {
    "request_id": "uuid",
    "origin": "出发地城市（可选）",
    "destinations": ["目标城市/景点"],
    "travel_dates": {
      "departure_date": "2026-08-20",
      "total_days": 3
    },
    "travelers": { ... },
    "budget": { ... },
    "preferences": { ... },
    "special_requests": "..."
  }
}
```

**响应**

成功：

```json
{
  "plan": {
    "plan_id": "...",
    "request_id": "...",
    "generated_at": "2026-08-13T...",
    "summary": { ... },
    "daily_plans": [ ... ],
    "transportation": { ... },
    "accommodation": [ ... ],
    "budget_breakdown": { ... },
    "practical_info": { ... }
  }
}
```

失败：

```json
{
  "plan": null,
  "error": "错误信息"
}
```

### POST /api/search/flights|hotels|poi|keyword

独立飞猪搜索接口（与 `plan` 相同 `x-outu-token` 鉴权），供前端直接搜索展示并跳飞猪预订：

- `POST /api/search/flights`：body `{ origin, destination, dep_date, back_date?, sort_type?, max_price? }`
- `POST /api/search/hotels`：body `{ dest_name, check_in_date, check_out_date, poi_name?, sort?, max_price? }`
- `POST /api/search/poi`：body `{ city_name, keyword?, category?, poi_level? }`
- `POST /api/search/keyword`：body `{ query }`

响应统一为 `{ data: [...], error: null }`；未配置 `FLY_API_KEY` 返回 503，失败返回 `{ data: null, error }`。

## 代码风格约定

- 使用 TypeScript，单引号字符串，末尾不加分号（项目当前风格）。
- 装饰器/类风格：遵循 NestJS 标准（`@Module`、`@Controller`、`@Injectable`）。
- 私有方法命名：`private methodName()`。
- 环境变量优先读取 `process.env.*`，无默认值时给出明确错误提示。
- 核心提示词常量集中在 `travel-plan.agent.ts`，使用大写下划线命名，如 `CORE_PRINCIPLES`、`SCHEDULE_SCHEMA`、`GLOBAL_SCHEMA`。
- LLM 响应通过正则提取第一个 `{ ... }` 块并 `JSON.parse`（在 `TravelPlanAgent.extractJson` 中）。
- 搜索候选相关：`travel-plan.agent.ts` 中 `RealCandidates` 是候选结构（`flights/hotels/poisByCity`），`buildContextText` 负责格式化为提示词；归一化类型 `FlightOption/HotelOption/PoiOption` 定义在 `flyai-search.service.ts`。

## 测试

当前项目尚未配置测试框架与测试脚本。

如后续引入，建议按 NestJS 惯例使用 `jest`：

```bash
npm install --save-dev @nestjs/testing jest @types/jest
```

并新增 `test/` 目录，为 `PlanController` 与 `PlanService` 编写单元测试。

## 安全与部署注意事项

- `.env` 与 `dist/`、`*.log` 已加入 `.gitignore` 与 `.dockerignore`，切勿提交密钥。
- `API_TOKEN` 为可选鉴权；未配置时接口可直接访问，仅适合内部/本地调试。
- `LLM_API_KEY` 必须配置，否则接口会返回 `LLM_API_KEY 未配置` 错误。
- `FLY_API_KEY` 未配置时，`/api/plan/generate` 退化为纯 LLM 生成（`fetchCandidates` 直接返回空候选），`/api/search/*` 返回 503。`flyai` CLI 无 Key 也可体验运行，但结果受限；正式使用需在飞猪开放平台控制台配置 `FLY_API_KEY`。
- 飞猪搜索要求未来日期与中文全称城市（见官方 FAQ）；部分价格敏感商品无价格字段，前端需跳 `jumpUrl`/`detailUrl` 到飞猪查看实时价。
- LLM 请求超时约 280 秒（`TravelPlanAgent` 中 `ChatOpenAI` 的 `timeout: 280_000`），调用方需设置较长的读取超时。
- `app.enableCors()` 已开启，便于本地 H5 页面调试；小程序端不受 CORS 限制。
- Docker 镜像默认监听 `80` 端口，适合多数云托管平台的默认端口期望。

## 扩展提示

- 新增业务模块时，参考 `plan/` 目录结构：新建 `xxx.module.ts`、`xxx.controller.ts`、`xxx.service.ts`，并在 `app.module.ts` 的 `imports` 中注册。
- 若接入数据库、缓存或消息队列，请先确认项目是否已依赖相关包，再修改 `package.json` 与模块 Provider。
