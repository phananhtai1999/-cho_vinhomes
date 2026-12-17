# SECURITY ARCHITECTURE & THREAT MODEL — CHỢ VINHOMES

**Owner**: AGENT 09 (Security Engineer)  
**Version**: 1.0 (Phase 0 Baseline)  

---

## 1. High-Risk Assets & Threat Model

| Asset | Threat | Impact | Control |
|---|---|---|---|
| **Payment Confirmation** | Fraudulent self-activation via receipt upload or API replay | Free stall activation / financial loss | Receipt upload only sets `SUBMITTED`; only `SUPER_ADMIN` can confirm; DB `FOR UPDATE` lock + status guard blocks double-confirm; immutable `AuditLog`. |
| **Package Pricing** | Client manipulates price/duration in request | Underpaid subscription | Backend derives `expectedAmountVnd` & `durationMonths` strictly from `rental_packages` DB row. |
| **Resident PII & Receipts** | Unauthorized access via predictable S3 URLs or IDOR | Exposure of resident IDs/apartments/bank receipts | Stored under `private/` S3 prefix with UUID keys; access only via short-lived presigned GET URLs after ownership/`SUPER_ADMIN` check. |
| **Vendor Resources** | IDOR across stalls or products | Competitor tampers with another vendor's catalog | Ownership verified (`stall.ownerId === req.user.id`, `product.vendorId === req.user.id`) on every read/write of private endpoints. |
| **Admin Account** | Credential stuffing / token theft | Full platform compromise | Argon2id password hashing, strict rate limiting on `/auth/login`, short-lived JWT + rotating hashed refresh tokens, audit logging on all admin actions. |
| **Bank & Infra Secrets** | Secret leakage in Flutter APK/IPA or Vite JS bundle | Credential exposure | Zero bank API secrets/S3 keys in client code; public config returns only public receiving bank display details (bank name, account number, account name) when needed for transfer. |

---

## 2. Security Controls Specification

### 2.1 Authentication & Sessions
- Password policy: minimum 8 characters, hashed using **Argon2id**.
- JWT Access Token: 15-minute expiry, signed with HS256/RS256 secret stored only in backend env.
- Refresh Token: cryptographically random 256-bit token, SHA-256 hashed in `refresh_tokens` table, rotated on every `/auth/refresh`; reuse of a revoked refresh token revokes the token family.

### 2.2 File Upload Security
- Client requests `POST /media/presign-upload` specifying `purpose` (`STALL_AVATAR`, `STALL_COVER`, `PRODUCT_IMAGE`, `VERIFICATION_DOC`, `PAYMENT_RECEIPT`), `contentType`, and `sizeBytes`.
- Backend enforces:
  - Allowed MIME types: `image/jpeg`, `image/png`, `image/webp`.
  - Max size: `5 MB`.
  - Role check (e.g., only `VENDOR` for stall/product/receipt; `CUSTOMER` for verification doc).
  - Server-generated random UUID S3 key (`private/...` vs `public/...`).

### 2.3 API Hardening
- `Helmet` HTTP security headers.
- Strict CORS allowlist (`ADMIN_ORIGIN`, configured mobile/API origins).
- Global `ValidationPipe` stripping unknown properties (`whitelist: true, forbidNonWhitelisted: true`).
- `@nestjs/throttler` rate limits:
  - Auth endpoints (`/auth/login`, `/auth/register`): e.g., 10 req/min/IP.
  - Upload presign & verification submit: e.g., 20 req/min/user.
  - Public search: e.g., 120 req/min/IP.

---

## 3. Pre-Release Security Sign-Off Checklist
- [ ] All Admin endpoints protected by `@Roles(Role.SUPER_ADMIN)` + JWT guard.
- [ ] Payment confirmation & rejection verified atomic and idempotent against concurrent requests.
- [ ] Public marketplace endpoints verified not to return private user phones, verification docs, receipts, or non-`ACTIVE` stalls.
- [ ] `.env` secrets rotated for production; no secrets found in git history or client build artifacts.
- [ ] Automated DB backups encrypted and tested.
