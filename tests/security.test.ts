import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const migration = readFileSync(
  join(root, "supabase", "migrations", "0005_trust_intelligence.sql"),
  "utf8",
);
const actions = readFileSync(join(root, "src", "app", "actions.ts"), "utf8");
const hardening = readFileSync(
  join(root, "supabase", "migrations", "0006_phase3_hardening.sql"),
  "utf8",
);
const evidenceRules = readFileSync(
  join(root, "src", "lib", "evidence.ts"),
  "utf8",
);
const supabaseAdapter = readFileSync(
  join(root, "src", "lib", "db-supabase.ts"),
  "utf8",
);
const nextConfig = readFileSync(join(root, "next.config.ts"), "utf8");

function functionBody(name: string) {
  const start = migration.indexOf(`create or replace function public.${name}`);
  assert.ok(start >= 0, `${name} exists`);
  const end = migration.indexOf("$$;", start);
  assert.ok(end > start, `${name} is terminated`);
  return migration.slice(start, end);
}

test("every new Phase 2 table has row level security enabled", () => {
  const tables = [
    "evidence_records",
    "evidence_audit",
    "investigations",
    "risk_signals",
    "investigation_notes",
    "appeals",
    "score_snapshots",
    "score_adjustments",
  ];
  for (const table of tables) {
    assert.match(
      migration,
      new RegExp(`alter table public\\.${table} enable row level security;`),
      `${table} RLS`,
    );
  }
});

test("evidence is owner-and-moderator only, never public", () => {
  assert.match(migration, /create policy "evidence owner or moderator read"/);
  assert.match(
    migration,
    /user_id = auth\.uid\(\) or public\.is_moderator\(auth\.uid\(\)\)/,
  );
  assert.doesNotMatch(
    migration,
    /create policy "[^"]*evidence[^"]*"[\s\S]{0,200}for select[\s\S]{0,200}using \(true\)/i,
  );
  assert.match(migration, /'evidence-private',[\s\S]{0,80}false,/);
  assert.match(migration, /bucket_id = 'evidence-private'/);
  assert.match(migration, /\(storage\.foldername\(name\)\)\[1\] = auth\.uid\(\)::text/);
});

test("clients cannot forge evidence status or write scores directly", () => {
  assert.match(migration, /revoke insert, update on public\.evidence_records from authenticated;/);
  assert.match(migration, /revoke insert, update, delete on public\.score_adjustments from authenticated;/);
  assert.match(migration, /revoke insert, update, delete on public\.score_snapshots from authenticated;/);
  assert.match(migration, /new\.status := 'submitted';/);
  assert.match(migration, /new\.verification_source := 'self_reported';/);
  assert.match(migration, /revoke update on public\.profiles from authenticated;/);
});

test("privileged RPCs check the moderator role server-side", () => {
  for (const name of [
    "review_evidence",
    "update_investigation",
    "resolve_appeal",
    "adjust_trust_score",
    "run_manipulation_scan",
  ]) {
    const body = functionBody(name);
    assert.match(
      body,
      /if not public\.is_moderator\(auth\.uid\(\)\) then\s+raise exception 'Not authorised';/,
      `${name} must verify moderator role`,
    );
  }
});

test("appeals can only be submitted by the investigated account", () => {
  const body = functionBody("submit_appeal");
  assert.match(body, /if v_subject <> auth\.uid\(\) then\s+raise exception 'Not authorised';/);
  assert.match(body, /char_length\(coalesce\(btrim\(p_message\), ''\)\) < 20/);
});

test("manual score adjustments enforce the cap and a reason", () => {
  const body = functionBody("adjust_trust_score");
  assert.match(body, /abs\(p_points\) > 10/);
  assert.match(body, /v_existing \+ p_points > 10 or v_existing \+ p_points < -10/);
  assert.match(body, /char_length\(coalesce\(btrim\(p_reason\), ''\)\) < 8/);
  assert.match(body, /insert into public\.audit_events/);
});

