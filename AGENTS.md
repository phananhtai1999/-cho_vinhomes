# AGENTS.md — CHỢ VINHOMES Multi-Agent Development System

## Project Overview
**CHỢ VINHOMES** is a production-oriented residential multi-vendor marketplace initially serving Vinhomes residential communities in Ho Chi Minh City, Vietnam (100 initial vendor stalls × up to 100 products/stall = 10,000 products).

- **Brand Identity**: Primary Red `#C91D22`, Secondary Gold `#FFD34E`, Vietnamese-first (`vi-VN`), currency `VND` (integer), timezone `Asia/Ho_Chi_Minh` (`UTC+7`).
- **Legal Independence**: Independent residential platform; never present as an official Vinhomes app or bundle unauthorized third-party trademarks/logos. Keep branding configurable.
- **Target Stack**:
  - Mobile: Flutter + Dart + Material 3 + Riverpod + Dio (`apps/mobile/`)
  - Admin Web: React + TypeScript (strict) + Vite + Ant Design + TanStack Query + SCSS (`apps/admin/`)
  - Backend API: NestJS + TypeScript (strict) + PostgreSQL + Prisma + Swagger (`apps/api/`)
  - Infrastructure: Docker, Docker Compose, S3-compatible storage (`infrastructure/`)

## Current Repository State (Phase 0 Baseline)
- Currently contains an initial single-file Flutter UI prototype at the repo root (`lib/main.dart`, `pubspec.yaml`, `README.md`).
- **Do not delete or overwrite existing prototype files** until Phase 1 migration is approved by the user.

## Multi-Agent Team Structure
Portable agent definitions live in `.agent/agents/`, workflows in `.agent/workflows/`, and engineering rules in `.agent/rules/`.

> Note on Execution: In Antigravity, `.agent/agents/*.md` serve as standardized role charters and prompts for `define_subagent` / `invoke_subagent` delegation; they do not spawn autonomously unless explicitly invoked by the coordinator.

| ID | Agent File | Role | Primary Ownership |
|---|---|---|---|
| 00 | `.agent/agents/orchestrator.md` | Project Orchestrator | Roadmap, task assignment, conflict resolution |
| 01 | `.agent/agents/business-analyst.md` | Business Analyst | `docs/REQUIREMENTS.md` |
| 02 | `.agent/agents/solution-architect.md` | Solution Architect | `docs/ARCHITECTURE.md`, API standards |
| 03 | `.agent/agents/ui-ux-designer.md` | UI/UX Designer | `docs/DESIGN_SYSTEM.md` |
| 04 | `.agent/agents/flutter-developer.md` | Flutter Mobile Developer | `apps/mobile/**` |
| 05 | `.agent/agents/backend-developer.md` | Backend Developer | `apps/api/**`, `docs/API_SPECIFICATION.md` |
| 06 | `.agent/agents/admin-developer.md` | Admin Dashboard Developer | `apps/admin/**` |
| 07 | `.agent/agents/database-engineer.md` | Database Engineer | `docs/DATABASE.md`, Prisma schema/migrations |
| 08 | `.agent/agents/qa-engineer.md` | QA & Automation Engineer | `docs/TEST_PLAN.md`, automated tests |
| 09 | `.agent/agents/security-engineer.md` | Security Engineer | `docs/SECURITY.md`, security reviews |
| 10 | `.agent/agents/devops-engineer.md` | DevOps Engineer | `infrastructure/**`, `docs/DEPLOYMENT.md`, CI/CD |

## Mandatory Rules & Documentation Map
Always consult the specialized rules in `.agent/rules/` before working in a domain:
- Global rules: `.agent/rules/global-rules.md`
- Backend rules: `.agent/rules/backend-rules.md`
- Frontend rules: `.agent/rules/frontend-rules.md`
- Database rules: `.agent/rules/database-rules.md`
- Testing rules: `.agent/rules/testing-rules.md`
- Security rules: `.agent/rules/security-rules.md`

Core project documentation in `docs/`:
- `docs/REQUIREMENTS.md` — Functional specs, RBAC, state machines, open business decisions
- `docs/ARCHITECTURE.md` — Repo audit, target monorepo, modular monolith design, migration plan
- `docs/DATABASE.md` — PostgreSQL/Prisma ERD, schema, indexes, transaction locks
- `docs/API_SPECIFICATION.md` — REST endpoints, contracts, auth, pagination, error codes
- `docs/DESIGN_SYSTEM.md` — Red/Gold tokens, Vietnamese UX, mobile & admin screen specs
- `docs/DEVELOPMENT_ROADMAP.md` — Phases 0–10, task backlog, dependencies
- `docs/TEST_PLAN.md` — Test strategy & critical business-rule test cases
- `docs/SECURITY.md` — Threat model, anti-fraud controls, upload & PII security
- `docs/DEPLOYMENT.md` — Docker, backups, monitoring, Android/iOS store release
- `docs/CHANGELOG.md` — Versioned engineering log

## Critical Non-Negotiable Rules
1. **No client-side trust for payments**: Uploading a receipt NEVER activates a stall; only `SUPER_ADMIN` confirmation inside an atomic DB transaction activates/extends a stall and logs an immutable `AuditLog`.
2. **Backend-enforced limits**: 1 stall/vendor, max 100 products/stall, initial 100-stall cap, DB-backed integer VND pricing.
3. **Scope & Approved Additions**: Online checkout gateway, delivery driver dispatch (12k/trip), commissions, auto-bank sync, and external SMS/FCM remain deferred; **In-app real-time chat, in-chat order recording, seller mini-CRM, Push-to-Top marketing packages, dynamic Admin support/bank settings, and direct seller stall creation** are approved per user specification (`phan_tich_chi_tiet_tinh_nang_app_quan_ly_sap.txt`).
4. **Definition of Done**: No feature is complete without backend validation, RBAC/ownership verification, error handling, tests passing after final edit, security check (where sensitive), and doc updates.
