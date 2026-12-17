# FRONTEND RULES (Flutter Mobile & React Admin Dashboard)

## 1. Shared UI Principles
- Keep business logic, price authority, subscription math, and permission decisions out of UI components.
- Format all VND prices as integer currency (e.g., `250.000 ₫`) and convert all UTC ISO timestamps from API to `Asia/Ho_Chi_Minh`.
- Provide explicit UI states for **Loading**, **Empty**, **Error** (with retry), and domain states (`PENDING_PAYMENT`, `PENDING_APPROVAL`, `EXPIRING`, `EXPIRED`, `SUSPENDED`).
- Maintain configurable branding constants (Primary `#C91D22`, Secondary `#FFD34E`) without hardcoding third-party trademarks.

## 2. Flutter Mobile Rules (`apps/mobile/`)
- **Architecture**: Feature-first folders (`lib/core/`, `lib/features/<feature>/{data,domain,presentation}/`) using Repository pattern.
- **State Management**: Riverpod (`AsyncNotifier` / `Notifier` with immutable state classes).
- **Networking**: Dio with base URL from `--dart-define` / environment config, auth interceptor, and token refresh lock/queue.
- **Security**: Store JWT access/refresh tokens only in `flutter_secure_storage` (never `SharedPreferences`). Never embed admin credentials or bank secret keys.
- **Material 3**: Follow `docs/DESIGN_SYSTEM.md` tokens; avoid monolithic `main.dart` files.
- **Vietnamese First**: All user-facing labels, validation errors, and dialogs in natural Vietnamese.

## 3. React Admin Dashboard Rules (`apps/admin/`)
- **Stack**: React, TypeScript strict mode, Vite, Ant Design, TanStack Query, React Router, SCSS.
- **Role Guarding**: Gate routes and navigation to `SUPER_ADMIN`; still rely on backend RBAC as source of truth.
- **Safe Admin Actions**: Destructive or financial actions (Confirm Payment, Reject Payment, Suspend Stall, Reject Verification) require explicit confirmation modals, clear payment reference comparison, and audit-ready reason inputs where required.
- **Data Fetching**: Use TanStack Query with typed API clients and invalidate related queries (`payments`, `stalls`, `reports`, `auditLogs`) after mutations.
- **Styling**: Use SCSS modules / structured SCSS partials aligned with `docs/DESIGN_SYSTEM.md` tokens; no inline magic colors scattered across components.
