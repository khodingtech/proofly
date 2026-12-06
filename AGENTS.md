<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

## Current status

_Last audited: 2026-12-06 (read-only audit; no code or config changed)._

- Build, typecheck, tests and DB validation pass: `npm run build` ✅, `npx tsc --noEmit` ✅, `npm test` 53/53 ✅, `npm run db:validate` 34/34 ✅. `npm run lint` ❌ — there is no `lint` script and no ESLint config.
- Dev server boots on http://localhost:3000; 10 routes render at 360 px with no horizontal overflow and no console errors.
- Slices (reconstructed from README.md — AGENTS.md itself defines none): reviews, product pages, discount codes, moderation actions, Trust Score, evidence, anti-manipulation and security/RLS are verified; Supabase magic-link auth and the intelligence-centre actions (evidence/investigations/appeals/score audit) are built but not exercised end-to-end.
- Top risks: `campaigns` is publicly readable including `budget_cents` (`supabase/migrations/0003_rls.sql:239`); image optimisation is disabled (`next.config.ts:42`); raw DB errors reach moderators (`src/lib/db-supabase.ts:1457`); missing Supabase env vars silently fall back to demo/moderator mode (`src/lib/config.ts:7`).
- Next step: harden the Security & RLS slice — restrict campaign reads, map RPC errors to safe messages, and add a lint gate.
