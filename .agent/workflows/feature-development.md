# WORKFLOW: FEATURE DEVELOPMENT

## Purpose
Standard end-to-end delivery flow for every feature in CHỢ VINHOMES, ensuring strict backend enforcement, security, tests, and doc synchronization.

## Mandatory Pre-Conditions
Every feature MUST have:
1. Requirement reference in `docs/REQUIREMENTS.md`.
2. Implementation plan and file list approved by **Orchestrator (`00`)**.
3. Acceptance criteria defined.

## Steps
1. **Contract & Schema First (`07`, `02`, `05`)**:
   - Database Engineer updates `docs/DATABASE.md`, `prisma/schema.prisma`, and generates tested migrations.
   - Solution Architect & Backend Developer update `docs/API_SPECIFICATION.md` and shared contract types.
2. **Design Alignment (`03`)**:
   - UI/UX Designer confirms screens, states (loading/empty/error/expired), Vietnamese copy, and design tokens in `docs/DESIGN_SYSTEM.md`.
3. **Backend Implementation (`05`)**:
   - Implement NestJS module, DTO validation, RBAC/ownership guards, Prisma transactions, audit logging, and Swagger decorators.
   - Write backend unit and integration tests.
4. **Client Implementation (`04`, `06`)**:
   - Flutter Developer implements Mobile feature in `apps/mobile` via Repository + Riverpod.
   - Admin Developer implements Admin UI in `apps/admin` via TanStack Query + Ant Design (if applicable).
5. **Security & QA Verification (`09`, `08`)**:
   - Security Engineer reviews auth, IDOR, input validation, upload safety, and payment integrity.
   - QA Engineer runs unit, integration, and widget/component tests and verifies acceptance criteria.
6. **Documentation & Closure (`00`)**:
   - Update `docs/CHANGELOG.md` and `docs/DEVELOPMENT_ROADMAP.md`.
   - Confirm all Definition of Done items are satisfied before marking complete.
