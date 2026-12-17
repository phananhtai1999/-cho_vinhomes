# WORKFLOW: BUG FIXING

## Purpose
Diagnose, fix, test, and prevent regressions for bugs without breaking existing invariants.

## Steps
1. **Triage (`00`, `08`)**:
   - Reproduce the issue with exact steps, role, environment, and expected vs actual behavior.
   - Classify severity (`P0` financial/security/data-loss, `P1` core workflow broken, `P2` UI/UX or minor edge case).
   - For `P0` issues (payment, RBAC bypass, data exposure), loop in **Security Engineer (`09`)** immediately.
2. **Root Cause Analysis (`05` / `04` / `06` / `07`)**:
   - Inspect existing source code and logs first; never guess blindly.
   - Identify whether the bug is a requirement gap, data integrity issue, concurrency issue, or UI state bug.
3. **Regression Test First (`08` + owning developer)**:
   - Write a failing test reproducing the exact bug whenever feasible.
4. **Fix & Verify**:
   - Apply minimal, clean fix respecting module boundaries and transaction safety.
   - Run the full relevant test suite and verify the regression test passes after the final edit.
5. **Document (`00`)**:
   - Update `docs/CHANGELOG.md` and `docs/TEST_PLAN.md` if a new edge case was discovered.
