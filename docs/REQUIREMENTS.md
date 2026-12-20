# REQUIREMENTS SPECIFICATION — CHỢ VINHOMES

**Owner**: AGENT 01 (Business Analyst)  
**Version**: 1.0 (Phase 0 Baseline)  
**Last Updated**: 2026-12-17  

---

## 1. Product Vision & Business Context

**CHỢ VINHOMES** is a digital residential multi-vendor marketplace initially targeting Vinhomes residential communities in Ho Chi Minh City, Vietnam (e.g., Vinhomes Central Park, Vinhomes Grand Park, Vinhomes Golden River — exact list configurable by `SUPER_ADMIN`).

- **Operating Model**: Digital traditional market where verified residents rent a virtual stall and manage their own product catalog.
- **Initial Capacity**: 100 vendor stalls × up to 100 products per stall = 10,000 products maximum.
- **Platform Independence**: CHỢ VINHOMES is an independent residential platform. It must **not** present itself as an official Vinhomes application or include third-party trademarks/logos without authorization. Branding (app name, tagline, theme colors, contact details) must be configurable.
- **Defaults**:
  - Language: Vietnamese (`vi-VN`)
  - Currency: Integer `VND`
  - Timezone display: `Asia/Ho_Chi_Minh` (`UTC+7`); storage in `UTC`.

---

## 2. User Roles & Permissions (RBAC)

| Capability | `CUSTOMER` | `VENDOR` (Approved Resident) | `SUPER_ADMIN` | `MODERATOR` (Future Phase) |
|---|:---:|:---:|:---:|:---:|
| Register / Login / Refresh Token | Yes | Yes | Yes | Future |
| Browse `ACTIVE` stalls & non-hidden products | Yes | Yes | Yes | Future |
| Filter products by availability & category | Yes | Yes | Yes | Future |
| View vendor public contact info | Yes | Yes | Yes | Future |
| Submit resident verification | Yes | Yes (already approved) | N/A | N/A |
| Create & manage **own** single stall | No | Yes | Full override | No |
| CRUD products in **own** stall (max 100) | No | Yes | Full override | Moderate only |
| Register/renew rental package & upload receipt | No | Yes | View | No |
| View **own** payment history & notifications | Yes (notifications) | Yes | All users | No |
| Approve/reject resident verifications | No | No | Yes | Future |
| Confirm/reject manual bank transfer payments | No | No | Yes | No |
| Manage rental package pricing & communities | No | No | Yes | No |
| Suspend / reactivate any stall | No | No | Yes | Future |
| View revenue reports & immutable audit logs | No | No | Yes | No |

> **Isolation Rule**: A `VENDOR` can never read, edit, or delete another vendor's private stall settings, `DRAFT`/`HIDDEN` products, verification documents, or payment orders.

---

## 3. Core Functional Requirements

### FR-01: Authentication & User Accounts
- Users register with phone number and/or email + password (hashed via Argon2id/bcrypt) and full name.
- Login returns short-lived JWT access token + rotating refresh token.
- Users start with `CUSTOMER` role. Upgrading to `VENDOR` eligibility requires `SUPER_ADMIN` approval of Resident Verification (FR-02).
- Users can view/update their own profile and receive in-app notifications.

### FR-02: Resident Verification Workflow
- Only verified residents of eligible communities in Ho Chi Minh City may become Vendors.
- **Submission**: A `CUSTOMER` submits resident verification details (configurable community, building/block, apartment code, resident full name, contact phone, supporting proof document image stored privately).
- **Review**: `SUPER_ADMIN` reviews submissions in the Admin Dashboard and either **APPROVES** or **REJECTS** (with mandatory rejection reason).
- **Outcome**:
  - Upon approval, the user receives `VENDOR` privileges (`role = VENDOR`, `isResidentVerified = true`) and an in-app notification.
  - Upon rejection, the user remains `CUSTOMER`, sees the rejection reason, and may resubmit.
- **Privacy**: Verification data and proof images are strictly private to the submitting user and `SUPER_ADMIN`. No integration with internal Vinhomes systems is assumed.

