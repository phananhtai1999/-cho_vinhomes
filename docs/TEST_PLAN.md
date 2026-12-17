# TEST PLAN — CHỢ VINHOMES

**Owner**: AGENT 08 (QA & Automation Engineer)  
**Version**: 1.0 (Phase 0 Baseline)  

---

## 1. Test Strategy & Environments
- **Unit Tests**: Pure domain logic (subscription date extension/reactivation math, VND formatting, timezone conversion, QR payload builder).
- **API Integration / E2E Tests**: NestJS + Supertest running against an isolated **PostgreSQL test database** (Docker) and local S3 mock/MinIO — critical DB locks and Prisma transactions MUST run against real PostgreSQL.
- **Admin Web Tests**: Vitest + React Testing Library for verification queue, payment confirmation modal safeguards, and RBAC route guards.
- **Mobile Tests**: `flutter test` for Riverpod notifiers, repositories, VND/timezone formatters, and critical widget states.

---

## 2. Critical Business Rule Test Matrix

| Test ID | Domain | Scenario | Expected Result |
|---|---|---|---|
| `TC-AUTH-01` | Auth & RBAC | `CUSTOMER` attempts `POST /admin/payments/:id/confirm` | `403 Forbidden`, no DB change |
| `TC-VER-01` | Verification | Unverified `CUSTOMER` attempts `POST /vendor/stall` | `403 Forbidden` (`RESIDENT_NOT_VERIFIED`) |
| `TC-VER-02` | Verification | `SUPER_ADMIN` approves verification | User role becomes `VENDOR`, `isResidentVerified=true`, audit log created |
| `TC-STL-01` | Stalls | `VENDOR` attempts to create a 2nd stall | `409 Conflict` (`STALL_ALREADY_EXISTS`) |
| `TC-STL-02` | Stalls | 101st vendor attempts to create stall when cap = 100 | `409 Conflict` (`MARKETPLACE_CAPACITY_REACHED`) |
| `TC-PRD-01` | Products | Vendor creates 100th product, then 101st product | 100th succeeds (`201`); 101st fails (`409 MAX_PRODUCTS_REACHED`) |
| `TC-PRD-02` | Products | Two concurrent requests on a stall with 99 products | Exactly 1 succeeds (`201`), 1 fails (`409`) |
| `TC-PRD-03` | IDOR | Vendor A tries `PATCH/DELETE` on Vendor B's product | `403` / `404`, no mutation |
| `TC-PAY-01` | Payments | Vendor uploads receipt screenshot (`POST /vendor/payments/:id/submit`) | Payment -> `SUBMITTED`; Stall remains **inactive** (`PENDING_APPROVAL`) |
| `TC-PAY-02` | Payments | `SUPER_ADMIN` confirms payment twice sequentially or concurrently | 1st succeeds (`ACTIVE`, 1 subscription created, 1 audit log); 2nd returns `409` |
| `TC-PAY-03` | Payments | Client attempts to tamper amount when creating payment order | Backend ignores client amount and uses `rental_packages.price_vnd` |
| `TC-SUB-01` | Expiration | Cron runs when `subscription_expires_at <= now()` | Stall -> `EXPIRED`; hidden from `/marketplace/*`; products/images/payments preserved |
| `TC-SUB-02` | Cron Idempotency | Expiration & reminder cron runs 3 times in a row | Notifications sent once per milestone (`7d`, `3d`, `EXPIRED`); dates unchanged |
| `TC-SUB-03` | Renewal (Active) | `ACTIVE` stall (expires `2027-02-01`) confirms 1-month renewal on `2027-01-25` | New expiry = `2027-03-01` (extended from existing expiry) |
| `TC-SUB-04` | Renewal (Expired) | `EXPIRED` stall confirms 1-month renewal on `2027-02-10` | `startsAt = 2027-02-10`, `expiresAt = 2027-03-10`, stall -> `ACTIVE` |
| `TC-PUB-01` | Marketplace | Customer queries `/marketplace/stalls` and `/marketplace/products` | Excludes `DRAFT`, `PENDING_*`, `EXPIRED`, `SUSPENDED` stalls and `HIDDEN` products |
| `TC-PUB-02` | Marketplace | Customer filters stall products by `AVAILABLE` vs `SOLD_OUT` | Exact matching items returned with pagination metadata |

---

## 3. Release Quality Gate (Definition of Done)
- 0 failing unit/integration/widget tests after final commit.
- TypeScript `tsc --noEmit` clean in `apps/api` and `apps/admin`; `flutter analyze` clean in `apps/mobile`.
- Manual staging walkthrough passed for: Resident Verification -> Stall Creation -> Payment Order + VietQR -> Admin Confirm -> Expiration Simulation -> Renewal.
