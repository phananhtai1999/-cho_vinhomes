# DEVELOPMENT ROADMAP & BACKLOG — CHỢ VINHOMES

**Owner**: AGENT 00 (Project Orchestrator)  
**Version**: 1.0 (Phase 0 Baseline)  

---

## 1. Phase Overview & Dependency Graph

```mermaid
flowchart LR
    P0["Phase 0: Repo Analysis & Agent Setup"] --> P1["Phase 1: Foundation & Infra"]
    P1 --> P2["Phase 2: Auth & Resident Verification"]
    P2 --> P3["Phase 3: Vendor Stall Management"]
    P3 --> P4["Phase 4: Product Management (100/stall)"]
    P3 --> P5["Phase 5: Packages & Manual Payment"]
    P5 --> P6["Phase 6: Subscription Lifecycle & Cron"]
    P4 --> P7["Phase 7: Public Marketplace"]
    P6 --> P7
    P2 --> P8["Phase 8: Admin Dashboard"]
    P5 --> P8
    P6 --> P8
    P7 --> P9["Phase 9: QA & Security Hardening"]
    P8 --> P9
    P9 --> P10["Phase 10: Production & Store Release"]
```

---

## 2. Prioritized Implementation Backlog

### PHASE 0: Repository Analysis and Agent Setup (CURRENT)
| ID | Task | Owner | Deps | Status |
|---|---|---|---|---|
| `P0-01` | Inspect repository, detect Flutter prototype & missing infra | `00` | — | Done |
| `P0-02` | Create `.agent/` definitions, workflows, rules & `AGENTS.md` | `00` | `P0-01` | Done |
| `P0-03` | Create `REQUIREMENTS.md` & Open Decisions register | `01` | `P0-01` | Done |
| `P0-04` | Create `ARCHITECTURE.md` & `API_SPECIFICATION.md` | `02`, `05` | `P0-03` | Done |
| `P0-05` | Create `DATABASE.md` & `DESIGN_SYSTEM.md` | `07`, `03` | `P0-03` | Done |
| `P0-06` | Create `TEST_PLAN.md`, `SECURITY.md`, `DEPLOYMENT.md`, `ROADMAP.md` | `08`, `09`, `10`, `00` | `P0-04` | Done |
| `P0-07` | User review & approval of architecture + Open Decisions (`OD-01`..`OD-08`) | User / `00` | `P0-06` | Pending Approval |

### PHASE 1: Foundation and Architecture
| ID | Task | Owner | Deps | Deliverable |
|---|---|---|---|---|
| `P1-01` | Initialize Git repo & baseline prototype tag | `10` | `P0-07` | `.gitignore`, initial commit |
| `P1-02` | Setup Docker Compose (PostgreSQL 16, MinIO S3, API, Admin) & `.env.example` | `10` | `P1-01` | `infrastructure/docker/` |
| `P1-03` | Initialize NestJS API (`apps/api`) with strict TS, Swagger, Pino logging, health endpoint | `05` | `P1-02` | `apps/api/` |
| `P1-04` | Author initial Prisma schema & initial migration + seed (packages, communities, categories, super admin) | `07` | `P1-03` | `prisma/schema.prisma`, `seed.ts` |
| `P1-05` | Initialize React Admin (`apps/admin`) with Vite, strict TS, Ant Design theme, TanStack Query | `06` | `P1-01` | `apps/admin/` |
| `P1-06` | Migrate prototype into `apps/mobile` (`flutter create`, Riverpod, Dio, GoRouter, theme tokens) | `04` | `P1-01` | `apps/mobile/` |
| `P1-07` | Setup `packages/shared-types` & CI workflow (lint, typecheck, test gates) | `02`, `10` | `P1-03`, `P1-05`, `P1-06` | `.github/workflows/ci.yml` |

### PHASE 2: Authentication and Resident Verification
| ID | Task | Owner | Deps |
|---|---|---|---|
| `P2-01` | Backend Auth module (register, login, Argon2id, JWT + rotating hashed refresh tokens, RBAC guards) | `05` | `P1-04` |
| `P2-02` | Backend Media presigned upload module (S3 public/private prefix separation, MIME/size checks) | `05`, `09` | `P1-03` |
| `P2-03` | Backend Resident Verification module + Admin approve/reject endpoints + AuditLog | `05` | `P2-01`, `P2-02` |
| `P2-04` | Mobile Auth screens + `flutter_secure_storage` + Resident Verification submission UI | `04` | `P1-06`, `P2-03` |
| `P2-05` | Tests for Auth, token rotation, RBAC, and Verification approval flow | `08` | `P2-03` |

### PHASE 3: Vendor Stall Management
| ID | Task | Owner | Deps |
|---|---|---|---|
| `P3-01` | Backend Stall module (1 stall/vendor unique constraint, 100-stall capacity check, avatar/cover upload) | `05`, `07` | `P2-03` |
| `P3-02` | Mobile Vendor Stall creation/edit & status dashboard screens | `04` | `P3-01` |
| `P3-03` | Tests for 1-stall-per-vendor, verification prerequisite, and 100-stall cap | `08` | `P3-01` |

