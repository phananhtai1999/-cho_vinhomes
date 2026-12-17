# WORKFLOW: RELEASE MANAGEMENT

## Purpose
Coordinate staging validation, database migration safety, security sign-off, and production release across Backend API, Admin Web, Android (Google Play), and iOS (App Store).

## Participating Agents
- **DevOps Engineer (`10`)** — Release driver.
- **Orchestrator (`00`)** — Go/No-Go coordinator.
- **QA Engineer (`08`)** — Release test sign-off.
- **Security Engineer (`09`)** — Pre-release security verification.
- **Database Engineer (`07`)** — Migration & backup verification.

## Release Gates
1. **Code Freeze & Changelog (`00`)**: All target backlog tasks meet Definition of Done; `docs/CHANGELOG.md` updated.
2. **QA Sign-Off (`08`)**: All automated unit, integration, E2E, and Flutter tests pass on release candidate; manual smoke test of payment confirmation, expiration job, and resident verification passed on staging.
3. **Security Sign-Off (`09`)**: No open `Critical`/`High` vulnerabilities; secrets rotated/verified; production CORS, TLS, and rate limits verified.
4. **DB Backup & Migration Check (`07`, `10`)**: Fresh pre-migration PostgreSQL backup taken and restore verified; Prisma migrations dry-run on staging.
5. **Deployment & Store Submission (`10`)**:
   - Deploy API + run migrations + verify `/health` and scheduler status.
   - Deploy Admin Dashboard + verify HTTPS and auth.
   - Build signed Android `.aab` and iOS `.ipa`, validate privacy policy, independent branding compliance (no unauthorized third-party trademarks), and submit to Play Console / App Store Connect.
6. **Post-Release Monitoring (`10`)**: Monitor error rates, API latency, scheduler execution, and payment queue health for 24 hours.
