import { readFileSync } from "node:fs";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";

const root = process.cwd();
const migrationDir = join(root, "supabase", "migrations");
const require = createRequire(import.meta.url);

let passed = 0;
const failures = [];

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS ${name}`);
  } catch (error) {
    failures.push({ name, error });
    console.log(`FAIL ${name}: ${error.message}`);
  }
}

function expectError(promise, pattern) {
  return promise.then(
    () => {
      throw new Error(`Expected an error matching ${pattern}`);
    },
    (error) => {
      assert.match(String(error?.message ?? error), pattern);
    },
  );
}

const db = new PGlite();

async function exec(sql) {
  return db.exec(sql);
}

async function query(sql, params = []) {
  return db.query(sql, params);
}

async function scalar(sql, params = []) {
  const result = await query(sql, params);
  return result.rows[0] ? Object.values(result.rows[0])[0] : null;
}

async function asRole(role, userId, fn) {
  await exec("reset role");
  await query("select set_config('request.jwt.claims', $1, false)", [
    JSON.stringify(userId ? { sub: userId, role } : { role }),
  ]);
  await exec(`set role ${role}`);
  try {
    return await fn();
  } finally {
    await exec("reset role");
    await query("select set_config('request.jwt.claims', '', false)");
  }
}

async function asPostgres(fn) {
  await exec("reset role");
  await query("select set_config('request.jwt.claims', '', false)");
  return fn();
}

async function asPostgresWithClaims(userId, fn) {
  await exec("reset role");
  await query("select set_config('request.jwt.claims', $1, false)", [
    JSON.stringify({ sub: userId, role: "authenticated" }),
  ]);
  try {
    return await fn();
  } finally {
    await query("select set_config('request.jwt.claims', '', false)");
  }
}

const U = {
  owner: "00000000-0000-0000-0000-000000000001",
  other: "00000000-0000-0000-0000-000000000002",
  moderator: "00000000-0000-0000-0000-000000000003",
  admin: "00000000-0000-0000-0000-000000000004",
  newcomer: "00000000-0000-0000-0000-000000000005",
  exceptional: "00000000-0000-0000-0000-000000000006",
  voter1: "00000000-0000-0000-0000-000000000007",
  voter2: "00000000-0000-0000-0000-000000000008",
  voter3: "00000000-0000-0000-0000-000000000009",
  voter4: "00000000-0000-0000-0000-00000000000a",
};

const SHOP = "10000000-0000-0000-0000-000000000001";
const BRAND = "20000000-0000-0000-0000-000000000001";
const P = {
  p1: "30000000-0000-0000-0000-000000000001",
  p2: "30000000-0000-0000-0000-000000000002",
  p3: "30000000-0000-0000-0000-000000000003",
  p4: "30000000-0000-0000-0000-000000000004",
};
const R = {
  r1: "40000000-0000-0000-0000-000000000001",
  r2: "40000000-0000-0000-0000-000000000002",
  r3: "40000000-0000-0000-0000-000000000003",
  other: "40000000-0000-0000-0000-000000000004",
  pending: "40000000-0000-0000-0000-000000000005",
  removed: "40000000-0000-0000-0000-000000000006",
};

function daysAgo(days) {
  return new Date(Date.now() - days * 86400000).toISOString();
}

async function applyMigrations() {
  await exec(`
    create schema if not exists auth;
    create schema if not exists storage;

    create table if not exists auth.users (
      id uuid primary key,
      email text,
      raw_user_meta_data jsonb default '{}'::jsonb
    );

    create or replace function auth.uid()
    returns uuid
    language sql
    stable
    as $$
      select nullif(
        (coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb ->> 'sub'),
        ''
      )::uuid
    $$;

    create or replace function auth.role()
    returns text
    language sql
    stable
    as $$
      select coalesce(
        (coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb ->> 'role'),
        'anon'
      )
    $$;

    create table if not exists storage.buckets (
      id text primary key,
      name text not null,
      public boolean not null default false,
      file_size_limit bigint,
      allowed_mime_types text[]
    );

    create table if not exists storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text not null,
      name text not null,
      owner uuid,
      created_at timestamptz not null default now()
    );
    alter table storage.objects enable row level security;

    create or replace function storage.foldername(name text)
    returns text[]
    language sql
    immutable
    as $$ select string_to_array(name, '/') $$;

    do $$
    begin
      if not exists (select 1 from pg_roles where rolname = 'anon') then
        create role anon nologin;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'authenticated') then
        create role authenticated nologin;
      end if;
      if not exists (select 1 from pg_roles where rolname = 'service_role') then
        create role service_role nologin bypassrls;
      end if;
    end $$;

    grant usage on schema public, auth, storage to anon, authenticated, service_role;
    grant select, insert, update, delete on all tables in schema storage to anon, authenticated, service_role;
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  `);

  const files = [
    "0001_schema.sql",
    "0002_trust_score.sql",
    "0003_rls.sql",
    "0004_moderation.sql",
    "0005_trust_intelligence.sql",
  ];
  // Apply an optional Phase 3 hardening migration when it exists.
  const extra = "0006_phase3_hardening.sql";
  try {
    readFileSync(join(migrationDir, extra));
    files.push(extra);
  } catch {
    // Not present yet.
  }

  for (const file of files) {
    let sql = readFileSync(join(migrationDir, file), "utf8");
    sql = sql.replace(/create extension if not exists "pgcrypto";/i, "");
    await exec(sql);
  }
}

async function seed() {
  const users = [
    [U.owner, "owner@example.com", "Owner"],
    [U.other, "other@example.com", "Other"],
    [U.moderator, "moderator@example.com", "Moderator"],
    [U.admin, "admin@example.com", "Admin"],
    [U.newcomer, "new@example.com", "Newcomer"],
    [U.exceptional, "exceptional@example.com", "Exceptional"],
    [U.voter1, "voter1@example.com", "Voter One"],
    [U.voter2, "voter2@example.com", "Voter Two"],
    [U.voter3, "voter3@example.com", "Voter Three"],
    [U.voter4, "voter4@example.com", "Voter Four"],
  ];

  for (const [id, email, name] of users) {
    await query("insert into auth.users (id, email, raw_user_meta_data) values ($1,$2,$3)", [
      id,
      email,
      JSON.stringify({ full_name: name }),
    ]);
  }

  await exec(`
    update public.profiles set role = 'moderator', human_approved = true,
      joined_at = now() - interval '200 days',
      bio = 'Moderator with a long enough profile biography for completeness.',
      avatar_url = 'https://example.com/mod.png'
    where id = '${U.moderator}';
    update public.profiles set role = 'admin', human_approved = true,
      joined_at = now() - interval '300 days'
    where id = '${U.admin}';
    update public.profiles set human_approved = true,
      joined_at = now() - interval '100 days',
      bio = 'Reviewer with a long enough profile biography for completeness.',
      avatar_url = 'https://example.com/owner.png'
    where id = '${U.owner}';
    update public.profiles set joined_at = now() - interval '2 days'
    where id = '${U.other}';
    update public.profiles set joined_at = now() - interval '1 day'
    where id = '${U.newcomer}';
    update public.profiles set tier = 'exceptional', human_approved = true,
      joined_at = now() - interval '220 days',
      bio = 'Exceptional reviewer with a long enough profile biography.',
      avatar_url = 'https://example.com/exceptional.png'
    where id = '${U.exceptional}';

    insert into public.shops (id, slug, name, affiliate)
    values ('${SHOP}', 'test-shop', 'Test Shop', false);

    insert into public.brands (id, slug, name, verified)
    values ('${BRAND}', 'test-brand', 'Test Brand', true);

    insert into public.products (id, slug, name, category, brand_id, shop_id)
    values
      ('${P.p1}', 'product-one', 'Product One', 'Hair', '${BRAND}', '${SHOP}'),
      ('${P.p2}', 'product-two', 'Product Two', 'Skin', '${BRAND}', '${SHOP}'),
      ('${P.p3}', 'product-three', 'Product Three', 'Health', '${BRAND}', '${SHOP}'),
      ('${P.p4}', 'product-four', 'Product Four', 'Home', '${BRAND}', '${SHOP}');
  `);

  // Seed as postgres with a moderator JWT so RLS is bypassed but the status
  // trigger still preserves the explicit statuses.
  await asPostgresWithClaims(U.moderator, async () => {
    const body = (seed) =>
      `This is a detailed review body for ${seed}. It contains enough real detail to be useful and to pass the minimum length check comfortably.`;
    await query(
      `insert into public.reviews
        (id, user_id, product_id, shop_id, rating, outcome, title, body,
         duration_used, price_paid, delivery_days, delivery_condition,
         product_url, disclosure, status, created_at)
       values
        ($1,$2,$3,$4,5,'worked',$5,$6,'8 weeks','R249',3,'Sealed','https://shop.example.com/p1',true,'published',$7),
        ($8,$2,$9,$4,4,'partly',$10,$11,'4 weeks','R199',5,'Opened','https://shop.example.com/p2',true,'published',$12),
        ($13,$2,$14,$4,3,'worked',$15,$16,'2 weeks','R99',2,'Sealed',null,false,'published',$17)`,
      [
        R.r1,
        U.owner,
        P.p1,
        SHOP,
        "Product One review",
        body("product one"),
        daysAgo(80),
        R.r2,
        P.p2,
        "Product Two review",
        body("product two"),
        daysAgo(40),
        R.r3,
        P.p3,
        "Product Three review",
        body("product three"),
        daysAgo(10),
      ],
    );

    await query(
      `insert into public.reviews
        (id, user_id, product_id, shop_id, rating, outcome, title, body,
         duration_used, price_paid, delivery_days, delivery_condition,
         product_url, disclosure, status, created_at)
       values
        ($1,$2,$3,$4,4,'worked',$5,$6,'3 weeks','R150',4,'Sealed','https://shop.example.com/p1',false,'published',$7),
        ($8,$9,$10,$4,5,'worked',$11,$12,null,null,null,null,null,false,'pending',$13),
        ($14,$2,$15,$4,2,'didnt_work',$16,$17,null,null,null,null,null,false,'pending',$18)`,
      [
        R.other,
        U.other,
        P.p1,
        SHOP,
        "Other account review",
        body("other account"),
        daysAgo(79),
        R.pending,
        U.newcomer,
        P.p4,
        "Pending newcomer review",
        body("pending newcomer"),
        daysAgo(1),
        R.removed,
        P.p4,
        "Removed review",
        body("removed review"),
        daysAgo(5),
      ],
    );

    await query("update public.reviews set status = 'removed' where id = $1", [
      R.removed,
    ]);
  });

  await asPostgres(async () => {
    await exec(`
      insert into public.evidence_records
        (id, user_id, review_id, category, title, reference, notes, status,
         verification_source, verified_by, verified_at, created_at)
      values
        ('50000000-0000-0000-0000-000000000001','${U.owner}','${R.r1}','receipt',
         'Order receipt','ORD-1234','Matches the order.','verified','manual_moderator',
         '${U.moderator}', now() - interval '5 days', now() - interval '6 days'),
        ('50000000-0000-0000-0000-000000000002','${U.owner}','${R.r2}','order_confirmation',
         'Order confirmation','ORD-5678','Awaiting review.','submitted','self_reported',
         null, null, now() - interval '3 days'),
        ('50000000-0000-0000-0000-000000000003','${U.owner}','${R.r3}','product_photo',
         'Product photo','PHOTO-1','Could not be matched.','rejected','manual_moderator',
         '${U.moderator}', now() - interval '2 days', now() - interval '4 days');

      insert into public.reactions (review_id, user_id, type, created_at)
      values
        ('${R.r1}','${U.other}','helpful', now() - interval '7 days'),
        ('${R.r1}','${U.voter1}','helpful', now() - interval '6 days'),
        ('${R.r1}','${U.voter2}','helpful', now() - interval '5 days'),
        ('${R.r1}','${U.voter3}','suspicious', now() - interval '4 days'),
        ('${R.r2}','${U.voter1}','helpful', now() - interval '3 days'),
        ('${R.r2}','${U.voter2}','helpful', now() - interval '2 days'),
        ('${R.r3}','${U.voter4}','helpful', now() - interval '1 day');

      insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      values ('review-media','review-media',true,52428800,
        array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime'])
      on conflict (id) do nothing;
    `);
  });
}

async function runCatalogChecks() {
  await test("all migrations apply in order", async () => {
    const count = await scalar(
      "select count(*)::int from pg_tables where schemaname = 'public'",
    );
    assert.ok(count >= 24, `expected public tables, found ${count}`);
  });

  await test("every Phase 2 table has RLS enabled", async () => {
    for (const table of [
      "evidence_records",
      "evidence_audit",
      "investigations",
      "risk_signals",
      "investigation_notes",
      "appeals",
      "score_snapshots",
      "score_adjustments",
    ]) {
      const enabled = await scalar(
        `select relrowsecurity from pg_class where oid = 'public.${table}'::regclass`,
      );
      assert.equal(enabled, true, `${table} RLS`);
    }
  });

  await test("evidence storage bucket is private with limits", async () => {
    const row = await query(
      "select public, file_size_limit, allowed_mime_types from storage.buckets where id = 'evidence-private'",
    );
    assert.equal(row.rows[0].public, false);
    assert.equal(Number(row.rows[0].file_size_limit), 20971520);
    assert.deepEqual(row.rows[0].allowed_mime_types, [
      "image/jpeg",
      "image/png",
      "image/webp",
      "application/pdf",
    ]);
  });

  await test("foreign keys and delete actions are present", async () => {
    const rows = await query(`
      select c.conname, c.confdeltype
      from pg_constraint c
      join pg_class t on t.oid = c.conrelid
      join pg_namespace n on n.oid = t.relnamespace
      where n.nspname = 'public' and c.contype = 'f'
        and t.relname in ('evidence_records','evidence_audit','appeals','score_adjustments')
    `);
    const names = rows.rows.map((row) => row.conname);
    assert.ok(names.some((name) => name.includes("evidence_records_user_id")));
    assert.ok(names.some((name) => name.includes("evidence_records_review_id")));
    assert.ok(names.some((name) => name.includes("appeals_investigation_id")));
    assert.ok(names.some((name) => name.includes("score_adjustments_user_id")));
  });

  await test("Phase 2 indexes are present", async () => {
    const rows = await query(`
      select indexname from pg_indexes where schemaname = 'public'
    `);
    const names = rows.rows.map((row) => row.indexname);
    for (const index of [
      "evidence_records_user_idx",
      "evidence_records_status_idx",
      "investigations_status_idx",
      "score_snapshots_user_idx",
      "score_adjustments_user_idx",
    ]) {
      assert.ok(names.includes(index), index);
    }
  });

  await test("tier and adjustment constraints are enforced", async () => {
    await expectError(
      query(
        `update public.profiles set tier = 'platinum' where id = '${U.owner}'`,
      ),
      /profiles_tier_check|violates check constraint/i,
    );
    await expectError(
      query(
        `insert into public.score_adjustments
          (user_id, moderator_id, points, reason, score_before, score_after)
         values ('${U.owner}','${U.moderator}',11,'A valid reason here',50,61)`,
      ),
      /score_adjustments_points_check|violates check constraint/i,
    );
  });

  await test("record_risk_signal is not executable by clients", async () => {
    await asRole("authenticated", U.owner, async () => {
      await expectError(
        query(
          "select public.record_risk_signal($1,$2,$3,$4,$5,$6,$7::jsonb)",
          [U.owner, "x", "unusual_frequency", "X", "x", 1, "[]"],
        ),
        /permission denied/i,
      );
    });
  });
}

async function runRlsChecks() {
  await test("anonymous users cannot read private evidence", async () => {
    const count = await asRole("anon", null, () =>
      scalar("select count(*)::int from public.evidence_records"),
    );
    assert.equal(count, 0);
  });

  await test("evidence is readable by its owner and moderators only", async () => {
    const ownerCount = await asRole("authenticated", U.owner, () =>
      scalar("select count(*)::int from public.evidence_records"),
    );
    assert.equal(ownerCount, 3);

    const otherCount = await asRole("authenticated", U.other, () =>
      scalar("select count(*)::int from public.evidence_records"),
    );
    assert.equal(otherCount, 0);

    const modCount = await asRole("authenticated", U.moderator, () =>
      scalar("select count(*)::int from public.evidence_records"),
    );
    assert.equal(modCount, 3);
  });

  await test("a user cannot attach evidence to another user's review", async () => {
    await asRole("authenticated", U.other, async () => {
      await expectError(
        query(
          `insert into public.evidence_records
            (user_id, review_id, category, title, status, verification_source)
           values ($1,$2,'receipt','Forged evidence','submitted','self_reported')`,
          [U.other, R.r1],
        ),
        /row-level security|violates row-level security/i,
      );
    });
  });

  await test("a user cannot set evidence status directly", async () => {
    await asRole("authenticated", U.owner, async () => {
      await expectError(
        query(
          `update public.evidence_records set status = 'verified'
           where id = '50000000-0000-0000-0000-000000000002'`,
        ),
        /permission denied|violates row-level security/i,
      );
    });
  });

  await test("a user cannot change their own trust score, tier or role", async () => {
    await asRole("authenticated", U.owner, async () => {
      for (const column of ["trust_score", "tier", "role", "human_approved"]) {
        const value =
          column === "trust_score"
            ? 99
            : column === "tier"
              ? "exceptional"
              : column === "role"
                ? "admin"
                : true;
        await expectError(
          query(`update public.profiles set ${column} = $1 where id = $2`, [
            value,
            U.owner,
          ]),
          /permission denied/i,
        );
      }
    });
  });

  await test("a user can still edit their own display name", async () => {
    await asRole("authenticated", U.owner, async () => {
      await query("update public.profiles set display_name = $1 where id = $2", [
        "Owner Renamed",
        U.owner,
      ]);
      const value = await scalar(
        "select display_name from public.profiles where id = $1",
        [U.owner],
      );
      assert.equal(value, "Owner Renamed");
    });
  });

  await test("pending reviews are hidden from other users", async () => {
    const anon = await asRole("anon", null, () =>
      scalar("select count(*)::int from public.reviews where id = $1", [R.pending]),
    );
    assert.equal(anon, 0);

    const other = await asRole("authenticated", U.other, () =>
      scalar("select count(*)::int from public.reviews where id = $1", [R.pending]),
    );
    assert.equal(other, 0);

    const owner = await asRole("authenticated", U.newcomer, () =>
      scalar("select count(*)::int from public.reviews where id = $1", [R.pending]),
    );
    assert.equal(owner, 1);

    const mod = await asRole("authenticated", U.moderator, () =>
      scalar("select count(*)::int from public.reviews where id = $1", [R.pending]),
    );
    assert.equal(mod, 1);
  });

  await test("audit events are moderator-only", async () => {
    const anon = await asRole("anon", null, () =>
      scalar("select count(*)::int from public.audit_events"),
    );
    assert.equal(anon, 0);
    const owner = await asRole("authenticated", U.owner, () =>
      scalar("select count(*)::int from public.audit_events"),
    );
    assert.equal(owner, 0);
    const mod = await asRole("authenticated", U.moderator, () =>
      scalar("select count(*)::int from public.audit_events"),
    );
    assert.ok(mod >= 0);
  });

  await test("subjects can read their own investigation, not another subject's", async () => {
    await asPostgres(async () => {
      await query(
        `insert into public.investigations (id, subject_id, risk_level, status, summary)
         values ('60000000-0000-0000-0000-000000000001',$1,'medium','open','Test investigation')`,
        [U.owner],
      );
      await query(
        `insert into public.risk_signals
          (investigation_id, signal_key, type, label, detail, weight)
         values ('60000000-0000-0000-0000-000000000001','test','unusual_frequency','Test','Detail',25)`,
      );
    });

    const owner = await asRole("authenticated", U.owner, () =>
      scalar("select count(*)::int from public.investigations"),
    );
    assert.equal(owner, 1);

    const other = await asRole("authenticated", U.other, () =>
      scalar("select count(*)::int from public.investigations"),
    );
    assert.equal(other, 0);

    const mod = await asRole("authenticated", U.moderator, () =>
      scalar("select count(*)::int from public.investigations"),
    );
    assert.equal(mod, 1);
  });

  await test("a client cannot insert an appeal directly for someone else's investigation", async () => {
    await asRole("authenticated", U.other, async () => {
      await expectError(
        query(
          `insert into public.appeals (investigation_id, user_id, message)
           values ('60000000-0000-0000-0000-000000000001',$1,
             'This is an invalid direct appeal that should be rejected.')`,
          [U.other],
        ),
        /row-level security|permission denied/i,
      );
    });
  });

  await test("appeals are RPC-only even for the investigated subject", async () => {
    await asRole("authenticated", U.owner, async () => {
      await expectError(
        query(
          `insert into public.appeals (investigation_id, user_id, message)
           values ('60000000-0000-0000-0000-000000000001',$1,
             'A direct insert from the subject must also be rejected.')`,
          [U.owner],
        ),
        /permission denied/i,
      );
    });
    await asRole("anon", null, async () => {
      await expectError(
        query(
          `insert into public.appeals (investigation_id, user_id, message)
           values ('60000000-0000-0000-0000-000000000001',$1,
             'An anonymous direct insert must be rejected as well.')`,
          [U.owner],
        ),
        /permission denied/i,
      );
    });
  });

  await test("a client cannot insert a score adjustment directly", async () => {
    await asRole("authenticated", U.moderator, async () => {
      await expectError(
        query(
          `insert into public.score_adjustments
            (user_id, moderator_id, points, reason, score_before, score_after)
           values ($1,$2,5,'A direct insert should fail',50,55)`,
          [U.owner, U.moderator],
        ),
        /permission denied/i,
      );
    });
  });

  await test("private evidence storage is owner and moderator readable only", async () => {
    await asPostgres(async () => {
      await query(
        `insert into storage.objects (bucket_id, name, owner)
         values ('evidence-private', $1, $2)`,
        [`${U.owner}/${R.r1}/receipt.pdf`, U.owner],
      );
    });

    const anon = await asRole("anon", null, () =>
      scalar(
        "select count(*)::int from storage.objects where bucket_id = 'evidence-private'",
      ),
    );
    assert.equal(anon, 0);

    const owner = await asRole("authenticated", U.owner, () =>
      scalar(
        "select count(*)::int from storage.objects where bucket_id = 'evidence-private'",
      ),
    );
    assert.equal(owner, 1);

    const other = await asRole("authenticated", U.other, () =>
      scalar(
        "select count(*)::int from storage.objects where bucket_id = 'evidence-private'",
      ),
    );
    assert.equal(other, 0);

    const mod = await asRole("authenticated", U.moderator, () =>
      scalar(
        "select count(*)::int from storage.objects where bucket_id = 'evidence-private'",
      ),
    );
    assert.equal(mod, 1);
  });

  await test("a user cannot upload into another user's evidence folder", async () => {
    await asRole("authenticated", U.other, async () => {
      await expectError(
        query(
          `insert into storage.objects (bucket_id, name, owner)
           values ('evidence-private', $1, $2)`,
          [`${U.owner}/${R.r1}/forged.pdf`, U.other],
        ),
        /row-level security|violates row-level security/i,
      );
    });
  });

  await test("a contributor can post a code and a newcomer cannot", async () => {
    await asPostgres(async () => {
      await query(
        `update public.profiles set tier = 'contributor' where id = $1`,
        [U.owner],
      );
    });
    await asRole("authenticated", U.owner, async () => {
      await query(
        `insert into public.codes (shop_id, code, discount, owner_id, sponsored)
         values ($1,'SAVE10','10% off',$2,false)`,
        [SHOP, U.owner],
      );
    });
    await asRole("authenticated", U.newcomer, async () => {
      await expectError(
        query(
          `insert into public.codes (shop_id, code, discount, owner_id, sponsored)
           values ($1,'NOPE10','10% off',$2,false)`,
          [SHOP, U.newcomer],
        ),
        /row-level security|violates row-level security/i,
      );
    });
  });

  await test("an exceptional contributor can post a code", async () => {
    await asPostgres(async () => {
      await query(
        "update public.profiles set tier = 'exceptional' where id = $1",
        [U.exceptional],
      );
    });
    await asRole("authenticated", U.exceptional, async () => {
      await query(
        `insert into public.codes (shop_id, code, discount, owner_id, sponsored)
         values ($1,'EXCEPTIONAL','15% off',$2,false)`,
        [SHOP, U.exceptional],
      );
    });
  });

  await test("an exceptional contributor's review is auto-published", async () => {
    await asPostgres(async () => {
      await query(
        "update public.profiles set tier = 'exceptional' where id = $1",
        [U.exceptional],
      );
    });
    await asRole("authenticated", U.exceptional, async () => {
      const result = await query(
        `insert into public.reviews
          (user_id, product_id, shop_id, rating, outcome, title, body, status)
         values ($1,$2,$3,5,'worked','Exceptional review',
           'A detailed exceptional review body with enough content to pass the length check.', 'pending')
         returning status`,
        [U.exceptional, P.p4, SHOP],
      );
      assert.equal(result.rows[0].status, "published");
    });
  });
}

async function runRpcChecks() {
  await test("non-moderators cannot verify evidence", async () => {
    await asRole("authenticated", U.owner, async () => {
      await expectError(
        query("select public.review_evidence($1,'verify','')", [
          "50000000-0000-0000-0000-000000000002",
        ]),
        /Not authorised/,
      );
    });
  });

  await test("non-moderators cannot update investigations or resolve appeals", async () => {
    await asRole("authenticated", U.owner, async () => {
      await expectError(
        query("select public.update_investigation($1,'reviewing','')", [
          "60000000-0000-0000-0000-000000000001",
        ]),
        /Not authorised/,
      );
      await expectError(
        query("select public.resolve_appeal($1,'upheld','')", [
          "70000000-0000-0000-0000-000000000001",
        ]),
        /Not authorised/,
      );
    });
  });

  await test("non-moderators cannot adjust scores or run the scan", async () => {
    await asRole("authenticated", U.owner, async () => {
      await expectError(
        query("select public.adjust_trust_score($1,5,'A valid reason here')", [
          U.owner,
        ]),
        /Not authorised/,
      );
      await expectError(
        query("select public.run_manipulation_scan()"),
        /Not authorised/,
      );
    });
  });

  await test("only the investigated subject can submit an appeal", async () => {
    await asRole("authenticated", U.other, async () => {
      await expectError(
        query("select public.submit_appeal($1,$2)", [
          "60000000-0000-0000-0000-000000000001",
          "This appeal is from the wrong account and must be rejected.",
        ]),
        /Not authorised/,
      );
    });

    await asRole("authenticated", U.owner, async () => {
      const id = await scalar("select public.submit_appeal($1,$2)", [
        "60000000-0000-0000-0000-000000000001",
        "This appeal is from the correct account and should be accepted.",
      ]);
      assert.ok(id);
    });
  });

  await test("duplicate open appeals are blocked", async () => {
    await asRole("authenticated", U.owner, async () => {
      await expectError(
        query("select public.submit_appeal($1,$2)", [
          "60000000-0000-0000-0000-000000000001",
          "A second appeal for the same investigation must be blocked.",
        ]),
        /already open/i,
      );
    });
  });

  await test("a moderator can verify evidence and the score updates", async () => {
    const before = await asPostgres(() =>
      scalar("select trust_score from public.profiles where id = $1", [U.owner]),
    );
    await asRole("authenticated", U.moderator, async () => {
      await query("select public.review_evidence($1,'verify','Checked')", [
        "50000000-0000-0000-0000-000000000002",
      ]);
    });
    const after = await asPostgres(() =>
      scalar("select trust_score from public.profiles where id = $1", [U.owner]),
    );
    assert.ok(after >= before, `expected ${after} >= ${before}`);

    const audit = await asPostgres(() =>
      scalar(
        "select count(*)::int from public.audit_events where action = 'evidence.verify'",
      ),
    );
    assert.ok(audit >= 1);
  });

  await test("manual score adjustments are capped and audited", async () => {
    await asRole("authenticated", U.moderator, async () => {
      await query("select public.adjust_trust_score($1,10,'A clear audit reason')", [
        U.owner,
      ]);
      await expectError(
        query("select public.adjust_trust_score($1,1,'One more point please')", [
          U.owner,
        ]),
        /capped at/i,
      );
      await expectError(
        query("select public.adjust_trust_score($1,5,'short')", [U.owner]),
        /reason/i,
      );
    });

    const adjustment = await asPostgres(() =>
      query(
        "select points, score_before, score_after from public.score_adjustments where user_id = $1",
        [U.owner],
      ),
    );
    assert.equal(adjustment.rows.length, 1);
    assert.equal(adjustment.rows[0].points, 10);
    assert.equal(
      adjustment.rows[0].score_after - adjustment.rows[0].score_before,
      10,
    );
  });

  await test("the manipulation scan creates investigations without changing scores", async () => {
    const before = await asPostgres(() =>
      query("select id, trust_score from public.profiles order by id"),
    );
    const count = await asRole("authenticated", U.moderator, () =>
      scalar("select public.run_manipulation_scan()"),
    );
    assert.ok(Number(count) >= 0);
    const after = await asPostgres(() =>
      query("select id, trust_score from public.profiles order by id"),
    );
    assert.deepEqual(after.rows, before.rows);
  });

  await test("a moderator can close an investigation and the audit is written", async () => {
    await asRole("authenticated", U.moderator, async () => {
      await query(
        "select public.update_investigation($1,'resolved','Reviewed and closed','No action needed')",
        ["60000000-0000-0000-0000-000000000001"],
      );
    });
    const status = await asPostgres(() =>
      scalar(
        "select status from public.investigations where id = '60000000-0000-0000-0000-000000000001'",
      ),
    );
    assert.equal(status, "resolved");
  });
}

async function runTrustParityCheck() {
  await test("TypeScript and SQL trust scores agree", async () => {
    const compiled = join(root, ".test-dist", "src", "lib", "trust.js");
    try {
      readFileSync(compiled);
    } catch {
      execFileSync(
        process.execPath,
        [join(root, "node_modules", "typescript", "bin", "tsc"), "-p", "tsconfig.test.json"],
        { cwd: root, stdio: "ignore" },
      );
    }
    const { computeTrust } = require(compiled);

    const profileRow = (
      await query(
        `select id, handle, bio, avatar_url, human_approved, joined_at
         from public.profiles where id = $1`,
        [U.owner],
      )
    ).rows[0];
    const reviewRows = (
      await query(
        `select id, rating, body, title, duration_used, price_paid, delivery_days,
                delivery_condition, product_url, disclosure, status, created_at
         from public.reviews where user_id = $1 and status <> 'removed'`,
        [U.owner],
      )
    ).rows;
    const reactionRows = (
      await query(
        `select x.type, x.user_id, x.created_at
         from public.reactions x join public.reviews r on r.id = x.review_id
         where r.user_id = $1 and r.status <> 'removed'`,
        [U.owner],
      )
    ).rows;
    const evidenceRows = (
      await query(
        `select status, category, review_id, created_at
         from public.evidence_records where user_id = $1`,
        [U.owner],
      )
    ).rows;
    const adjustmentRows = (
      await query(
        `select id, points, reason, created_at
         from public.score_adjustments where user_id = $1`,
        [U.owner],
      )
    ).rows;

    const sql = await asPostgres(async () => {
      await query("select public.recalculate_trust_score($1)", [U.owner]);
      return (
        await query(
          "select trust_score, tier from public.profiles where id = $1",
          [U.owner],
        )
      ).rows[0];
    });

    const ts = computeTrust({
      profile: {
        joinedAt: profileRow.joined_at.toISOString(),
        humanApproved: profileRow.human_approved,
        handle: profileRow.handle,
        bio: profileRow.bio,
        avatarUrl: profileRow.avatar_url,
      },
      reviews: reviewRows.map((row) => ({
        id: row.id,
        rating: row.rating,
        media: [],
        durationUsed: row.duration_used,
        productUrl: row.product_url,
        disclosure: row.disclosure,
        status: row.status,
        body: row.body,
        title: row.title,
        createdAt: row.created_at.toISOString(),
        pricePaid: row.price_paid,
        deliveryDays: row.delivery_days,
        deliveryCondition: row.delivery_condition,
      })),
      reactions: reactionRows.map((row) => ({
        type: row.type,
        userId: row.user_id,
        createdAt: row.created_at.toISOString(),
      })),
      evidence: evidenceRows.map((row) => ({
        status: row.status,
        category: row.category,
        reviewId: row.review_id,
        createdAt: row.created_at.toISOString(),
      })),
      manualAdjustments: adjustmentRows.map((row) => ({
        id: row.id,
        points: row.points,
        reason: row.reason,
        createdAt: row.created_at.toISOString(),
      })),
      violations: 0,
    });

    assert.equal(sql.trust_score, ts.total, "score");
    assert.equal(sql.tier, ts.tier, "tier");
  });
}

await applyMigrations();
await seed();
await runCatalogChecks();
await runRlsChecks();
await runRpcChecks();
await runTrustParityCheck();

await db.close();

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length > 0) {
  for (const failure of failures) {
    console.log(`\n--- ${failure.name}\n${failure.error.stack ?? failure.error.message}`);
  }
  process.exit(1);
}
