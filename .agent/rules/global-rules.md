# GLOBAL ENGINEERING & PRODUCT RULES — CHỢ VINHOMES

## 1. Brand & Legal Independence
- **CHỢ VINHOMES** is an independent residential marketplace platform.
- Never represent the application as an official Vinhomes product or include unauthorized third-party trademarks, logos, or assets.
- All brand name, tagline, contact info, and theme colors (`#C91D22` primary red, `#FFD34E` secondary gold) must be configurable via environment/theme configuration.

## 2. Localization, Money & Time
- Default UI language: **Vietnamese (`vi-VN`)**.
- Currency: **VND**, stored everywhere in backend and DB as **integers** (never floats/decimals for VND).
- Timestamps: stored as **UTC** in PostgreSQL and API payloads (ISO 8601), converted to **`Asia/Ho_Chi_Minh`** (`UTC+7`) in Mobile and Admin UIs.

## 3. Repository & Prototype Protection
- Inspect existing files before modifying or deleting anything.
- Do not delete or overwrite the existing Flutter prototype (`lib/main.dart`, `pubspec.yaml`, `README.md`) without explicit Phase 1 migration approval.
- Keep all source code, docs, tests, and infra configs cleanly inside the project repository.

## 4. Scope Discipline
- Initial MVP includes: resident verification, 1 stall per vendor, up to 100 products per stall, 100-stall initial capacity, manual bank transfer rental packages, subscription expiration/renewal scheduler, in-app notifications, public discovery/search/vendor contact, and Admin Dashboard.
- **Strictly excluded unless explicitly approved**: online checkout, order processing, delivery management, commissions, automatic bank webhook integration, and live in-app chat.

## 5. Multi-Agent Ownership & Definition of Done
- Follow `.agent/workflows/feature-development.md` for all feature work.
- Every change must link to a requirement in `docs/REQUIREMENTS.md`, preserve existing working behavior, include tests, and pass security review when touching auth/RBAC/payments/uploads.
- Never mark mocked, stubbed, or untested code as production-ready.
- Never commit secrets; maintain `.env.example` for every configurable environment variable.
