# DATABASE RULES (PostgreSQL & Prisma ORM)

## 1. Schema & Naming
- Database engine: **PostgreSQL**. ORM: **Prisma** (`apps/api/prisma/schema.prisma`).
- Use `UUID` (`@id @default(uuid())`) for primary keys (or CUID/UUID consistently — UUID v4/v7 preferred for PostgreSQL).
- Use `snake_case` column and table names in PostgreSQL (`@map`, `@@map`) and `camelCase` fields in Prisma TypeScript models.
- Store all timestamps as `TIMESTAMPTZ` in UTC (`created_at`, `updated_at`).

## 2. Financial & Numeric Precision
- Store all VND monetary amounts (`price_vnd`, `expected_amount_vnd`, revenue totals) as integers (`Int` for item/package amounts, `BigInt` for aggregated metrics if totals may exceed 2.14B VND). Never use `Float` or `Decimal` with fractional cents for VND.

## 3. Data Integrity & Constraints
- Enforce 1 stall per vendor via `@unique` on `stalls.owner_id`.
- Enforce unique transfer reference via `@unique` on `payment_orders.transfer_code`.
- Enforce unique email/phone identifiers where applicable (`users.phone`, `users.email`).
- Add foreign key constraints with explicit `onDelete` behavior (`Restrict` for financial/audit/stall history; `Cascade` only for tightly owned child artifacts when safe).
- **Never hard-delete** expired stalls, their products, product images, or payment history. Expiration changes status (`EXPIRED`) while preserving all records.

## 4. Concurrency & Transactions
- Wrap multi-step state mutations in `prisma.$transaction`:
  - **Payment Confirmation**: Lock the `payment_orders` row (`SELECT ... FOR UPDATE`) or perform atomic conditional `UPDATE` checking `status IN ('PENDING', 'SUBMITTED')`, then create/extend subscription, update stall status to `ACTIVE`, and insert `audit_logs`.
  - **Product Creation (100-product cap)**: Lock the parent `stalls` row (`SELECT id FROM stalls WHERE id = $1 FOR UPDATE`) inside the transaction before counting active/non-deleted products (`COUNT(*) < 100`) and inserting.
  - **Stall Creation (100-stall cap)**: Serialize or lock configuration counter when enforcing initial marketplace capacity.

## 5. Indexing & Migrations
- Index all foreign keys, `stalls(status, community_id)`, `stalls(subscription_expires_at)`, `products(stall_id, availability)`, `payment_orders(status, created_at)`, and `audit_logs(entity_type, entity_id, created_at)`.
- All schema changes must go through versioned Prisma migrations (`prisma migrate dev` locally, `prisma migrate deploy` in staging/prod). Never manually alter production tables.