### FR-03: Stall Management (1 Stall per Vendor)
- Each approved `VENDOR` can own **at most one stall** (enforced by backend + DB unique constraint).
- Initial marketplace stall capacity defaults to **100** (configurable system setting; see Open Decision `OD-01`).
- **Required Stall Fields**:
  - `id` (UUID)
  - `name` (Stall name)
  - `ownerId` (Vendor User ID)
  - `description`
  - `avatarUrl`, `coverUrl`
  - `communityId` (Residential community)
  - `categories` (Product categories offered by the stall)
  - `publicContactPhone` / `publicContactNote` (for customer contact)
  - `status`: `DRAFT` | `PENDING_PAYMENT` | `PENDING_APPROVAL` | `ACTIVE` | `EXPIRING` | `EXPIRED` | `SUSPENDED`
  - `subscriptionStartsAt` (UTC timestamp, nullable until activated)
  - `subscriptionExpiresAt` (UTC timestamp, nullable until activated)
  - `createdAt`, `updatedAt`

#### Stall Lifecycle State Machine
```mermaid
stateDiagram-v2
    [*] --> DRAFT: Vendor creates stall
    DRAFT --> PENDING_PAYMENT: Vendor selects package & creates payment order
    PENDING_PAYMENT --> PENDING_APPROVAL: Vendor submits transfer receipt/notice
    PENDING_APPROVAL --> ACTIVE: SUPER_ADMIN confirms payment
    PENDING_APPROVAL --> PENDING_PAYMENT: SUPER_ADMIN rejects payment (can retry)
    ACTIVE --> EXPIRING: Scheduler <= 7 days before expiry
    ACTIVE --> EXPIRED: Scheduler expires_at <= now
    EXPIRING --> EXPIRED: Scheduler expires_at <= now
    EXPIRING --> ACTIVE: Renewal payment confirmed
    EXPIRED --> ACTIVE: Renewal payment confirmed
    ACTIVE --> SUSPENDED: SUPER_ADMIN suspends stall
    EXPIRING --> SUSPENDED: SUPER_ADMIN suspends stall
    SUSPENDED --> ACTIVE: SUPER_ADMIN reactivates (if subscription valid)
    SUSPENDED --> EXPIRED: SUPER_ADMIN reactivates (if subscription expired)
```
- **Visibility Rule**: Public marketplace queries (`GET /marketplace/...`) MUST ONLY return stalls in `ACTIVE` (or `EXPIRING`? See Open Decision `OD-02` — strictly note the prompt says *"Only ACTIVE stalls should be publicly visible"*, so `EXPIRING` visibility vs warning flag must be clarified explicitly!).

### FR-04: Product Management (Max 100 Products per Stall)
- **Fields**: `id`, `vendorId`, `stallId`, `name`, `description`, `priceVnd` (integer >= 0), `images[]`, `categoryId`, `stockQuantity` (optional integer >= 0), `availability` (`AVAILABLE` | `SOLD_OUT` | `HIDDEN`), `createdAt`, `updatedAt`.
- **Rules**:
  - Vendors can create, update, and delete products belonging only to their own stall.
  - Vendors can toggle availability between `AVAILABLE`, `SOLD_OUT`, and `HIDDEN`.
  - Customers can filter public products by `AVAILABLE` / `SOLD_OUT` (and never see `HIDDEN` products or products of non-public stalls).
  - Backend MUST atomically enforce `product_count < 100` inside a DB transaction upon creation (not merely in the mobile UI).
  - Every edit/delete validates `product.vendorId === currentUser.id`.

### FR-05: Stall Rental Packages
- Stored in PostgreSQL (`rental_packages`) and manageable by `SUPER_ADMIN` (never hardcoded across clients).
- Initial seeded packages (prices stored as integer VND):

| Code | Name | Duration | Price (VND) |
|---|---|---:|---:|
| `MONTHLY` | Gói 1 tháng | 1 month | `250000` |
| `QUARTERLY` | Gói 3 tháng | 3 months | `700000` |
| `HALF_YEAR` | Gói 6 tháng | 6 months | `1300000` |
| `YEARLY` | Gói 12 tháng | 12 months | `2000000` |

