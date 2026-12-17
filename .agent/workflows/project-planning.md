# WORKFLOW: PROJECT PLANNING

## Purpose
Break down a phase or major business epic into an executable, conflict-free implementation plan before any code is written.

## Trigger
- Starting a new phase from `docs/DEVELOPMENT_ROADMAP.md`.
- Adding or changing a major business capability.

## Participating Agents
1. **Orchestrator (`00`)** — Leads planning and owns final task breakdown.
2. **Business Analyst (`01`)** — Verifies requirements, acceptance criteria, and open questions.
3. **Solution Architect (`02`)** — Defines module boundaries, API contracts, and technical risks.
4. **Database Engineer (`07`)** — Assesses schema/migration impact.
5. **Security Engineer (`09`)** — Flags security controls needed upfront.

## Steps
1. **Requirement Check (`01`)**: Confirm relevant sections in `docs/REQUIREMENTS.md`. If business rules are missing or ambiguous, stop and log them in Open Decisions for user confirmation.
2. **Impact Analysis (`02`, `07`, `09`)**: Identify affected modules (`api`, `admin`, `mobile`), schema changes, API endpoints, and security requirements.
3. **Task Decomposition (`00`)**: Create atomic tasks with:
   - Task ID & Phase reference
   - Single owning agent
   - Explicit file ownership / lock list
   - Upstream dependencies
   - Acceptance criteria & test expectations
4. **Roadmap Update (`00`)**: Record tasks and dependencies in `docs/DEVELOPMENT_ROADMAP.md`.
5. **Approval Gate**: Obtain user approval for major architectural shifts or unresolved business decisions before Phase 1+ execution.
