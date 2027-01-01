<p align="center">
  <img src="Proofly_Logo_Kit/png/proofly-icon-512.png" width="144" alt="Official Proofly green mark">
</p>

<h1 align="center">Proofly</h1>

<p align="center">
  <strong>Know if it works. Know if it's legit.</strong><br>
  Khoding Technologies · South Africa
</p>

<p align="center">
  <a href="#what-is-in-this-build"><img src="https://img.shields.io/badge/Version-0.1.0-01b403?style=flat-square" alt="Version: 0.1.0"></a>
  <a href="#limitations"><img src="https://img.shields.io/badge/Stage-MVP-3b8c42?style=flat-square" alt="Stage: MVP"></a>
  <a href="#supabase-mode"><img src="https://img.shields.io/badge/Stack-Next.js%20%2B%20Supabase-3178c6?style=flat-square" alt="Stack: Next.js + Supabase"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Proprietary-555555?style=flat-square" alt="License: Proprietary"></a>
</p>

<p align="center">
  <a href="#quick-start-demo-mode"><strong>Try the demo</strong></a> ·
  <a href="#what-is-in-this-build">Features</a> ·
  <a href="#trust-intelligence-engine">Trust engine</a> ·
  <a href="#tests">Tests</a> ·
  <a href="LICENSE">License</a>
</p>

Proofly is an evidence-first product review and discount-code community for South African online shoppers. It began as a working MVP and now includes the **Phase 2 Trust Intelligence & Verification Engine**: real evidence verification, anti-manipulation investigations, explainable scoring, upgraded tiers and a moderator intelligence centre.

The principle behind every screen is simple: **money never changes a rating.** Affiliate and sponsored content is labelled, ranking is driven by reviewer trust and evidence, and shops cannot buy placement.

**Status:** Development MVP (package version 0.1.0); live production validation is not established.
**License:** [Proprietary — all rights reserved](LICENSE). Third-party components retain their own license terms.

---

## What is in this build

### Phase 1 — community and reviews

- Email magic-link accounts (Supabase Auth) with a demo mode that needs no backend.
- Structured reviews: rating, outcome (Worked / Partly / Didn't work / Looks fake), title, experience, duration used, price paid, delivery days and condition, product link, photo/video links, and affiliate disclosure.
- Browse and filter reviews by search, shop, category, outcome and sort order.
- Review detail pages with media, evidence facts, reactions, reporting, comments, product codes and author trust context.
- Product pages with the outcome split, average rating, evidence count, reviews and codes.
- Discount-code board with copy-to-clipboard, Worked / Didn't work votes, expiry states, sponsored labels and contributor-gated posting.
- Moderation queue: pending reviews, reports, approve/remove, resolve/dismiss, audit trail.
- POPIA-minded defaults and a responsive, mobile-first brand UI.

### Phase 2 — Trust Intelligence & Verification

- **Five-dimension Trust Score (0–100)** with documented, configurable weights.
- **Provisional scoring for new accounts.** Missing data is pulled toward a neutral midpoint, never treated as dishonesty.
- **Evidence verification lifecycle** for receipts, order confirmations, delivery confirmations, transaction references, product photos, service documents and other evidence.
- **Private evidence storage** with owner/moderator-only access. Receipts are never exposed on public pages.
- **Anti-manipulation detection** for related accounts, coordinated voting, unusual frequency, duplicate content, suspicious interactions and repeated promotion.
- **Investigation records and appeals.** Risk indicators open an investigation; they never ban, remove content or lower a score automatically.
- **Explainable dashboard**: overall score, five dimensions, confidence, history, positive/negative adjustments, verification progress, tier requirements, recommendations and next-tier guidance.
- **Five tiers** tied to real activity, evidence quality, standing and minimum participation.
- **Moderator intelligence centre**: suspicious activity queue, evidence queue, investigations, account behaviour history, appeals, score-adjustment audit and moderator action history.
- **Server-side score calculation** in both demo and Supabase modes, with RLS, protected columns and audit rows.

---

## Quick start (demo mode)

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). With no Supabase environment variables, the app runs on a seeded in-memory store and is signed in as **Lerato Mokoena** (`u1`), a community moderator on the Contributor tier. That unlocks every flow, including the intelligence centre, without a login.

The demo store is mutable in memory. Posts, votes, evidence and moderation actions survive page navigation but reset when the dev server restarts.

Useful demo stops:

