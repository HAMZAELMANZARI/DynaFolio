import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

function readBackend(relative: string): string {
  return fs.readFileSync(new URL(`../../${relative}`, import.meta.url), 'utf8');
}

function readRepo(relative: string): string {
  return fs.readFileSync(new URL(`../../../${relative}`, import.meta.url), 'utf8');
}

test('portfolio seed data lives in the Supabase seed file, not the server kernel', () => {
  const kernel = readBackend('server-kernel.ts');
  const initMigration = readRepo('supabase/migrations/20261130180000_init.sql');
  const schema = readRepo('supabase/schema.sql');
  const seed = readRepo('supabase/seed.sql');

  for (const marker of ['SEED_DATA', 'proj-taskflow', 'blog-helmet-cors', 'sara@company.io', 'tech-frontend']) {
    assert.ok(!kernel.includes(marker), `server kernel still contains ${marker}`);
  }

  for (const marker of ['proj-taskflow', 'blog-helmet-cors', 'sara@company.io', 'tech-frontend']) {
    assert.ok(!initMigration.includes(marker), `schema migration still contains ${marker}`);
    assert.ok(!schema.includes(marker), `schema snapshot still contains ${marker}`);
    assert.ok(seed.includes(marker), `Supabase seed is missing ${marker}`);
  }

  assert.doesNotMatch(schema, /create policy "Authenticated admins manage /);
  assert.doesNotMatch(schema, /create policy "Public can submit contact messages"/);

  for (const table of ['site_profile', 'tech_stacks', 'projects', 'blogs', 'messages']) {
    assert.match(seed, new RegExp(`insert into public\\.${table}`));
  }

  assert.match(seed, /with seed_owner as \(/);
  assert.match(seed, /select user_id from public\.user_roles where role = 'admin'/);
  assert.match(seed, /owner_id = \(select user_id from seed_owner\)/);

  assert.match(kernel, /projects: Array\.isArray\(parsed\.projects\) \? parsed\.projects : \[\]/);
  assert.match(kernel, /blogs: Array\.isArray\(parsed\.blogs\) \? parsed\.blogs : \[\]/);
  assert.match(kernel, /messages: Array\.isArray\(parsed\.messages\) \? parsed\.messages : \[\]/);
});
