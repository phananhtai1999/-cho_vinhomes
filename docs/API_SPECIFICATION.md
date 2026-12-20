# API SPECIFICATION — CHỢ VINHOMES

**Owners**: AGENT 02 (Solution Architect) & AGENT 05 (Backend Developer)  
**Base Path**: `/api/v1`  
**Format**: JSON REST + OpenAPI 3.0 (`/api/docs`)  
**Version**: 1.0 (Phase 0 Contract Baseline)  

---

## 1. Conventions

### 1.1 Authentication & Headers
- `Authorization: Bearer <accessToken>` (short-lived JWT, e.g., 15m).
- Refresh flow via `POST /api/v1/auth/refresh` with rotating refresh token.
- All timestamps are ISO 8601 UTC (`2026-12-17T13:35:00.000Z`).
- All monetary values are integer VND (`250000`).

### 1.2 Standard Response & Error Envelopes
Success list response:
```json
{
  "data": [],
  "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 }
}
```
Error response:
```json
{
  "statusCode": 409,
  "errorCode": "MAX_PRODUCTS_REACHED",
  "message": "Sạp hàng đã đạt giới hạn tối đa 100 sản phẩm.",
  "timestamp": "2026-12-17T13:35:00.000Z",
  "path": "/api/v1/vendor/products"
}
```

---

## 2. Endpoint Inventory

### 2.1 Auth & Profile (`/auth`, `/me`)
| Method | Path | Roles | Description |
|---|---|---|---|
| `POST` | `/auth/register` | Public | Register user (`CUSTOMER`) |
| `POST` | `/auth/login` | Public | Authenticate & issue access + refresh tokens |
| `POST` | `/auth/refresh` | Public | Rotate refresh token & issue new access token |
| `POST` | `/auth/logout` | Authenticated | Revoke current refresh token |
| `GET` | `/me` | Authenticated | Get current user profile, role, verification status |
| `PATCH` | `/me` | Authenticated | Update own full name / profile metadata |

### 2.2 Public Marketplace (`/marketplace`)
| Method | Path | Roles | Description |
|---|---|---|---|
| `GET` | `/marketplace/config` | Public | Branding config, communities, categories, active stall count |
| `GET` | `/marketplace/stalls` | Public | Paginated list of `ACTIVE` stalls (`communityId`, `categoryId`, `q`) |
| `GET` | `/marketplace/stalls/:id` | Public | Public `ACTIVE` stall details + contact info |
| `GET` | `/marketplace/stalls/:id/products` | Public | Paginated non-`HIDDEN` products of an `ACTIVE` stall (`availability`) |
| `GET` | `/marketplace/products` | Public | Global search across products of `ACTIVE` stalls (`q`, `categoryId`, `availability`, `communityId`, `minPrice`, `maxPrice`) |
| `GET` | `/marketplace/products/:id` | Public | Public product detail (404 if stall not `ACTIVE` or product `HIDDEN`) |

### 2.3 Resident Verification (`/verifications`)
| Method | Path | Roles | Description |
|---|---|---|---|
| `POST` | `/verifications` | `CUSTOMER` | Submit resident verification details & private document key |
| `GET` | `/verifications/me` | Authenticated | View own latest verification submission & status |

### 2.4 Vendor Stall & Products (`/vendor`)
| Method | Path | Roles | Description |
|---|---|---|---|
| `POST` | `/vendor/stall` | `VENDOR` | Create vendor's single stall (enforces 1/vendor & 100-stall cap) |
| `GET` | `/vendor/stall` | `VENDOR` | Get own stall with private subscription status & product count |
| `PATCH` | `/vendor/stall` | `VENDOR` | Update own stall details, images, categories, contact info |
| `GET` | `/vendor/products` | `VENDOR` | List own stall products (including `HIDDEN`) |
| `POST` | `/vendor/products` | `VENDOR` | Create product (atomic backend check `< 100` products) |
| `PATCH` | `/vendor/products/:id` | `VENDOR` | Update own product |
| `PATCH` | `/vendor/products/:id/availability` | `VENDOR` | Toggle `AVAILABLE` / `SOLD_OUT` / `HIDDEN` |
| `DELETE` | `/vendor/products/:id` | `VENDOR` | Delete own product |

