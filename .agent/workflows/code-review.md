# WORKFLOW: CODE REVIEW

## Purpose
Ensure every change meets CHỢ VINHOMES engineering quality, security, database safety, and Vietnamese UX standards before merging.

## Reviewers
- **Orchestrator (`00`)** or **Solution Architect (`02`)**: Architecture, modularity, code quality.
- **Database Engineer (`07`)**: Any change touching `prisma/`, transactions, or queries.
- **Security Engineer (`09`)**: Any change touching auth, RBAC, payments, uploads, PII, or admin actions.
- **QA Engineer (`08`)**: Test coverage and verification evidence.

## Review Checklist
1. **Correctness & Scope**: Matches requirement reference; no unapproved scope creep (e.g., checkout/chat).
2. **Backend Authority**: Business limits (100 products/stall, 1 stall/vendor, VND pricing, subscription dates) enforced on backend inside transactions.
3. **Security**:
   - RBAC guard + ownership check present (no IDOR).
   - No secrets, bank credentials, or sensitive PII leaked in responses or client bundles.
   - Upload endpoints validate type/size and use safe keys.
4. **Time & Money**:
   - Financial amounts stored as integer VND.
   - Timestamps stored in UTC and formatted in `Asia/Ho_Chi_Minh` in UI.
5. **Code Quality**:
   - TypeScript strict mode clean; Flutter `dart analyze` clean.
   - No duplicated business logic; business logic kept out of UI widgets/components.
6. **Tests & Docs**:
   - Tests updated and passing *after* final edit.
   - `API_SPECIFICATION.md`, `DATABASE.md`, and `CHANGELOG.md` updated when applicable.
