# CHANGELOG — CHỢ VINHOMES

All notable changes to documentation, architecture, and source code are recorded in this file.

## [1.2.0] - 2026-12-20 — Stall Temporary Cart & Two-Step Order Confirmation
### Mobile App (`apps/mobile`)
- **Self-Order Notice at Order Review**: Added `ownerId` to `PublicStall`, `extractApiErrorCode` helper, an inline warning banner inside `OrderReviewSheet` when the signed-in user owns the stall, and a visible `AlertDialog` notification (`Không thể tự đặt đơn hàng`, with option to dismiss or clear temporary cart) when attempting to order from one's own stall or when API returns `CANNOT_ORDER_OWN_STALL` / order errors (replacing hidden `SnackBar` behind modal sheet).
- **Quantity Stepper (`- 0 +`)**: Replaced the `Chọn gửi` button on `AVAILABLE` products in `StallDetailScreen` with `QuantityStepper` (`- <qty> +`); decrement `-` is disabled when quantity is `0`, while `SOLD_OUT` products continue showing `Hết hàng`.
- **Temporary Stall Cart**: Added Riverpod `StallCartNotifier` (`stall_cart_provider.dart`) scoped per `stallId` with stock cap enforcement and automatic product sync on refresh.
- **Two-Step Order Confirmation**: Added `Đặt Hàng` bottom checkout bar when the temporary cart is non-empty, opening `OrderReviewSheet` (review/adjust items, prices, quantities, required `Tòa nhà` & `Số căn hộ`, optional note) followed by a final confirmation `AlertDialog` (`Xác nhận đặt đơn hàng`) before creating the order and clearing the temporary cart.
- **Notifications & Order Details**: Added unread notification count badge on `MainShell`, notification tap routing to vendor/buyer order screens, and itemized order lines + notes in `VendorOrdersAndCrmScreen` and `BuyerOrdersScreen`.

### Backend API (`apps/api`)
- **Direct Stall Order Creation**: Updated `POST /orders` (`OrdersService.createOrderInChat`) to accept either `stallId` (auto-resolving/creating the buyer-stall conversation) or `conversationId`, compose `deliveryAddress` from `building` + `apartmentCode`, create a detailed `ORDER_CREATED` notification for the stall owner, and emit `notification:new` over Socket.IO; included `ownerId` in `formatPublicStall` (`GET /marketplace/stalls`, `GET /marketplace/stalls/:id`) and guarded `CANNOT_ORDER_OWN_STALL` on conversation-based self-orders.

## [1.1.0] - 2026-12-19 — Production Readiness & System Audit Hardening
### Security & Core Reliability
- **Startup Env & Secret Validation**: Added strict production environment validation in `apps/api/src/config/env.config.ts` (disallowing default JWT/S3 credentials in production) and `parseDurationMs` for dynamic refresh token expiry.
- **Gateway, Proxy & Observability**: Configured Express `trust proxy`, `x-request-id` correlation IDs, graceful shutdown hooks, production Swagger gating (`ENABLE_SWAGGER`), `/health/ready` deep storage check, and `PrismaClientKnownRequestError` mapping (`P2000`, `P2002`, `P2003`, `P2025`) in `GlobalExceptionFilter`.
- **Auth & RBAC Hardening**: Fixed concurrent refresh token rotation race conditions via `FOR UPDATE` locking + persistent reuse revocation, added `LogoutDto` (`allDevices` support), added per-account login brute-force lockout, and separated `isResidentVerified` from `UserRole.VENDOR`.
- **Media & WebSocket Security**: Enforced strict regex + path-traversal checks on S3 object keys, optional S3 `HeadObject` existence verification (`S3_VERIFY_OBJECT_EXISTS`), WebSocket origin restrictions (`CORS_ALLOWED_ORIGINS`), DB `isActive` verification on WS connect, and participant verification on `conversation:join`.