### PHASE 4: Product Management
| ID | Task | Owner | Deps |
|---|---|---|---|
| `P4-01` | Backend Product module (CRUD, `AVAILABLE`/`SOLD_OUT`/`HIDDEN`, atomic `< 100` cap transaction, ownership guard) | `05`, `07` | `P3-01` |
| `P4-02` | Mobile Product management screens (add/edit/delete, multi-image upload, availability toggle, `X/100` quota) | `04` | `P4-01` |
| `P4-03` | Concurrency & IDOR tests for 100-product limit and cross-vendor protection | `08` | `P4-01` |

### PHASE 5: Rental Packages and Manual Bank Transfer Payment
| ID | Task | Owner | Deps |
|---|---|---|---|
| `P5-01` | Backend Packages & Payments modules (DB packages, unique `transferCode`, VietQR payload, receipt submission) | `05` | `P3-01` |
| `P5-02` | Atomic `SUPER_ADMIN` Confirm & Reject payment endpoints + AuditLog + security review | `05`, `09` | `P5-01` |
| `P5-03` | Mobile Rental Package selection, VietQR/Bank instruction screen, receipt upload, payment history | `04` | `P5-01` |
| `P5-04` | Tests for duplicate confirmation lock, receipt-never-activates rule, and amount integrity | `08`, `09` | `P5-02` |

### PHASE 6: Subscription Lifecycle & Notifications
| ID | Task | Owner | Deps |
|---|---|---|---|
| `P6-01` | Backend Subscriptions & Notifications modules (active extension vs expired reactivation math) | `05` | `P5-02` |
| `P6-02` | Idempotent `@nestjs/schedule` cron jobs (expiration transition + 7d/3d/expired/renewed notifications) | `05`, `07` | `P6-01` |
| `P6-03` | Mobile In-App Notifications screen + Expiration & Renewal banners/flows | `04` | `P6-02` |
| `P6-04` | Time-mocked tests for expiration hiding, data preservation, renewal math, and scheduler idempotency | `08` | `P6-02` |

### PHASE 7: Public Marketplace
| ID | Task | Owner | Deps |
|---|---|---|---|
| `P7-01` | Backend Public Marketplace endpoints (strict `ACTIVE` stall & non-`HIDDEN` product filtering, pagination, search) | `05` | `P4-01`, `P6-01` |
| `P7-02` | Mobile Public Marketplace (Home, Search, Stall Discovery, Stall Detail, Product Detail, Filters, Vendor Contact, Profile) | `04` | `P7-01` |
| `P7-03` | Tests verifying `EXPIRED`/`DRAFT`/`SUSPENDED`/`HIDDEN` items never leak into public endpoints | `08` | `P7-01` |

### PHASE 8: Admin Dashboard
| ID | Task | Owner | Deps |
|---|---|---|---|
| `P8-01` | Admin Auth, Dashboard Overview KPIs, Users & Stalls management (suspend/reactivate) | `06` | `P3-01` |
| `P8-02` | Admin Resident Verification Queue (private proof viewer, approve/reject) | `06` | `P2-03` |
| `P8-03` | Admin Payment Review & Confirmation Queue + Rental Package CRUD | `06` | `P5-02` |
| `P8-04` | Admin Revenue Reports & Immutable Audit Log Viewer | `06` | `P8-03` |

### PHASE 9: Quality Assurance and Security Hardening
| ID | Task | Owner | Deps |
|---|---|---|---|
| `P9-01` | Full E2E integration suite (API + Postgres) & Flutter widget/integration test run | `08` | `P7-03`, `P8-04` |
| `P9-02` | Security audit (IDOR, auth, rate limiting, upload validation, secret scan, CORS/headers) | `09` | `P9-01` |
| `P9-03` | Performance check (100 stalls / 10,000 products query plans) & DB backup/restore drill | `07`, `10` | `P9-01` |

### PHASE 10: Production Release
| ID | Task | Owner | Deps |
|---|---|---|---|
| `P10-01` | Production infrastructure provisioning (Domain, TLS, Managed Postgres, S3, logging/alerts) | `10` | `P9-03` |
| `P10-02` | Android Play Store release (signing keystore, `.aab`, Data Safety, Privacy Policy) | `10`, `04` | `P10-01` |
| `P10-03` | iOS App Store release (App Store Connect, TestFlight, `.ipa`, review compliance) | `10`, `04` | `P10-01` |

---

## 3. Technical Risks & Mitigations

| Risk | Severity | Mitigation |
|---|---|---|
| Flutter SDK absent on current host | Medium | Install Flutter SDK >= 3.19 / Dart >= 3.3 before Phase 1 Mobile tasks (`P1-06`). |
| Race condition on 100-product limit or payment double-confirm | High | Enforce PostgreSQL `SELECT ... FOR UPDATE` inside `prisma.$transaction` + concurrency tests. |
| Trademark/Brand rejection by Apple/Google Play Review | High | Clear independent branding ("CHỢ VINHOMES — Cộng đồng cư dân độc lập"), configurable theme/copy, no official Vinhomes logos. |
| Manual bank transfer typo by vendor | Medium | Short readable `transferCode` (`CVH-XXXXXX`), one-tap copy button, QR prefilled with `transferCode` & exact VND amount. |
| Expired stall data accidental loss | High | Never hard-delete stalls/products on expiration; test data preservation explicitly. |