### FR-06: Manual Bank Transfer Payment
- MVP uses **manual bank transfer only** (no automatic bank webhook/API sync).
- **Workflow**:
  1. Verified vendor has created a stall (`DRAFT` / `ACTIVE` / `EXPIRED`) and selects a rental package.
  2. Backend creates a `PaymentOrder` with:
     - `id` (Payment ID)
     - `vendorId`, `stallId`, `packageId`
     - `expectedAmountVnd` (copied from DB package at order creation time)
     - `transferCode` (unique, short human-typable reference e.g. `CVH-XXXXXX`)
     - `status`: `PENDING`
     - `createdAt`
  3. App displays platform bank transfer instructions (bank name, account number, account holder, amount, `transferCode`) and a generated QR code (VietQR format).
  4. Vendor transfers money manually and submits payment notification / optional receipt screenshot -> status becomes `SUBMITTED` (and stall moves to `PENDING_APPROVAL` if initial onboarding; remains `ACTIVE`/`EXPIRED` if renewal).
  5. `SUPER_ADMIN` verifies actual bank statement externally and clicks **CONFIRM PAYMENT** (or **REJECT PAYMENT** with reason).
  6. Backend runs an atomic DB transaction:
     - Verifies `SUPER_ADMIN` authorization.
     - Locks `PaymentOrder`, verifies status is `PENDING` or `SUBMITTED` (blocks duplicate confirmation).
     - Marks `PaymentOrder` as `CONFIRMED`, records `confirmedBy`, `confirmedAt`.
     - Calculates/extends subscription start and expiry dates on `Stall` and `StallSubscription`, sets stall `ACTIVE`.
     - Writes immutable `AuditLog` and dispatches in-app notification to vendor.
- **Security Invariants**:
  - Uploading a receipt NEVER activates a stall.
  - Bank credentials / internal payment secrets are NEVER exposed to mobile clients (only public receiving account display info needed for transfer).

### FR-07: Subscription Expiration & Renewal
- **Expiration Job** (scheduled backend cron, idempotent):
  - Transitions stalls where `subscriptionExpiresAt <= now()` and `status IN ('ACTIVE', 'EXPIRING')` to `EXPIRED`.
  - Immediately hides `EXPIRED` stalls and their products from public marketplace listings and search.
  - **Data Preservation**: Preserves all vendor profile data, stall info, products, product images, and payment history intact.
- **Notifications** (in-app initially, idempotent per subscription cycle):
  - 7 days before expiration
  - 3 days before expiration
  - On expiration
  - After successful renewal confirmation
- **Renewal Date Calculation**:
  - If existing subscription is still active (`currentExpiry > now()`): `newStart = currentStart` (or renewal recorded as extension), `newExpiry = addMonths(currentExpiry, durationMonths)`.
  - If subscription has expired (`currentExpiry <= now()` or null): `newStart = confirmedAt`, `newExpiry = addMonths(confirmedAt, durationMonths)`, and stall is reactivated to `ACTIVE`.

### FR-08: Public Marketplace (Customer Experience)
- Homepage: Branded banner, search bar, featured categories/communities, active stall showcase, capacity stats (optional/configurable).
- Stall Discovery: Paginated list of public active stalls, filterable by community & category, searchable by stall/owner name.
- Stall Details: Stall avatar/cover, description, community, contact info, and paginated product list with availability filter (`AVAILABLE` / `SOLD_OUT`).
- Product Search & Details: Global keyword search across products of active stalls, category & availability filters, product image gallery, VND price, description, availability badge, and vendor contact button (e.g., phone call / external Zalo/SMS link — see `OD-04`).
- User Profile & In-App Notifications center.

---

## 4. Non-Functional Requirements
- **Security**: Argon2id/bcrypt password hashing, JWT access + hashed rotating refresh tokens, RBAC + ownership checks on every mutation, rate limiting, private S3 ACL for verification & receipts.
- **Data Integrity**: PostgreSQL ACID transactions for financial confirmation, subscription updates, and 100-product limit enforcement.
- **Scalability**: Modular monolith supporting 100 stalls / 10,000 products initially with indexed pagination and S3 media offloading, clean path to scale further.
- **Maintainability**: Strict TypeScript (`apps/api`, `apps/admin`), Riverpod + Feature-first Flutter (`apps/mobile`), Swagger/OpenAPI docs.

---

## 5. Approved Feature Expansions (Per `/grill-me` & `phan_tich_chi_tiet_tinh_nang_app_quan_ly_sap.txt`)
The following capabilities were explicitly approved by the user during the `/grill-me` review:
1. **Direct Seller Stall Creation**: Any registered user may create their single stall (`DRAFT`/`PENDING_PAYMENT`) without waiting for Admin Resident Verification approval; confirming payment activates the stall and grants `VENDOR` privileges. Optional `building` & `apartmentCode` fields are supported on user profiles.
2. **Marketing Push-to-Top (`Sạp Đẩy Top`)**: 3 configurable DB packages (`BOOST_3D` 50,000đ, `BOOST_7D` 100,000đ, `BOOST_30D` 300,000đ) paid via VietQR (`DAYTOP ...`) and confirmed atomically by Admin; featured stalls render at the top of Marketplace Home with fair random rotation per load and auto-expire via cron.
3. **Real-time Chat, In-Chat Orders & Mini-CRM**: Socket.IO real-time messaging (text, image, product cards with quantity), in-chat order creation (`NEW` -> `DELIVERING` -> `COMPLETED`/`CANCELLED`), and Seller Customer CRM report (message timestamp, order count, total VND spent).
4. **Support Center & Dynamic Admin Settings**: Configurable Bank VietQR info (`bank_config`) and Support links (`zaloUrl`, `facebookUrl`, `hotline` in `support_config`), plus 2-source Admin revenue breakdown (`STALL_RENTAL` + `MARKETING_BOOST`) and 7d/3d/1d expiry reminders.
5. **Deferred**: Driver booking (`12,000đ/cuốc`), SMS/Zalo OTP, Firebase FCM keys, and SePay/Casso webhook remain out of scope for this release.

