FROM node:22-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json* ./
COPY packages/shared-types/package.json packages/shared-types/
COPY apps/admin/package.json apps/admin/
RUN npm ci --workspace=@cho-vinhomes/shared-types --workspace=@cho-vinhomes/admin
COPY packages/shared-types packages/shared-types
COPY apps/admin apps/admin
RUN npm --workspace=@cho-vinhomes/admin run build

FROM nginx:1.27-alpine AS runner
COPY apps/admin/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/admin/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
