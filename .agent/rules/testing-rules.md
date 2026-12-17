# TESTING RULES & VERIFICATION STANDARDS

## 1. Mandatory Test Coverage
- Every business rule in `docs/REQUIREMENTS.md` must have automated tests before a feature is marked Done:
  1. **RBAC & IDOR**: `CUSTOMER`, `VENDOR`, `SUPER_ADMIN` permission boundaries; Vendor A cannot modify Vendor B's stall, products, or view Vendor B's payment orders.
  2. **Resident Verification**: Unverified users cannot create/publish a stall as Vendor; rejected users receive reason and cannot bypass verification.
  3. **Stall & Product Limits**: 1 stall per vendor; 100 products per stall enforced under sequential and concurrent requests; 101st product rejected with `409`/`422`.
  4. **Manual Payment Security**: Uploading receipt screenshot leaves payment in `SUBMITTED` (stall stays inactive); only `SUPER_ADMIN` confirmation activates stall; second confirmation fails idempotently without extending subscription twice.
  5. **Subscription Lifecycle**: Expiration job transitions `ACTIVE`/`EXPIRING` -> `EXPIRED` when `expires_at <= now()`, hides stall & products from public API, preserves all data, sends 7d/3d/expired/renewed notifications without duplicates, and handles active extension vs expired reactivation date math accurately.

## 2. Test Pyramid & Tools
- **Backend (`apps/api`)**: Jest unit tests for domain services/date math + Supertest integration/E2E tests against a real PostgreSQL test database (never mock away Prisma transactions for critical financial/limit tests).
- **Admin (`apps/admin`)**: Vitest + React Testing Library for critical workflows and role guards.
- **Mobile (`apps/mobile`)**: `flutter test` for Riverpod providers, repositories (mocked HTTP adapter), formatters (VND/timezone), and key widget states.

## 3. Honesty & Reporting
- Only report tests as passing after running them following the final edit.
- Never disable, skip, or weaken assertions to make CI pass.
- Report exact command scope and any environment limitations (e.g., if `flutter` SDK is absent on a host).
