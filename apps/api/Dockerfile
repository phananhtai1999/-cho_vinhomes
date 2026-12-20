FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
COPY packages/shared-types/package.json packages/shared-types/
COPY apps/api/package.json apps/api/
RUN npm ci --workspace=@cho-vinhomes/shared-types --workspace=@cho-vinhomes/api
COPY packages/shared-types packages/shared-types
COPY apps/api apps/api
RUN npx --workspace=@cho-vinhomes/api prisma generate
RUN npm --workspace=@cho-vinhomes/api run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
RUN addgroup -S appgroup && adduser -S appuser -G appgroup
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/apps/api/dist ./apps/api/dist
COPY --from=builder /app/apps/api/prisma ./apps/api/prisma
COPY --from=builder /app/apps/api/package.json ./apps/api/package.json
USER appuser
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/' + (process.env.API_PREFIX || 'api/v1') + '/health').then(r => { if (!r.ok) process.exit(1); }).catch(() => process.exit(1))"
CMD ["sh", "-c", "npx --workspace=@cho-vinhomes/api prisma migrate deploy && node apps/api/dist/main.js"]