---

## 6. Assumptions & Unresolved Business Decisions (Requires User Confirmation)

| ID | Topic | Question / Ambiguity | Recorded Default Assumption (Pending Approval) |
|---|---|---|---|
| `OD-01` | **100-Stall Initial Capacity** | Does the 100-stall cap count only `ACTIVE`+`EXPIRING` stalls, or also `DRAFT`/`PENDING_PAYMENT`/`PENDING_APPROVAL`? What happens when cap is reached (waitlist vs hard block)? | Count stalls in `PENDING_APPROVAL`, `ACTIVE`, `EXPIRING` toward the configurable cap (so unpaid `DRAFT`s don't permanently block slots); configurable via `system_settings.max_active_stalls = 100`. |
| `OD-02` | **`EXPIRING` Stall Public Visibility** | Section 3.2 states *"Only ACTIVE stalls should be publicly visible"*, while Section 3.6 sends notifications 7d & 3d before expiration. Should a stall within 7 days of expiry stay publicly visible while showing an `EXPIRING` warning to the vendor? | Keep the stall **publicly visible** during the final 7 days before `expiresAt` (either by keeping `status = ACTIVE` + `expiringSoon` computed/reminder state, or treating `EXPIRING` as visible until `expiresAt <= now()` -> `EXPIRED`). Needs user confirmation on whether `EXPIRING` is visible to customers or strictly internal. |
| `OD-03` | **Eligible Vinhomes Communities List** | Which exact Vinhomes HCMC communities and building lists should be seeded initially (e.g., Vinhomes Central Park, Vinhomes Grand Park, Vinhomes Golden River)? | Seed an editable `communities` table manageable by `SUPER_ADMIN` with those 3 HCMC Vinhomes urban areas as initial configurable entries. |
| `OD-04` | **Vendor Contact Mechanism** | Since in-app chat is deferred, how should customers contact vendors from product/stall details? | Display vendor's designated public contact phone (`tel:` launch) and optional Zalo/contact note configured on the stall (never exposing private account phone without vendor consent). |
| `OD-05` | **Prototype `Tin nhắn` Tab** | Existing `lib/main.dart` has 5 tabs including `Tin nhắn`, while in-app chat is deferred. | Replace the `Tin nhắn` tab in MVP with `Thông báo` (In-app Notifications) or `Của tôi` / keep 4 tabs (`Trang chủ`, `Sạp hàng`, `Đăng bán`, `Tài khoản`) + Notification bell in AppBar. |
| `OD-06` | **Bank Transfer QR & Account Info** | Which bank (BIN), account number, account name, and VietQR template will be used in production, and how long before an unpaid `PENDING` order auto-cancels? | Store bank receiving display info in backend environment/config (never hardcoded in app), generate standard VietQR data string/URL, and auto-expire `PENDING` orders after 72 hours (configurable). |
| `OD-07` | **Renewal While `ACTIVE` vs `PENDING_APPROVAL`** | When an `ACTIVE` vendor creates a renewal payment order, should their stall remain `ACTIVE` until Admin confirms or rejects the renewal? | Yes — renewal payment order status (`PENDING`/`SUBMITTED`) must NOT downgrade an already-`ACTIVE` stall to `PENDING_APPROVAL`; stall remains `ACTIVE` until expiry or renewal confirmation. |
| `OD-08` | **Month Duration Calendar Math** | For 1/3/6/12-month packages, should duration be calendar months (e.g. `Jan 31 + 1 month -> Feb 28`) or fixed 30/90/180/365 days? | Use calendar-month addition clamped to end-of-month in `Asia/Ho_Chi_Minh` (or 30/90/180/365 days if preferred — needs confirmation for billing consistency). |
