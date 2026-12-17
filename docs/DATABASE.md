# DATABASE DESIGN — CHỢ VINHOMES

**Owner**: AGENT 07 (Database Engineer)  
**Engine**: PostgreSQL 16 + Prisma ORM  
**Version**: 1.0 (Phase 0 Proposal)  

---

## 1. Design Principles
- **UTC Everywhere**: All date/time columns use PostgreSQL `TIMESTAMPTZ` stored in UTC.
- **Integer VND**: All prices and financial totals are stored as integer VND (`INTEGER` / `BIGINT`), never floating-point.
- **Non-Destructive Expiration**: Expired stalls never delete vendor, product, image, or payment history records.
- **Atomic Invariants**: Payment confirmation, 100-product limit, and 100-stall limit are enforced inside `prisma.$transaction` with row-level locking.

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    USERS ||--o{ REFRESH_TOKENS : has
    USERS ||--o{ RESIDENT_VERIFICATIONS : submits
    USERS ||--o| STALLS : owns_max_one
    USERS ||--o{ PAYMENT_ORDERS : initiates
    USERS ||--o{ NOTIFICATIONS : receives
    USERS ||--o{ AUDIT_LOGS : performs

    COMMUNITIES ||--o{ RESIDENT_VERIFICATIONS : verifies_in
    COMMUNITIES ||--o{ STALLS : hosts

    STALLS ||--o{ STALL_CATEGORIES : tagged_with
    CATEGORIES ||--o{ STALL_CATEGORIES : categorizes
    CATEGORIES ||--o{ PRODUCTS : categorizes
    STALLS ||--o{ PRODUCTS : contains_max_100
    PRODUCTS ||--o{ PRODUCT_IMAGES : has

    STALLS ||--o{ PAYMENT_ORDERS : billed_for
    RENTAL_PACKAGES ||--o{ PAYMENT_ORDERS : priced_by
    PAYMENT_ORDERS ||--o| STALL_SUBSCRIPTIONS : activates
    STALLS ||--o{ STALL_SUBSCRIPTIONS : subscribed_via
```

---

## 3. Core Tables & Schema Proposal

### 3.1 `users` & `refresh_tokens`
- `users`:
  - `id` (`UUID`, PK)
  - `phone` (`VARCHAR(20)`, UNIQUE, nullable if email-only)
  - `email` (`VARCHAR(255)`, UNIQUE, nullable if phone-only)
  - `password_hash` (`TEXT`, NOT NULL)
  - `full_name` (`VARCHAR(120)`, NOT NULL)
  - `role` (`ENUM('CUSTOMER','VENDOR','SUPER_ADMIN','MODERATOR')`, default `'CUSTOMER'`)
  - `is_resident_verified` (`BOOLEAN`, default `false`)
  - `is_active` (`BOOLEAN`, default `true`)
  - `created_at`, `updated_at` (`TIMESTAMPTZ`)
- `refresh_tokens`:
  - `id` (`UUID`, PK)
  - `user_id` (`UUID`, FK -> `users.id` ON DELETE CASCADE)
  - `token_hash` (`TEXT`, UNIQUE, NOT NULL)
  - `expires_at` (`TIMESTAMPTZ`, NOT NULL)
  - `revoked_at` (`TIMESTAMPTZ`, nullable)
  - `device_info` (`VARCHAR(255)`, nullable)
  - `created_at` (`TIMESTAMPTZ`)

### 3.2 `communities` & `resident_verifications`
- `communities`:
  - `id` (`UUID`, PK), `code` (`VARCHAR(50)`, UNIQUE), `name` (`VARCHAR(150)`), `city` (`VARCHAR(100)` default `'Ho Chi Minh City'`), `is_active` (`BOOLEAN` default `true`), `created_at`
- `resident_verifications`:
  - `id` (`UUID`, PK)
  - `user_id` (`UUID`, FK -> `users.id`)
  - `community_id` (`UUID`, FK -> `communities.id`)
  - `building` (`VARCHAR(60)`, NOT NULL)
  - `apartment_code` (`VARCHAR(60)`, NOT NULL)
  - `full_name` (`VARCHAR(120)`, NOT NULL)
  - `phone` (`VARCHAR(20)`, NOT NULL)
  - `document_key` (`TEXT`, NOT NULL — private S3 key)
  - `status` (`ENUM('PENDING','APPROVED','REJECTED')`, default `'PENDING'`)
  - `rejection_reason` (`TEXT`, nullable)
  - `reviewed_by` (`UUID`, FK -> `users.id`, nullable)
  - `reviewed_at` (`TIMESTAMPTZ`, nullable)
  - `created_at`, `updated_at` (`TIMESTAMPTZ`)

### 3.3 `stalls`, `categories`, `stall_categories`
- `stalls`:
  - `id` (`UUID`, PK)
  - `owner_id` (`UUID`, **UNIQUE**, FK -> `users.id`) — enforces **1 stall per vendor**
  - `community_id` (`UUID`, FK -> `communities.id`)
  - `name` (`VARCHAR(120)`, NOT NULL)
  - `slug` (`VARCHAR(140)`, UNIQUE, NOT NULL)
  - `description` (`TEXT`, NOT NULL)
  - `avatar_key` (`TEXT`, nullable)
  - `cover_key` (`TEXT`, nullable)
  - `public_phone` (`VARCHAR(20)`, nullable)
  - `public_contact_note` (`VARCHAR(255)`, nullable)
  - `status` (`ENUM('DRAFT','PENDING_PAYMENT','PENDING_APPROVAL','ACTIVE','EXPIRING','EXPIRED','SUSPENDED')`, default `'DRAFT'`)
  - `subscription_starts_at` (`TIMESTAMPTZ`, nullable)
  - `subscription_expires_at` (`TIMESTAMPTZ`, nullable)
  - `suspended_reason` (`TEXT`, nullable)
  - `created_at`, `updated_at` (`TIMESTAMPTZ`)
- `categories`: `id` (`UUID`, PK), `slug` (`VARCHAR(80)`, UNIQUE), `name` (`VARCHAR(100)`), `sort_order` (`INT`), `is_active` (`BOOLEAN`).
- `stall_categories`: composite PK `(stall_id, category_id)`.

### 3.4 `products` & `product_images`
- `products`:
  - `id` (`UUID`, PK)
  - `stall_id` (`UUID`, FK -> `stalls.id`)
  - `vendor_id` (`UUID`, FK -> `users.id`)
  - `category_id` (`UUID`, FK -> `categories.id`)
  - `name` (`VARCHAR(160)`, NOT NULL)
  - `description` (`TEXT`, NOT NULL)
  - `price_vnd` (`INTEGER`, NOT NULL, `CHECK (price_vnd >= 0)`)
  - `stock_quantity` (`INTEGER`, nullable, `CHECK (stock_quantity >= 0)`)
  - `availability` (`ENUM('AVAILABLE','SOLD_OUT','HIDDEN')`, default `'AVAILABLE'`)
  - `deleted_at` (`TIMESTAMPTZ`, nullable — soft delete preserves history while freeing cap slot)
  - `created_at`, `updated_at` (`TIMESTAMPTZ`)
- `product_images`:
  - `id` (`UUID`, PK), `product_id` (`UUID`, FK -> `products.id` ON DELETE CASCADE), `image_key` (`TEXT`), `sort_order` (`INT`), `created_at` (`TIMESTAMPTZ`).

### 3.5 `rental_packages`, `payment_orders`, `stall_subscriptions`
- `rental_packages`:
  - `id` (`UUID`, PK)
  - `code` (`VARCHAR(40)`, UNIQUE — `'MONTHLY'`, `'QUARTERLY'`, `'HALF_YEAR'`, `'YEARLY'`)
  - `name` (`VARCHAR(100)`, NOT NULL)
  - `duration_months` (`INTEGER`, NOT NULL, `CHECK (duration_months > 0)`)
  - `price_vnd` (`INTEGER`, NOT NULL, `CHECK (price_vnd > 0)`)
  - `is_active` (`BOOLEAN`, default `true`)
  - `sort_order` (`INTEGER`, default `0`)
  - `created_at`, `updated_at` (`TIMESTAMPTZ`)
- `payment_orders`:
  - `id` (`UUID`, PK)
  - `vendor_id` (`UUID`, FK -> `users.id`)
  - `stall_id` (`UUID`, FK -> `stalls.id`)
  - `package_id` (`UUID`, FK -> `rental_packages.id`)
  - `expected_amount_vnd` (`INTEGER`, NOT NULL)
  - `transfer_code` (`VARCHAR(32)`, **UNIQUE**, NOT NULL — e.g. `CVH7K9M2P`)
  - `status` (`ENUM('PENDING','SUBMITTED','CONFIRMED','REJECTED','CANCELLED')`, default `'PENDING'`)
  - `receipt_image_key` (`TEXT`, nullable — private S3 key)
  - `transfer_note` (`VARCHAR(255)`, nullable)
  - `submitted_at` (`TIMESTAMPTZ`, nullable)
  - `confirmed_by` (`UUID`, FK -> `users.id`, nullable)
  - `confirmed_at` (`TIMESTAMPTZ`, nullable)
  - `rejection_reason` (`TEXT`, nullable)
  - `expires_at` (`TIMESTAMPTZ`, NOT NULL — unpaid order expiry window)
  - `created_at`, `updated_at` (`TIMESTAMPTZ`)
- `stall_subscriptions`:
  - `id` (`UUID`, PK)
  - `stall_id` (`UUID`, FK -> `stalls.id`)
  - `payment_order_id` (`UUID`, **UNIQUE**, FK -> `payment_orders.id`)
  - `package_id` (`UUID`, FK -> `rental_packages.id`)
  - `starts_at` (`TIMESTAMPTZ`, NOT NULL)
  - `expires_at` (`TIMESTAMPTZ`, NOT NULL)
  - `is_renewal` (`BOOLEAN`, default `false`)
  - `created_at` (`TIMESTAMPTZ`)

### 3.6 `notifications`, `audit_logs`, `system_settings`
- `notifications`:
  - `id` (`UUID`, PK), `user_id` (`UUID`, FK -> `users.id`), `type` (`VARCHAR(50)`), `title` (`VARCHAR(160)`), `body` (`TEXT`), `metadata_json` (`JSONB`), `dedup_key` (`VARCHAR(160)`, UNIQUE, nullable — prevents duplicate 7d/3d/expired notifications), `is_read` (`BOOLEAN` default `false`), `read_at` (`TIMESTAMPTZ`), `created_at` (`TIMESTAMPTZ`).
- `audit_logs`:
  - `id` (`UUID`, PK), `actor_id` (`UUID`, FK -> `users.id`), `actor_role` (`VARCHAR(30)`), `action` (`VARCHAR(80)`), `entity_type` (`VARCHAR(60)`), `entity_id` (`UUID`), `before_json` (`JSONB`), `after_json` (`JSONB`), `ip_address` (`VARCHAR(45)`), `user_agent` (`TEXT`), `created_at` (`TIMESTAMPTZ`).
- `system_settings`:
  - `key` (`VARCHAR(80)`, PK), `value_json` (`JSONB`), `updated_by` (`UUID`, nullable), `updated_at` (`TIMESTAMPTZ`).

---

## 4. Index Strategy
- `stalls`: `(status, community_id)`, `(subscription_expires_at, status)` for fast public discovery & cron expiry queries.
- `products`: `(stall_id, availability, deleted_at)`, `(category_id, availability)`, GIN trigram index on `name` (optional Phase 7 search tuning).
- `payment_orders`: `(status, created_at DESC)`, `(vendor_id, created_at DESC)`, unique `(transfer_code)`.
- `resident_verifications`: `(status, created_at ASC)`, `(user_id, created_at DESC)`.
- `notifications`: `(user_id, is_read, created_at DESC)`.
- `audit_logs`: `(entity_type, entity_id, created_at DESC)`, `(actor_id, created_at DESC)`.

---

## 5. Critical Transaction & Locking Patterns

### 5.1 Atomic Payment Confirmation
1. Start `prisma.$transaction`.
2. Execute `SELECT * FROM payment_orders WHERE id = $1 FOR UPDATE`.
3. Assert `status IN ('PENDING', 'SUBMITTED')` (reject `409 Conflict` if already `CONFIRMED`/`REJECTED`/`CANCELLED`).
4. Lock `stalls` row (`FOR UPDATE`), compute `startsAt` & `expiresAt` (extend from existing `subscription_expires_at` if still in future, otherwise from `now()`).
5. Update `payment_orders` (`status = 'CONFIRMED'`, `confirmed_by`, `confirmed_at`), insert `stall_subscriptions`, update `stalls` (`status = 'ACTIVE'`, `subscription_starts_at`, `subscription_expires_at`), insert `audit_logs`, and insert `notifications`.

### 5.2 Atomic 100-Product Cap Enforcement
1. Start `prisma.$transaction`.
2. Execute `SELECT id FROM stalls WHERE id = $1 AND owner_id = $2 FOR UPDATE`.
3. Count `SELECT COUNT(*) FROM products WHERE stall_id = $1 AND deleted_at IS NULL`.
4. Reject with `409 Conflict` (`MAX_PRODUCTS_REACHED`) if count >= `100` (from `system_settings`).
5. Insert `products` and `product_images`.
