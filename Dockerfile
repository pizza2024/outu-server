# ===== 业务管理端构建 =====
FROM node:20-alpine AS admin-builder
WORKDIR /admin-web
COPY admin-web/package*.json ./
RUN npm install --no-audit --no-fund
COPY admin-web ./
RUN npm run build

# ===== 后端构建 =====
FROM node:20-alpine AS builder
WORKDIR /app
COPY package*.json ./
COPY prisma ./prisma
RUN npm install --no-audit --no-fund
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# ===== 运行阶段 =====
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
COPY --from=builder /app/prisma ./prisma
RUN npm install --no-audit --no-fund
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/src ./src
COPY scripts ./scripts
# 内容管理台单页 + 业务管理端静态产物 + 本地降级内容包
COPY admin ./admin
COPY --from=admin-builder /console ./console
COPY data/content ./data/content

# 云托管默认期望容器监听 80 端口（也可在服务设置里改端口映射）
ENV PORT=80
EXPOSE 80

CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
