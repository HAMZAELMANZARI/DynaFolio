import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { dataObjectPath } from '../../server-kernel.ts';

function readFromRoot(relative: string): string {
  return fs.readFileSync(new URL(`../../${relative}`, import.meta.url), 'utf8');
}

test('portfolio data objects are namespaced per owner', () => {
  assert.equal(
    dataObjectPath('portfolio-store.json', 'user-123'),
    'owners/user-123/portfolio-store.json',
  );
  assert.equal(
    dataObjectPath('projects.json', '../bad/id'),
    'owners/badid/projects.json',
  );
  assert.equal(dataObjectPath('portfolio-store.json'), 'portfolio-store.json');
});

test('storage sync reads, writes, and scopes data to the authenticated owner', () => {
  const kernel = readFromRoot('server-kernel.ts');
  const adminInfra = readFromRoot('server/routes/adminInfra.ts');

  assert.ok(kernel.includes('currentStore = await loadAllFromSupabase(owner.id)'));
  assert.ok(kernel.includes(".eq('owner_id', owner.id)"));
  assert.ok(kernel.includes('await uploadStoreBundleToSupabaseStorage(transformedStore, owner.id)'));
  assert.ok(kernel.includes('overview: await getUserOverview(owner)'));
  assert.doesNotMatch(kernel, /saveUserStore\(owner\.id, transformedStore\)/);
  assert.doesNotMatch(kernel, /saveStore\(transformedStore\)/);

  assert.ok(adminInfra.includes('syncOwnerSchemaDataToStorage(req.authUser!)'));
});

test('portfolio data is never persisted to a project-local folder', () => {
  const kernel = readFromRoot('server-kernel.ts');
  const server = readFromRoot('server.ts');

  assert.doesNotMatch(kernel, /DATA_DIR|STORE_PATH/);
  assert.doesNotMatch(kernel, /writeFileSync|mkdirSync/);
  assert.doesNotMatch(server, /ensureStore/);
  assert.ok(kernel.includes('loadStoreFromSupabaseStorage'));
});

test('unscoped SQL reads are disabled in owner-scoped deployments', () => {
  const kernel = readFromRoot('server-kernel.ts');
  const adminInfra = readFromRoot('server/routes/adminInfra.ts');

  assert.ok(kernel.includes('if (!ownerId && (await hasOwnerScopedContent())) return null;'));
  assert.ok(kernel.includes('async function getAdminOverview()'));
  assert.ok(kernel.includes("return computeOverview(emptyStore, 'supabase');"));
  assert.ok(adminInfra.includes('await getAdminOverview()'));
});
