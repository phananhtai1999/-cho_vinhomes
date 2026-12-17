# DEPLOYMENT & RELEASE GUIDE — CHỢ VINHOMES

**Owner**: AGENT 10 (DevOps Engineer)  
**Version**: 1.0 (Phase 0 Baseline)  

---

## 1. Environment Strategy
- **Local Development**: Docker Compose (`postgres:16-alpine`, `minio/minio`, `api`, `admin`) + Flutter local runner.
- **Staging**: Mirrors production TLS, S3 bucket policies, and Prisma migrations; used for QA sign-off and TestFlight/Internal Testing builds.
- **Production**: Containerized NestJS API + static/CDN-served React Admin + Managed PostgreSQL + S3-compatible object storage behind TLS reverse proxy (Nginx/Caddy/Cloud LB).

---

## 2. Environment Variables Blueprint (`.env.example`)
Backend (`apps/api`):
- `NODE_ENV`, `PORT`, `API_PREFIX`
- `DATABASE_URL`
- `JWT_ACCESS_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_SECRET`, `JWT_REFRESH_EXPIRES_IN`
- `S3_ENDPOINT`, `S3_REGION`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET`, `S3_PUBLIC_BASE_URL`
- `BANK_BIN`, `BANK_NAME`, `BANK_ACCOUNT_NUMBER`, `BANK_ACCOUNT_NAME` (receiving account display & VietQR generation)
- `APP_BRAND_NAME`, `MAX_ACTIVE_STALLS`, `MAX_PRODUCTS_PER_STALL`
- `CORS_ALLOWED_ORIGINS`

Admin (`apps/admin`):
- `VITE_API_BASE_URL`, `VITE_BRAND_NAME`

Mobile (`apps/mobile` via `--dart-define`):
- `API_BASE_URL`, `APP_ENV`, `BRAND_NAME`

---

## 3. Database Backup & Recovery
- Automated daily encrypted `pg_dump` (plus WAL/point-in-time recovery on managed Postgres).
- Pre-deployment mandatory snapshot before running `prisma migrate deploy`.
- Quarterly (and pre-Phase 10) restore drill into staging DB verifying row counts and integrity.

---

## 4. Logging & Monitoring
- Structured JSON logs (`pino`) shipped to centralized log aggregator (Loki/CloudWatch/Datadog).
- Alerts on:
  - API `5xx` error spike or `/health` failure
  - Scheduler job failure or missed daily expiration run
  - PostgreSQL disk > 80% or connection pool saturation
  - S3 upload failure spike

---

## 5. Mobile Store Release Checklist (Phase 10)

### 5.1 Android (Google Play Store)
1. Configure unique `applicationId` (e.g., `vn.chovinhomes.app`), independent app icon, splash screen, and release signing keystore (stored outside repo).
2. Build `flutter build appbundle --release --dart-define=...`.
3. Complete Google Play Console Data Safety form, Privacy Policy URL, Terms of Service URL, and content rating.
4. Confirm app listing avoids unauthorized third-party trademark claims (explicitly stating independent residential community marketplace).

### 5.2 iOS (Apple App Store)
1. Configure unique Bundle ID, provisioning profiles, and distribution certificate in Xcode / App Store Connect.
2. Build `flutter build ipa --release --dart-define=...`.
3. Distribute via TestFlight for staging QA verification.
4. Verify App Store Review Guidelines compliance (account deletion capability if registration is supported in-app — **note**: Apple requires in-app account deletion option for apps supporting account creation; flag for Phase 2/10!).
