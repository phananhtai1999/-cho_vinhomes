# SYSTEM ARCHITECTURE — CHỢ VINHOMES

**Owner**: AGENT 02 (Solution Architect)  
**Version**: 1.0 (Phase 0 Baseline)  
**Last Updated**: 2026-12-17  

---

## 1. Existing Repository Audit (Phase 0 Findings)

### 1.1 Observed Files
At Phase 0 inspection (`c:\bu5_projects\cho_vinhomes`), the repository is **not yet initialized as a Git repository** and contains only an initial Flutter UI prototype:
- `pubspec.yaml`: Dart SDK `>=3.3.0 <4.0.0`, dependencies: `flutter`, `cupertino_icons: ^1.0.8`, `flutter_lints: ^4.0.0`.
- `lib/main.dart` (264 lines): Monolithic single-file prototype containing `ChoVinhomesApp`, `MarketHome`, `StallDetail`, `ProductTile`, `SellerPage`, `PlanTile`, `AccountPage`, and `PlaceholderPage` with hardcoded mock `stalls` (6 items) and Red (`#C91D22`) / Gold (`#FFD34E`) styling.
- `README.md`: Vietnamese overview listing prototype UI features, unconnected backend capabilities, and third-party trademark disclaimer.

### 1.2 Gaps Identified
- **Mobile**: Missing `android/`, `ios/`, `test/` platform folders, state management (`flutter_riverpod`), HTTP client (`dio`), secure token storage (`flutter_secure_storage`), routing (`go_router`), and localization/formatting packages (`intl`).
- **Backend API**: No NestJS project, PostgreSQL database, Prisma schema, auth, RBAC, payment orders, or scheduled jobs exist yet.
- **Admin Dashboard**: No React/TypeScript/Vite/Ant Design dashboard exists yet.
- **Infrastructure**: No Docker, Docker Compose, S3 storage, `.env.example`, or CI/CD workflows exist yet.
- **Host Toolchain Note**: On the current development machine, `git`, `node`, `npm`, and `docker` are available; `flutter` and `dart` SDKs are not yet installed in `PATH` (required before Phase 1 mobile build/test execution).

---

## 2. Target Monorepo Architecture

```text
cho-vinhomes/
├── apps/
│   ├── mobile/                 # Flutter iOS & Android app (migrated from root lib/)
│   ├── admin/                  # React + TypeScript + Vite + Ant Design Admin Dashboard
│   └── api/                    # NestJS + TypeScript + Prisma Modular Monolith API
├── packages/
│   ├── shared-types/           # Shared TypeScript enums, constants, DTO interfaces (api <-> admin)
│   └── api-contracts/          # Generated OpenAPI JSON & typed client specs
├── infrastructure/
│   ├── docker/                 # Dockerfiles, docker-compose.yml (Postgres, MinIO, API, Admin)
│   └── scripts/                # DB backup/restore, seed, release helper scripts
├── .agent/                     # Multi-agent definitions, workflows, rules
├── docs/                       # Architecture, DB, API, Design, Security, Test, Roadmap docs
├── .env.example                # Root environment template (documented, no secrets)
├── AGENTS.md                   # Antigravity workspace entry instructions
└── README.md                   # Repository overview
```

### Prototype Migration Strategy (Phase 1 — Pending User Approval)
1. Initialize Git repository and baseline commit of current prototype before moving files.
2. Create `apps/mobile/` using `flutter create` (generating `android/`, `ios/`, `test/` targets with clean bundle IDs like `vn.chovinhomes.app` — independent of third-party trademarks).
3. Port visual styling (`#C91D22`, `#FFD34E`, `#FFFBF5`) and Vietnamese copy from root `lib/main.dart` into `apps/mobile/lib/core/theme/` and feature modules, then remove root `lib/` & root `pubspec.yaml` cleanly once verified.
4. Keep `lib/main.dart` untouched during Phase 0.

---

## 3. High-Level System Architecture

```mermaid
flowchart LR
    Mobile["Flutter Mobile App\n(Android / iOS)"] -->|HTTPS REST + JWT| API["NestJS Modular Monolith\n(apps/api)"]
    Admin["React Admin Dashboard\n(Web Portal)"] -->|HTTPS REST + JWT| API
    API -->|Prisma ORM| PG[("PostgreSQL\n(Primary Data + Audit Logs)")]
    API -->|Presigned URLs / SDK| S3[("S3-Compatible Storage\n(Public Media + Private PII/Receipts)")]
    Scheduler["NestJS Cron Scheduler\n(Expiration & Reminders)"] -->|Idempotent Jobs| PG
    Mobile -->|Direct Presigned PUT| S3
    Admin -->|Direct Presigned GET| S3
```

---

## 4. Backend Architecture (`apps/api` — Modular Monolith)

NestJS is structured as a **modular monolith** with strict domain boundaries and zero microservices overhead for MVP:

