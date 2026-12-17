# BACKEND RULES (NestJS / TypeScript / Prisma)

## 1. Architecture & Language
- **Framework**: NestJS modular monolith in `apps/api/` (avoid premature microservices).
- **TypeScript**: Strict mode enabled (`"strict": true`, no `any` escapes without justification).
- **Module Boundaries**: Modules communicate through exported NestJS services or domain events, never by reaching into another module's internal repositories directly unless via shared Prisma service with explicit domain ownership.

## 2. Input Validation & API Contracts
- Validate all incoming request bodies, query params, and route params using `class-validator` / `class-transformer` DTOs with global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })`.
- Document every controller and DTO with `@nestjs/swagger` decorators so OpenAPI matches `docs/API_SPECIFICATION.md`.
- Always paginate list endpoints (`page`, `limit` with enforced max `limit`, e.g., `50` or `100`).

## 3. Business Invariants (Backend Is Source of Truth)
- Enforce **1 stall per vendor** at both service and DB constraint levels.
- Enforce **max 100 products per stall** inside a transaction on product creation.
- Enforce **configurable initial 100-stall capacity** (only counting non-cancelled/active/pending slots per defined business rule).
- Read rental package prices from the `rental_packages` table as integer VND; never hardcode prices in business logic.
- Public marketplace queries MUST strictly filter `stall.status = 'ACTIVE'` and `product.availability != 'HIDDEN'`.

## 4. Payments, Subscriptions & Scheduling
- Manual bank transfer orders must generate a unique `transfer_code`.
- Payment confirmation and rejection are `SUPER_ADMIN`-only operations executed inside `prisma.$transaction(...)` with row-level locking or atomic conditional status transition (`status IN ('PENDING', 'SUBMITTED')`) to prevent duplicate confirmation.
- Every admin mutation (payment confirm/reject, verification approve/reject, stall suspend/reactivate, package price update) MUST write an immutable `AuditLog` record inside the same transaction where possible.
- Scheduled expiration & reminder jobs MUST be **idempotent** and safe under retries or overlapping ticks.

## 5. Logging & Error Handling
- Use structured JSON logging (Pino/Winston) with correlation/request IDs; never log passwords, tokens, bank secrets, or full PII documents.
- Return consistent error envelopes without leaking stack traces in production.
