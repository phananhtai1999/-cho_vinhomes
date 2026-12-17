# SECURITY RULES — CHỢ VINHOMES

## 1. Payment & Subscription Integrity (P0)
- **NEVER** activate, extend, or reactivate a stall upon receipt image upload or user payment submission.
- **ONLY** authenticated `SUPER_ADMIN` accounts may confirm or reject payment orders.
- Payment confirmation MUST verify current status is confirmable (`PENDING` or `SUBMITTED`), prevent duplicate confirmation via DB transaction lock, and write an immutable `AuditLog`.
- **NEVER** ship bank account API credentials, webhook secrets, QR signing keys, or S3 secret keys to Mobile or Admin clients.
- Expected payment amount MUST be derived on the backend from the `rental_packages` DB record, never trusted from client request payload.

## 2. Authentication & Session Security
- Hash passwords with **Argon2id** (or bcrypt cost >= 12).
- Issue short-lived JWT access tokens (e.g., 15 min) and rotating refresh tokens stored **hashed** in PostgreSQL with revocation on reuse/logout.
- Mobile stores tokens in `flutter_secure_storage`; Admin uses secure token handling (HttpOnly cookie or memory + secure refresh rotation per `docs/SECURITY.md`).

## 3. Authorization & Anti-IDOR
- Every endpoint must declare explicit role requirements and verify resource ownership (`stall.ownerId === currentUser.id`, `product.vendorId === currentUser.id`).
- Private data (resident verification documents, transfer receipts, user phone/address unless intentionally exposed as public stall contact, audit logs) must never be returned on public endpoints.

## 4. File Uploads (S3 Presigned & Validation)
- Restrict uploads to allowlisted image types (`image/jpeg`, `image/png`, `image/webp`) and max file sizes (e.g., 5 MB).
- Validate content-type and magic bytes / storage object metadata; generate random UUID object keys (never trust client filenames).
- Store resident verification documents and payment receipts in a **private** S3 bucket/prefix accessible only via short-lived authorized presigned GET URLs for `SUPER_ADMIN` and the owning user.

## 5. API Hardening
- Enable strict CORS allowlists, Helmet security headers, rate limiting (`@nestjs/throttler`) on login, registration, verification submission, and upload URL generation.
- Sanitize and parameterize all queries via Prisma; avoid `$queryRawUnsafe`.