### Business Logic & Performance
- **Orders & Stock Integrity**: Enforced stall active checks, `AVAILABLE` product checks, atomic `stockQuantity` decrement/restoration with `FOR UPDATE` locking, duplicate item merging, strict order status state machine (`NEW -> DELIVERING -> COMPLETED/CANCELLED`), buyer cancellation (`PATCH /orders/:id/cancel`), and SQL-aggregated Mini-CRM (`getVendorCustomerReport`).
- **Payments & Capacity**: Enforced `max_active_stalls` capacity lock during `confirmPayment` and `reactivateStall`, added `duration_months_snapshot` / `duration_days_snapshot` on `payment_orders` (migration `20261219092000_audit_hardening_snapshots_indexes`), enforced payment expiry in `submitReceipt`, and auto-cancelled stale `PENDING` orders + purged expired refresh tokens in `SubscriptionsService`.
- **Marketplace & Moderation**: Pushed `listPublicStalls` pagination down to PostgreSQL, added `MODERATOR` / `SUPER_ADMIN` endpoints for user activation toggle (`POST /admin/users/:id/toggle-active`) and product moderation (`GET /admin/products`, `PATCH /admin/products/:id/moderate`), and added `maxActiveStalls`/`maxProductsPerStall` editing in `GET/PUT /admin/settings`.

### Admin Web, Mobile & Infrastructure
- **Admin Web**: Added `nginx.conf` SPA fallback, server-side pagination across all tables, mutation `onError` handlers, dynamic capacity settings, package creation modals, revenue date-range filtering, user lock/unlock, and Product Moderation page.
- **Mobile App**: Added receipt upload on payments, required real verification document upload, added Edit Stall & Edit/Image Product screens, Chat image sending/rendering & older-message pagination, search debouncing, real stall/product thumbnails, buyer order cancellation, and Android `key.properties` release signing support.
- **Production Infra & Tests**: Added `infrastructure/docker/docker-compose.prod.yml`, `infrastructure/docker/nginx/prod.conf`, API `HEALTHCHECK`, and unit tests (`env.config.spec.ts`, `media.service.spec.ts`, `orders.service.spec.ts`).

## [1.0.0] - 2026-12-17 — Phases 1–10 MVP Implementation
### Added
- **Phase 1 (Foundation & Infra)**: Initialized Git, monorepo workspaces (`packages/shared-types`, `apps/api`, `apps/admin`, `apps/mobile`), Docker Compose (`postgres:16-alpine`, `minio`), `.env.example` templates, and initial Prisma migration `20261217134747_init` + database seed.
- **Phase 2 (Auth, Media & Verification)**: Implemented Argon2/bcrypt password hashing, JWT access + hashed rotating refresh tokens with reuse revocation, RBAC guards, S3 presigned uploads (`public/` vs `private/`), and Resident Verification submission + Admin approval/rejection with `AuditLog`.
- **Phase 3–4 (Stalls & Products)**: Implemented 1-stall-per-vendor unique constraint, advisory-locked 100-stall initial capacity check, and atomic `FOR UPDATE` 100-product-per-stall cap with `AVAILABLE`/`SOLD_OUT`/`HIDDEN` availability management.
- **Phase 5–6 (Packages, Manual Payments & Subscriptions)**: Implemented DB-driven rental packages (`MONTHLY`, `QUARTERLY`, `HALF_YEAR`, `YEARLY`), manual bank transfer orders with unique `transferCode` & VietQR URLs, receipt submission (never activating stalls), atomic `SUPER_ADMIN` confirmation/rejection with immutable `AuditLog`, calendar-month subscription math in `Asia/Ho_Chi_Minh`, and idempotent hourly cron scheduler for expiration & 7d/3d notifications.
- **Phase 7 (Public Marketplace & Mobile)**: Implemented strictly filtered public marketplace APIs (`ACTIVE`/`EXPIRING` with unexpired subscriptions, non-`HIDDEN` products) and migrated the Flutter prototype into `apps/mobile/` (Riverpod, Dio, `flutter_secure_storage`, Material 3 Red/Gold theme).
- **Phase 8 (Admin Web Dashboard)**: Built React + Ant Design + TanStack Query + SCSS portal covering Login, Overview KPIs, Resident Verifications, Payment Confirmation Queue, Stalls, Packages, Users, Revenue Reports, and Audit Logs.
- **Phase 9–10 (Testing, Security & Release)**: Added backend unit tests (`subscription-math.spec.ts`), PostgreSQL E2E tests (`test/marketplace.e2e-spec.ts`), Admin Vitest tests (`format.test.ts`), Flutter formatter tests (`apps/mobile/test/formatters_test.dart`), production Dockerfiles, `.github/workflows/ci.yml`, and `infrastructure/scripts/backup-db.sh`.

### Removed (Migrated)
- Removed legacy root `lib/main.dart` and root `pubspec.yaml` after migrating into `apps/mobile/` (baseline preserved in Git commit `9d00921`).