| Page | What to try |
| --- | --- |
| `/` | Search, trust explanation, independence rule |
| `/reviews` | Filter by shop, category and outcome |
| `/reviews/r1` | Reaction, report, comment, product codes |
| `/reviews/new` | Post a review end to end |
| `/codes` | Copy a code, vote it, add a code |
| `/products/minoxidil-5-percent-hair-regrowth` | Outcome split and product page |
| `/dashboard` | Five-dimension score, evidence vault, history, appeals |
| `/moderation` | Alerts, evidence queue, investigations, account behaviour, appeals, score audit |
| `/login` | Demo sign-in state and auth explanation |

Scripts:

```bash
npm run dev        # Next.js dev server
npm run build      # production build
npm run typecheck  # tsc --noEmit
npm test           # compile and run the trust, integrity, store and security tests
npm run seed       # seed the Supabase reference catalogue (needs SUPABASE_DB_URL)
```

---

## Supabase mode

The production path uses Supabase for Postgres, Auth and Storage. The app switches automatically when both public env vars are present.

### 1. Create the project

Create a project at [supabase.com](https://supabase.com), then copy `.env.example` to `.env.local` and fill in:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon-key>
NEXT_PUBLIC_SITE_URL=http://localhost:3000
# Server-only, for npm run seed. Never commit this.
SUPABASE_DB_URL=postgresql://postgres:<password>@db.<project-ref>.supabase.co:5432/postgres
```

Never expose a service-role key to the browser. The app only uses the anon key plus RLS; privileged writes go through validated server actions and `security definer` RPCs.

### 2. Apply the schema

Run the migrations in order, either with the Supabase CLI or by pasting each file into the SQL editor:

```bash
supabase db push
```

or:

1. `supabase/migrations/0001_schema.sql` — tables, constraints, indexes, profile trigger
2. `supabase/migrations/0002_trust_score.sql` — Trust Score function and triggers
3. `supabase/migrations/0003_rls.sql` — row-level security policies
4. `supabase/migrations/0004_moderation.sql` — moderation RPCs and the public `review-media` bucket
5. `supabase/migrations/0005_trust_intelligence.sql` — evidence, investigations, appeals, score history/adjustments, private `evidence-private` bucket, Phase 2 RPCs and the five-dimension score

`0005` also widens the tier check to include `exceptional` and replaces `recalculate_trust_score()` with the five-dimension version.

### 3. Seed the catalogue

```bash
npm run seed
```

This inserts the shops, brands, products and starter codes from `supabase/seed.sql`. It does not create users or reviews — those come through the app so ownership, RLS and the moderation path are exercised for real.

If you use the Supabase CLI, `supabase db reset` applies the migrations and `supabase/seed.sql` together.

### 4. Configure Auth

In **Authentication → URL configuration**, set:

- Site URL: `http://localhost:3000` (and your production domain later)
- Redirect URLs: `http://localhost:3000/auth/callback`

The app uses magic links (`signInWithOtp`) and exchanges the code at `/auth/callback`. Email delivery uses Supabase's built-in SMTP in development; configure a provider (Resend, Postmark, SES) before launch.

### 5. Make yourself a moderator

New accounts are ordinary users. In the SQL editor:

```sql
update public.profiles
set role = 'moderator'
where id = (select id from auth.users where email = 'you@example.com');
```

Only moderators and admins can open `/moderation`, verify evidence, change investigations, resolve appeals or adjust scores. The Trust Score, tier, role and `human_approved` fields are revoked from client updates at the column level.

### 6. Storage

- `review-media` is a public bucket for review photos and videos (50 MB limit, owner-scoped writes).
- `evidence-private` is a **private** bucket for receipts and other purchase proof (20 MB limit, JPEG/PNG/WebP/PDF). Owners can upload and read only inside their own `<user-id>/...` folder; moderators can read for verification. There is no public read policy.

---

## Trust Intelligence Engine

Implemented in `src/lib/trust.ts` and mirrored in SQL by `public.recalculate_trust_score()` in `0005_trust_intelligence.sql`.

```text
score = 0.20·Identity + 0.25·Evidence + 0.20·Reliability + 0.20·Community + 0.15·Compliance
```

| Dimension | Weight | What it looks at |
| --- | --- | --- |
| Identity Integrity | 20% | Account age, human check, profile completeness |
| Evidence Strength | 25% | Share of reviews with evidence, verification quality, evidence variety |
| Review Reliability | 20% | Review depth, rating spread, believable cadence |
| Community Integrity | 20% | Helpful vs suspicious signal, distinct voters, reciprocity health |
| Platform Compliance | 15% | Link disclosure, evidence acceptance, confirmed violations |

Rules that keep the score honest:

- **Missing data never means dishonesty.** Low-confidence accounts are marked `provisional` (or `insufficient_data` with no activity), and the raw score is blended toward the neutral midpoint of 50.
- **Risk indicators do not lower the score.** Only confirmed violations and moderator adjustments do. Investigations are internal context.
- **Manual adjustments are capped at ±10 total**, require a reason of at least 8 characters, and always write an audit row with before/after scores.
- **Repeated or artificial engagement is handled by investigation**, not by letting vote volume inflate a score. Confidence is capped by activity breadth, and the anti-manipulation engine surfaces rings for human review.

### Tiers

| Tier | Label | Requirements |
| --- | --- | --- |
| `new` | Newcomer | Default; score is provisional until there is enough activity |
| `contributor` | Contributor | Score 30+, 3+ approved reviews, account 7+ days old |
| `trusted` | Trusted Contributor | Score 55+, 6+ reviews, 30+ days, 1+ verified evidence item |
| `verified` | Verified Contributor | Score 75+, 10+ reviews, 60+ days, 3+ verified evidence items, human check |
| `exceptional` | Exceptional Contributor | Score 90+, 20+ reviews, 180+ days, 8+ verified evidence items, human check, no confirmed violations |

Tiers cannot be bought. They are derived from activity, evidence and standing, and the dashboard lists the exact unmet requirements for the next tier.

---

## Evidence verification

Evidence categories: receipt, order confirmation, delivery confirmation, transaction reference, product photo, service document, other.

Lifecycle:

```text
Submitted → Under review → Verified
                         ↘ Rejected
                         ↘ Requires additional information
```

Every evidence record carries an ID, owner, review, category, timestamp, status, verification source and an append-only audit history. Public review pages never render the private reference or file path; the moderator queue shows a masked reference and a clear label.

Verification sources:

- **Moderator check** — a named moderator compared the evidence with the review.
- **Self-reported** — supplied by the reviewer, not independently verified.
- **Provider interface** — reserved integration point. **No external provider is connected in this build and no results are fabricated.**
- **Automated check** — a local consistency check, not independent purchase verification.

Rejecting evidence is not, by itself, a dishonesty finding and does not automatically penalise the reviewer.

---

## Anti-manipulation and investigations

`src/lib/integrity.ts` detects:

- Related accounts (joined close together and reviewed the same product)
- Coordinated voting (several reactions on one review inside an hour)
- Unusual frequency (a burst of reviews in a 24-hour window)
- Duplicate or near-duplicate review text across accounts
- Suspicious reciprocal interactions
- Repeated promotion (the same link domain or code across several reviews)

Risk levels are **LOW / MEDIUM / HIGH / CRITICAL**, derived from accumulated signal weight. A signal is an indicator, not proof. Every event creates or refreshes an internal investigation; there are no automatic bans, removals or permanent penalties.

Investigations support notes, status (`open`, `reviewing`, `resolved`, `dismissed`), outcomes and appeals. The intelligence centre includes a **Run detection scan** button. In Supabase mode it calls the moderator-only `run_manipulation_scan` RPC; in demo mode it re-runs the local detector. It never changes a score or removes content. The SQL scan covers frequency, duplicate text, coordinated voting, related accounts, reciprocal interactions and repeated promotion. `record_risk_signal` is an internal helper and is not executable by clients.

---

## Moderator intelligence centre

`/moderation` is organised into six sections:

1. **Overview** — manipulation alerts, pending reviews, open reports, action history and moderator principles.
2. **Evidence queue** — masked private references, audit history and verify / needs-info / reject actions.
3. **Investigations** — signals, notes, status changes, outcomes and linked appeals.
4. **Account behaviour** — score, reviews, evidence, reactions, codes, open investigations and recent review history per account.
5. **Appeals** — uphold, overturn or request more information; every response is logged.
6. **Score audit** — manual adjustment form (capped at ±10) and the before/after audit log.

Every privileged server action checks `canModerate()` before writing, and every SQL RPC re-checks `is_moderator(auth.uid())`. No client can write scores, evidence statuses, investigations or adjustments directly.

---

## Project structure

```text
src/
  app/
    page.tsx                  Home: search, trust explainer, independence rule
    reviews/                  Browse, detail, new review
    products/[slug]/          Product page with outcome split and codes
    codes/                    Code board
    dashboard/                Five-dimension score, evidence vault, appeals, history
    moderation/               Moderator intelligence centre
    login/                    Magic-link sign-in with official brand asset
    auth/callback/            Supabase auth code exchange
    actions.ts                Server actions + zod validation + permission checks
  components/                 UI: cards, trust/risk badges, forms, icons, logo
  lib/
    types.ts                  Domain types, including Phase 2
    trust.ts                  Five-dimension Trust Intelligence engine
    integrity.ts              Evidence metadata, masking, risk detection
    store.ts                  In-memory demo store + Phase 2 mutations
    db.ts                     Demo/Supabase façade
    db-supabase.ts            Supabase adapter (RLS + RPCs + private upload)
    supabase/server.ts        Cookie-based server client
    config.ts                 Environment flags
    format.ts                 Dates, outcomes, helpers
seed/demo-data.json           Demo content
supabase/
  migrations/                 0001–0005 schema, score, RLS, moderation, intelligence
  seed.sql                    Reference catalogue
scripts/seed.mjs              Seeds the Supabase catalogue over Postgres
scripts/run-tests.mjs         Compiles and runs the test suite
tests/                        Trust, integrity, demo-store and security tests
```

Pages are dynamic because the demo store is mutable at runtime.

---

## Tests

```bash
npm test
```

The suite compiles the relevant TypeScript to `.test-dist` and runs Node's built-in test runner. It covers:

- Five-dimension weights and tier gates
- New-user / insufficient-data scoring and provisional blending
- Evidence verification raising a score and rejected evidence not implying dishonesty
- Manual adjustment caps
- Risk investigations not changing the public score
- Duplicate content, coordinated voting, frequency, related accounts and repeated promotion detection
- Evidence submission ownership, status transitions and audit history
- Appeal ownership and duplicate-appeal protection
- Moderator-only permissions, score adjustment caps and investigation audit logging
- Static security checks: RLS on every Phase 2 table, private evidence policies, revoked score/evidence writes, moderator checks in every privileged RPC and server action, and no service-role key in application code

Last verified in this build: `npm run typecheck` passes, `npm test` passes 37/37, and `npm run build` completes successfully.

---

## POPIA and trust notes

- Collect the minimum needed for an account and a review.
- Purchase evidence is private: the schema and storage bucket separate it from public review text.
- Disclose affiliate and free-product relationships on every review.
- Publish the independence rule and a plain-language privacy policy before launch.
- Register an Information Officer and document the data-access/deletion process as part of the launch checklist.
- Never let payment, sponsorship or brand relationships change a rating. Sponsored codes and placements are labelled and separated from ranking.

---

## Limitations

- **No external verification provider is connected.** The `provider_interface` source is an explicit integration point, not a working integration. Nothing in the UI claims independent verification that did not happen.
- The demo store is in-memory and resets on restart. Demo evidence uploads record file metadata only; the binary goes to the private Supabase bucket only in Supabase mode.
- The TypeScript detector uses trigram similarity for duplicate text; the SQL scan uses exact normalised text. Both are conservative indicators that require human review.
- RLS and RPC behaviour are covered by static tests and migration review in this environment. Run the migrations against a Supabase project and exercise the policies before launch.
- No payments, ad serving, brand dashboards, catalogue importer or production email templates yet.
- Moderation is human and permissioned; there is no automatic enforcement. That is deliberate.

---

## Before launch

1. Replace demo seed content with real catalogue data and clear editorial policy.
2. Add rate limiting and bot protection on reviews, reactions, comments, reports, evidence and codes.
3. Wire direct media uploads to `review-media` and evidence uploads to `evidence-private`, with image screening and malware scanning.
4. Configure production email and the auth redirect domain.
5. Write the privacy policy, terms and community rules; register the Information Officer.
6. Instrument the moderation SLA, the evidence queue and the manipulation scan schedule.
7. Decide the ad layout (AdSense or direct) and keep it clearly separated from review ranking.

---

Built in South Africa. POPIA-minded. Results vary; nothing here is medical advice.

<!-- KHODING-CORPORATE-FOOTER:BEGIN -->
---

<p align="center">
  <a href="https://github.com/khodingtech"><img src="docs/brand/khoding-technologies.webp" width="320" alt="Khoding Technologies official corporate logo"></a>
</p>

<p align="center">
  <strong>Khoding Technologies</strong><br>
  South Africa
</p>

<p align="center">
  <strong>Contact &amp; enquiries</strong><br>
  <a href="mailto:khodingtechnologies@outlook.com">khodingtechnologies@outlook.com</a><br>
  <a href="tel:+27680813261">Call +27 68 081 3261</a> · <a href="https://wa.me/27680813261">WhatsApp</a><br>
  <a href="https://github.com/khodingtech">@khodingtech on GitHub</a><br>
  <a href="https://github.com/khodingtech?tab=repositories">Product portfolio</a> · <a href="LICENSE">Proprietary — all rights reserved</a>
</p>

<p align="center"><sub>Corporate identity: Khoding Technologies. The project is governed by its linked license; third-party materials retain their respective terms.</sub></p>
<!-- KHODING-CORPORATE-FOOTER:END -->
