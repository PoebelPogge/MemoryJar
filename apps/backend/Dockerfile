FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json* tsconfig.base.json ./
COPY libs/shared-types ./libs/shared-types
COPY apps/backend ./apps/backend

RUN npm install
RUN npm run build:backend

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/libs/shared-types/package.json ./libs/shared-types/package.json
COPY --from=builder /app/libs/shared-types/dist ./libs/shared-types/dist
COPY --from=builder /app/apps/backend/package.json ./apps/backend/package.json
COPY --from=builder /app/apps/backend/dist ./apps/backend/dist

USER node
EXPOSE 3000

CMD ["node", "apps/backend/dist/main.js"]
