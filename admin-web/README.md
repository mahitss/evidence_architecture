# Case Files Admin Console (`admin-web/`)

Internal desktop-first React + TypeScript + Tailwind 4 SPA for authoring dossiers, uploading and validating primary evidence, recording immutable external-counsel legal reviews, publishing/retracting cases, and triaging reader correction requests.

> **Architecture Reference:** `ADR-006` (React + Vite + Tailwind SPA), `docs/09-api/openapi.yaml`, `docs/10-security/SECURITY_ARCHITECTURE.md`.
> This application is intentionally **not** a PWA and requires admin Bearer JWT authentication (`POST /api/v1/admin/login`).

## Key Guardrails Implemented

- **Session Security:** JWT tokens are stored strictly in React memory state and `sessionStorage` — **never `localStorage`**. An explicit session-expiry warning banner appears `< 5 min` before expiration with a manual password re-authentication modal (no silent refresh). Non-HTTPS origins show a persistent development warning banner.
- **Idempotency-Key Enforcement:** Every `POST`/`PUT`/`DELETE` request automatically attaches a UUID `Idempotency-Key` header (reused across transient retries / double-submit guards), retries HTTP `503` up to 3 times with exponential backoff, and surfaces HTTP `409 IDEMPOTENCY_CONFLICT` cleanly.
- **Client-Side Q5 & Provenance Blocker (`Q5Validator.ts`):** Mirrors `backend-go/internal/handlers/admin_evidence_write.go` verbatim and blocks prohibited uploads (e.g., `third_party_exhibit` + `PUBLIC_DOMAIN`, `RECREATED` claiming Tier 3+, missing `licensing_record_id`, missing `recreation_source_ids`/`recreation_author_note`) **before** sending any network request.
- **Legal Review & Publish Gate (`PublishGate.tsx`):** Enforces all 4 preconditions (Basics complete, Evidence uploaded & all `COMPLETED`, Timeline `>= 1` event, `APPROVED` legal review with `prohibited_checklist_passed = true`) and surfaces PostgreSQL trigger `422` rejections verbatim.

## Quick Start

```bash
cp .env.example .env.local
npm install
npm run dev
# Serves on http://127.0.0.1:5174
```

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` | Start local Vite dev server on `127.0.0.1:5174` |
| `npm run typecheck` | Run strict TypeScript check (`tsc --noEmit`) |
| `npm test` | Run Vitest + React Testing Library + MSW + `axe-core` suite |
| `npm run build` | Type-check and build production bundle to `dist/` |
| `npm run preview` | Preview built bundle on `127.0.0.1:4174` |