test("the manipulation scan covers every required signal type", () => {
  const body = functionBody("run_manipulation_scan");
  for (const type of [
    "unusual_frequency",
    "duplicate_content",
    "coordinated_voting",
    "repeated_promotion",
  ]) {
    assert.match(body, new RegExp(`'${type}'`), `${type} scan`);
  }
  assert.match(migration, /'related_accounts', 'coordinated_voting'/);
  assert.match(migration, /'duplicate_content', 'suspicious_interactions'/);
});

test("server actions require a moderator session before privileged writes", () => {
  for (const action of [
    "reviewEvidenceAction",
    "updateInvestigationAction",
    "resolveAppealAction",
    "adjustScoreAction",
    "runManipulationScanAction",
  ]) {
    const start = actions.indexOf(`export async function ${action}`);
    assert.ok(start >= 0, `${action} exists`);
    const next = actions.indexOf("export async function", start + 10);
    const body = actions.slice(start, next === -1 ? undefined : next);
    assert.match(
      body,
      /!db\.canModerate\(profile\)/,
      `${action} must check canModerate`,
    );
  }
});

test("no service-role credential is referenced by application code", () => {
  for (const file of ["src/lib/db.ts", "src/lib/db-supabase.ts", "src/app/actions.ts"]) {
    const source = readFileSync(join(root, file), "utf8");
    assert.doesNotMatch(source, /SERVICE_ROLE|service_role/i, file);
  }
});

test("Phase 3 hardening closes direct appeal inserts", () => {
  assert.match(hardening, /drop policy if exists "appeals own insert" on public\.appeals;/);
  assert.match(
    hardening,
    /revoke insert, update, delete on public\.appeals from authenticated;/,
  );
  assert.match(hardening, /appeals_one_open_idx/);
  assert.match(hardening, /where status = 'open';/);
});

test("Phase 3 hardening makes the exceptional tier consistent", () => {
  assert.match(
    hardening,
    /author_tier in \('trusted', 'verified', 'exceptional'\) then 'published'/,
  );
  assert.match(
    hardening,
    /p\.tier in \('contributor', 'trusted', 'verified', 'exceptional'\)/,
  );
});

test("score and appeal RPCs serialise concurrent requests", () => {
  assert.match(hardening, /pg_advisory_xact_lock\(hashtextextended\('score_adjustment:'/);
  assert.match(hardening, /pg_advisory_xact_lock\(hashtextextended\('appeal:'/);
});

test("evidence uploads are validated by size, declared type and magic bytes", () => {
  assert.match(evidenceRules, /EVIDENCE_MAX_BYTES = 20 \* 1024 \* 1024/);
  assert.match(evidenceRules, /sniffEvidenceMime/);
  assert.match(actions, /validateEvidenceFile\(file\)/);
  assert.match(supabaseAdapter, /validateEvidenceFile\(input\.file\)/);
  assert.match(supabaseAdapter, /contentType: check\.mime/);
  assert.doesNotMatch(supabaseAdapter, /contentType: input\.file\.type/);
});

test("mutating server actions are rate limited", () => {
  for (const action of [
    "review",
    "reaction",
    "comment",
    "code",
    "vote",
    "report",
    "evidence",
    "appeal",
    "moderation",
    "signIn",
  ]) {
    assert.match(
      actions,
      new RegExp(`rateLimitMessage\\("${action}"`),
      `${action} rate limit`,
    );
  }
});

test("security headers and the upload body limit are configured", () => {
  for (const header of [
    "X-Content-Type-Options",
    "X-Frame-Options",
    "Referrer-Policy",
    "Permissions-Policy",
    "Strict-Transport-Security",
    "Content-Security-Policy",
  ]) {
    assert.match(nextConfig, new RegExp(header), header);
  }
  assert.match(nextConfig, /bodySizeLimit: "25mb"/);
  assert.match(nextConfig, /poweredByHeader: false/);
});

test("user-facing database errors are not echoed back", () => {
  assert.doesNotMatch(supabaseAdapter, /return \{ error: error\?\.message/);
  assert.doesNotMatch(supabaseAdapter, /throw new Error\(error\.message\)/);
  assert.match(actions, /logServerError\("auth\.signInWithOtp"/);
});
