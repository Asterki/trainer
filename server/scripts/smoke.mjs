import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import Database from 'better-sqlite3';

const APP = 'trainer';
const dir = mkdtempSync(join(tmpdir(), `${APP}-relay-smoke-`));
try {
  const fresh = join(dir, 'fresh.db');
  process.env.DB_PATH = fresh;
  const mod = await import(pathToFileURL(join(process.cwd(), 'dist/db.js')).href);
  assert.equal(mod.db.prepare("SELECT value FROM meta WHERE key = 'app_id'").get()?.value, APP);
  assert.equal(mod.db.pragma('journal_mode', { simple: true }), 'wal');
  mod.db.pragma('wal_checkpoint(TRUNCATE)');
  mod.db.close();

  const foreign = join(dir, 'foreign.db');
  const seed = new Database(foreign);
  seed.exec('CREATE TABLE notes (id INTEGER PRIMARY KEY); INSERT INTO notes VALUES (1);');
  seed.close();
  process.env.DB_PATH = foreign;
  await assert.rejects(
    import(`${pathToFileURL(join(process.cwd(), 'dist/db.js')).href}?foreign`),
    /Refusing to open/,
  );
  const check = new Database(foreign, { readonly: true });
  const tables = check
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
    .all()
    .map((row) => row.name);
  check.close();
  assert.deepEqual(tables, ['notes']);

  const ambiguous = join(dir, 'ambiguous.db');
  copyFileSync(fresh, ambiguous);
  const shared = new Database(ambiguous);
  shared.exec(`
    DELETE FROM meta;
    INSERT INTO entities (user_id, entity_type, entity_id, hlc, deleted, payload, seq)
    VALUES ('u', 'settings', 's1', 'h', 0, '{}', 1);
  `);
  shared.close();
  delete process.env.LEGACY_DB_APP_ID;
  process.env.DB_PATH = ambiguous;
  await assert.rejects(
    import(`${pathToFileURL(join(process.cwd(), 'dist/db.js')).href}?ambiguous`),
    /specific entity types/,
  );

  const migrateRoot = join(dir, 'migrate');
  mkdirSync(join(migrateRoot, 'data'), { recursive: true });
  copyFileSync(fresh, join(migrateRoot, 'data/tasker.db'));
  const dbUrl = JSON.stringify(pathToFileURL(join(process.cwd(), 'dist/db.js')).href);
  const migrate = () =>
    new Promise((resolve, reject) => {
      const child = spawn(
        process.execPath,
        [
          '--input-type=module',
          '-e',
          `const m = await import(${dbUrl}); m.db.prepare('SELECT count(*) FROM users').get(); m.db.close();`,
        ],
        { cwd: migrateRoot, env: { ...process.env, DB_PATH: '' } },
      );
      let stderr = '';
      child.stderr.on('data', (chunk) => (stderr += chunk));
      child.on('error', reject);
      child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(stderr))));
    });
  await Promise.all([migrate(), migrate()]);
  assert.equal(existsSync(join(migrateRoot, 'data/tasker.db')), false);
  const migrated = new Database(join(migrateRoot, 'data/trainer.db'), { readonly: true });
  assert.equal(migrated.prepare("SELECT value FROM meta WHERE key = 'app_id'").get()?.value, APP);
  migrated.close();
  console.log(`${APP} relay smoke checks passed`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