### 2.5 Rental Packages & Manual Payments (`/packages`, `/vendor/payments`)
| Method | Path | Roles | Description |
|---|---|---|---|
| `GET` | `/packages` | Authenticated | List active DB-driven rental packages (`priceVnd`, `durationMonths`) |
| `POST` | `/vendor/payments` | `VENDOR` | Create payment order (`PENDING`), unique `transferCode`, VietQR & bank transfer instructions |
| `POST` | `/vendor/payments/:id/submit` | `VENDOR` | Submit transfer notification / receipt image key (`SUBMITTED`, never activates stall) |
| `GET` | `/vendor/payments` | `VENDOR` | View own payment order history |
| `GET` | `/vendor/payments/:id` | `VENDOR` | View single own payment order status |

### 2.6 Notifications, Orders & Media (`/notifications`, `/orders`, `/media`)
| Method | Path | Roles | Description |
|---|---|---|---|
| `POST` | `/orders` | Authenticated | Create official order from stall cart (`stallId`) or chat (`conversationId`) with `building`/`apartmentCode`/`deliveryAddress`, atomically lock/decrement stock, post `ORDER_CREATED` message, and notify stall owner |
| `GET` | `/orders/me` | Authenticated | List buyer's placed orders with items |
| `PATCH` | `/orders/:id/cancel` | Authenticated | Buyer cancels own `NEW` order & restores stock |
| `GET` | `/vendor/orders` | `VENDOR` | List orders received by vendor's stall |
| `PATCH` | `/vendor/orders/:id/status` | `VENDOR` | Update order status (`NEW -> DELIVERING -> COMPLETED/CANCELLED`) |
| `GET` | `/vendor/customers` | `VENDOR` | Mini-CRM customer spending & messaging report |
| `GET` | `/notifications` | Authenticated | Paginated in-app notifications |
| `PATCH` | `/notifications/:id/read` | Authenticated | Mark notification as read |
| `POST` | `/media/presign-upload` | Authenticated | Generate S3 presigned PUT URL (strict MIME/size/prefix rules) |

### 2.7 Admin Dashboard (`/admin`) — `SUPER_ADMIN` Only
| Method | Path | Roles | Description |
|---|---|---|---|
| `GET` | `/admin/overview` | `SUPER_ADMIN` | Dashboard KPIs (stalls, pending queues, revenue) |
| `GET` | `/admin/users` | `SUPER_ADMIN` | Search & paginate users |
| `GET` | `/admin/verifications` | `SUPER_ADMIN` | List resident verifications (`status`) + signed doc view URL |
| `POST` | `/admin/verifications/:id/approve` | `SUPER_ADMIN` | Approve resident -> grant `VENDOR` role + audit log |
| `POST` | `/admin/verifications/:id/reject` | `SUPER_ADMIN` | Reject resident with reason + audit log |
| `GET` | `/admin/stalls` | `SUPER_ADMIN` | List all stalls across all statuses |
| `POST` | `/admin/stalls/:id/suspend` | `SUPER_ADMIN` | Suspend stall with reason + audit log |
| `POST` | `/admin/stalls/:id/reactivate` | `SUPER_ADMIN` | Reactivate suspended stall + audit log |
| `GET` | `/admin/payments` | `SUPER_ADMIN` | List payment orders (`status`, `transferCode`) + signed receipt view URL |
| `POST` | `/admin/payments/:id/confirm` | `SUPER_ADMIN` | Atomic payment confirmation -> activate/extend stall + audit log |
| `POST` | `/admin/payments/:id/reject` | `SUPER_ADMIN` | Reject payment with reason + audit log |
| `GET` | `/admin/packages` | `SUPER_ADMIN` | List all rental packages |
| `POST` / `PATCH` | `/admin/packages` / `/:id` | `SUPER_ADMIN` | Create/update DB rental packages + audit log |
| `GET` | `/admin/reports/revenue` | `SUPER_ADMIN` | Confirmed revenue report by date range & package (integer VND) |
| `GET` | `/admin/audit-logs` | `SUPER_ADMIN` | Filterable immutable audit log viewer |

### 2.8 Health (`/health`)
- `GET /api/v1/health`: Liveness & PostgreSQL readiness check (public, no sensitive internals).