| Module | Responsibility | Key Dependencies |
|---|---|---|
| `ConfigModule` & `BrandingModule` | Validated env config (Joi/Zod), configurable branding & system capacity settings | None |
| `PrismaModule` | Shared PostgreSQL connection pool, transaction helper | Config |
| `AuthModule` | Registration, login, Argon2id hashing, JWT access + hashed refresh token rotation | Users, AuditLogs |
| `UsersModule` | User profiles, role assignment (`CUSTOMER` -> `VENDOR` upon verification) | Prisma |
| `VerificationsModule` | Resident verification submission & `SUPER_ADMIN` review queue | Users, Media, Notifications, AuditLogs |
| `CommunitiesModule` | Configurable eligible residential communities & categories | Prisma |
| `StallsModule` | Vendor stall CRUD (1 per vendor), 100-stall capacity enforcement, Admin suspend/reactivate | Communities, Media, AuditLogs |
| `ProductsModule` | Product CRUD, availability toggle, atomic 100-product-per-stall cap | Stalls, Media |
| `PackagesModule` | DB-stored rental packages (1/3/6/12m integer VND) + Admin pricing CRUD | AuditLogs |
| `PaymentsModule` | Manual bank transfer orders, unique `transferCode`, VietQR payload, receipt submission, Admin confirm/reject | Packages, Stalls, Subscriptions, Notifications, AuditLogs |
| `SubscriptionsModule` | Subscription history, extension vs reactivation date math, idempotent expiration & 7d/3d reminder cron jobs | Stalls, Notifications |
| `MarketplaceModule` | Read-optimized public endpoints strictly filtered to `ACTIVE` stalls and non-`HIDDEN` products | Stalls, Products |
| `NotificationsModule` | In-app notification persistence & read-state APIs | Prisma |
| `MediaModule` | S3 presigned upload URLs, MIME/size rules, public vs private key policies | Config |
| `ReportsModule` | Admin KPI overview, revenue aggregations (integer VND), CSV/summary views | Prisma |
| `AuditLogsModule` | Append-only immutable administrative & payment action trail | Prisma |

---

## 5. Mobile Architecture (`apps/mobile` — Feature-First Flutter)

```text
apps/mobile/lib/
├── main.dart
├── app/
│   ├── router.dart              # GoRouter with auth & role redirects
│   └── app_theme.dart           # Configurable Red/Gold Material 3 theme
├── core/
│   ├── config/                  # Env flavors, configurable brand constants
│   ├── network/                 # Dio client, AuthInterceptor, RefreshTokenQueue, ApiException
│   ├── storage/                 # FlutterSecureStorage wrapper
│   ├── utils/                   # VND formatter, Asia/Ho_Chi_Minh date formatter
│   └── widgets/                 # Shared buttons, badges, empty/error states
└── features/
    ├── auth/                    # Login, register, token refresh
    ├── marketplace/             # Home, search, stall list, stall detail, product detail
    ├── verification/            # Resident verification form & status tracker
    ├── vendor_stall/            # Create/edit own stall, status banner, capacity notices
    ├── vendor_products/         # Product CRUD, image picker, 100-item counter, availability toggle
    ├── payments/                # Package picker, VietQR/bank details, receipt upload, history
    └── notifications/           # In-app notifications & expiry alerts
```

Each feature strictly separates `data/` (DTOs, remote datasource, repository implementation), `domain/` (entities, repository interface), and `presentation/` (Riverpod providers + Material 3 widgets).

---

## 6. Admin Dashboard Architecture (`apps/admin` — React + Vite + Ant Design)

- **Routing**: React Router v6 with protected `SUPER_ADMIN` layout guard.
- **State & Data**: TanStack Query v5 for server cache, pagination, optimistic/invalidated mutations; Ant Design Pro-style `Layout`, `Table`, `Drawer`, `Modal`, `Tag`, `Statistic`.
- **Styling**: SCSS design tokens synced with `#C91D22` primary red, `#FFD34E` gold accents, and high-legibility admin neutrals.
- **Core Pages**:
  1. `/dashboard` — Marketplace KPIs (active stalls / 100 cap, pending verifications, pending payments, monthly revenue VND).
  2. `/verifications` — Resident verification queue with private document viewer & approve/reject modal.
  3. `/payments` — Bank transfer verification queue (`SUBMITTED`/`PENDING`), exact `transferCode` & amount match check, Confirm / Reject actions.
  4. `/stalls` — All stalls table (filter by status/community), suspend/reactivate controls, expiry inspection.
  5. `/packages` — Rental package pricing & duration management.
  6. `/users` — User & role overview.
  7. `/reports` — Revenue by period & package.
  8. `/audit-logs` — Immutable admin & financial action log viewer.

---

## 7. Key Architectural Decisions (ADRs)

1. **Modular Monolith over Microservices**: At 100 stalls / 10,000 products, a single NestJS deployment with PostgreSQL eliminates distributed transaction complexity, especially for atomic payment confirmation + subscription activation.
2. **S3 Presigned Uploads with Bucket Prefix Separation**:
   - `public/stalls/*` and `public/products/*`: Publicly readable (via CDN/S3 public policy) for fast marketplace browsing.
   - `private/verifications/*` and `private/receipts/*`: Strictly private; accessible only via short-lived authenticated presigned GET URLs issued to the owning user or `SUPER_ADMIN`.
3. **Database-Backed Idempotent Scheduler**:
   - Runs via `@nestjs/schedule` on a regular interval (e.g., hourly for expiration + daily at `09:00 Asia/Ho_Chi_Minh` / `02:00 UTC` for 7d/3d reminders).
   - Uses PostgreSQL `pg_try_advisory_lock` (if multi-instance) + `notifications` uniqueness keys `(subscriptionId, notificationType)` so reminders and expirations are strictly idempotent without requiring Redis in MVP.
4. **Redis Deferred Until Needed**: No Redis required for Phase 1–8 MVP; PostgreSQL handles refresh tokens, locks, and scheduled job idempotency cleanly. Redis can be added later for caching or BullMQ if scale exceeds single-node capacity.
5. **Configurable Branding & White-Label Readiness**: Brand name, support contact, and colors live in central config/env so the platform remains legally independent and adaptable.
