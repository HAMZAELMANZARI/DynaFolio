import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

function readBackend(relative: string): string {
  return fs.readFileSync(new URL(`../../${relative}`, import.meta.url), 'utf8');
}

function readRepo(relative: string): string {
  return fs.readFileSync(new URL(`../../../${relative}`, import.meta.url), 'utf8');
}

test('portfolio content RLS is owner scoped and denies cross-tenant updates', () => {
  const migration = readRepo('supabase/migrations/20261130220000_user_content_isolation.sql');
  const accountRoutes = readBackend('server/routes/accountContent.ts');

  for (const table of ['projects', 'blogs', 'messages', 'site_profile', 'tech_stacks']) {
    assert.match(
      migration,
      new RegExp(`create policy "${table}_owner_all" on public\\.${table}[\\s\\S]{0,180}using \\(owner_id = auth\\.uid\\(\\)\\)[\\s\\S]{0,120}with check \\(owner_id = auth\\.uid\\(\\)\\)`),
    );
  }

  assert.match(migration, /revoke insert on public\.messages from anon, authenticated;/);
  assert.doesNotMatch(migration, /create policy "(Public can submit|messages_public_insert)/);

  assert.ok(accountRoutes.includes(".update(patch).eq('id', req.params.id).eq('owner_id', user.id)"));
  assert.ok(accountRoutes.includes(".delete().eq('id', req.params.id).eq('owner_id', user.id)"));
});

test('first-admin bootstrap is guarded by a service-role-only atomic claim', () => {
  const migration = readRepo('supabase/migrations/20261201000000_admin_bootstrap_guard.sql');

  assert.match(migration, /create table if not exists public\.admin_bootstrap_guard/);
  assert.match(migration, /create or replace function public\.claim_admin_bootstrap\(\)/);
  assert.match(migration, /not g\.claimed or g\.claimed_at < now\(\) - interval '10 minutes'/);
  assert.match(migration, /create or replace function public\.release_admin_bootstrap_claim\(\)/);
  assert.match(migration, /revoke all on public\.admin_bootstrap_guard from public, anon, authenticated;/);
  assert.match(migration, /grant execute on function public\.claim_admin_bootstrap\(\) to service_role;/);
});

test('role helpers are hidden from the API schema while RLS can still call them', () => {
  const migration = readRepo('supabase/migrations/20261201010000_secure_function_privileges.sql');
  const policySection = migration.slice(0, migration.indexOf('drop function if exists public.is_admin();'));

  assert.match(migration, /create schema if not exists private;/);
  assert.match(migration, /grant usage on schema private to anon, authenticated, service_role;/);
  assert.match(migration, /from public\.user_roles/);
  assert.match(migration, /private\.has_role\(auth\.uid\(\), 'admin'\)/);
  assert.match(migration, /private\.has_role\(auth\.uid\(\), 'reviewer'\)/);

  for (const helper of ['has_role', 'is_admin', 'is_staff']) {
    assert.match(
      migration,
      new RegExp(`create or replace function private\\.${helper}[\\s\\S]{0,320}security definer[\\s\\S]{0,80}set search_path = ''`),
    );
    assert.match(
      migration,
      new RegExp(`grant execute on function private\\.${helper}[^;]+ to anon, authenticated, service_role;`),
    );
  }

  const policies: Array<[string, string, string]> = [
    ['profiles_select', 'profiles', 'private.is_admin()'],
    ['user_roles_select', 'user_roles', 'private.is_admin()'],
    ['user_roles_admin_write', 'user_roles', 'private.is_admin()'],
    ['invitations_staff_select', 'invitations', 'private.is_staff()'],
    ['invitations_admin_write', 'invitations', 'private.is_admin()'],
    ['audit_log_admin_select', 'audit_log', 'private.is_admin()'],
    ['support_issues_select', 'support_issues', 'private.is_staff()'],
    ['support_issues_staff_update', 'support_issues', 'private.is_staff()'],
    ['support_issues_admin_delete', 'support_issues', 'private.is_admin()'],
    ['support_messages_select', 'support_messages', 'private.is_staff()'],
    ['support_messages_insert', 'support_messages', 'private.is_staff()'],
  ];

  for (const [policy, table, helper] of policies) {
    assert.match(migration, new RegExp(`drop policy if exists ${policy} on public\\.${table};`));
    assert.match(
      migration,
      new RegExp(`create policy ${policy} on public\\.${table}[\\s\\S]{0,600}${helper.replace('.', '\\.').replace('(', '\\(').replace(')', '\\)')}`),
    );
  }

  assert.doesNotMatch(policySection, /public\.(is_admin|is_staff|has_role)\(/);
  assert.match(migration, /drop function if exists public\.is_admin\(\);/);
  assert.match(migration, /drop function if exists public\.is_staff\(\);/);
  assert.match(migration, /drop function if exists public\.has_role\(uuid, public\.app_role\);/);
  assert.match(migration, /alter function public\.audit_log_immutable\(\) set search_path = '';/);
  assert.match(migration, /alter function public\.set_updated_at\(\) set search_path = '';/);
});

test('unowned seed content is assigned to the first admin', () => {
  const migration = readRepo('supabase/migrations/20261201020000_seed_content_owner.sql');

  assert.match(migration, /create or replace function private\.assign_seed_content_owner\(\)/);
  assert.match(migration, /security definer[\s\S]{0,80}set search_path = ''/);

  for (const table of ['projects', 'blogs', 'messages', 'site_profile', 'tech_stacks']) {
    assert.match(migration, new RegExp(`update public\\.${table} set owner_id = new\\.user_id where owner_id is null;`));
  }

  assert.match(migration, /create trigger user_roles_assign_seed_owner/);
  assert.match(migration, /after insert or update of role on public\.user_roles/);
  assert.match(migration, /when \(new\.role = 'admin'\)/);
  assert.match(migration, /revoke all on function private\.assign_seed_content_owner\(\) from public, anon, authenticated, service_role;/);
});
