import { afterEach, describe, expect, it } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { migrateLegacyNames } from '../src/db/migrations';
import { migrateLegacyDatasetFiles } from '../src/datasets/legacy-layout';

const cleanups: (() => void)[] = [];
afterEach(() => { for (const cleanup of cleanups.splice(0)) cleanup(); });

function legacyDb() {
  const db = new DatabaseSync(':memory:');
  cleanups.push(() => db.close());
  db.exec(`
    CREATE TABLE experiments (id TEXT PRIMARY KEY, suite_id TEXT, config_ids TEXT);
    CREATE TABLE runs (id TEXT PRIMARY KEY, experiment_id TEXT REFERENCES experiments(id), config_id TEXT, lead_id TEXT, output_json TEXT, trace_json TEXT, judge_json TEXT);
    CREATE TABLE experiment_configs (experiment_id TEXT REFERENCES experiments(id), config_id TEXT, config_json TEXT, PRIMARY KEY(experiment_id, config_id));
    CREATE TABLE experiment_leads (experiment_id TEXT REFERENCES experiments(id), lead_id TEXT, lead_json TEXT, PRIMARY KEY(experiment_id, lead_id));
    INSERT INTO experiments VALUES ('e', 'lead-assistant', '["baseline"]');
    INSERT INTO runs VALUES ('e-1', 'e', 'baseline', 'case-1', '{"reply":"hello"}', '[{"text":"read lead.md"}]', '{"score":2}');
    INSERT INTO experiment_configs VALUES ('e', 'baseline', '{"id":"baseline","model":"synthetic"}');
    INSERT INTO experiment_leads VALUES ('e', 'case-1', '{"id":"case-1","lead":"  exact input\\n","expected":{"score":"hot"}}');
  `);
  return db;
}

describe('domain naming migration', () => {
  it('renames stored relationships and snapshots while preserving results, traces, IDs and foreign keys', () => {
    const db = legacyDb();
    const before = db.prepare('SELECT * FROM runs').get()!;
    expect(migrateLegacyNames(db)).toBe(true);
    const { config_id, lead_id, ...unchanged } = before;
    expect({ ...db.prepare('SELECT * FROM runs').get() }).toStrictEqual({ ...unchanged, variant_id: config_id, test_case_id: lead_id });
    expect(db.prepare('SELECT * FROM experiments').get()).toEqual({ id: 'e', dataset_id: 'lead-assistant', variant_ids: '["baseline"]' });
    const snapshot = db.prepare('SELECT test_case_json FROM experiment_test_cases').get()!;
    expect(JSON.parse(snapshot.test_case_json as string)).toEqual({ id: 'case-1', input: '  exact input\n', expected: { score: 'hot' } });
    expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
    expect(migrateLegacyNames(db)).toBe(false);
  });

  it('rolls back all renames if a snapshot cannot be migrated', () => {
    const db = legacyDb();
    db.exec("UPDATE experiment_leads SET lead_json='invalid json'");
    expect(() => migrateLegacyNames(db)).toThrow();
    expect(db.prepare('SELECT suite_id FROM experiments').get()?.suite_id).toBe('lead-assistant');
    expect(db.prepare('SELECT lead_json FROM experiment_leads').get()?.lead_json).toBe('invalid json');
  });

  it('refuses colliding tables without removing either', () => {
    const db = legacyDb();
    db.exec('CREATE TABLE experiment_variants (sentinel TEXT)');
    expect(() => migrateLegacyNames(db)).toThrow('already exists');
    expect(db.prepare('SELECT count(*) AS n FROM experiment_configs').get()?.n).toBe(1);
  });
});

function legacyFiles() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-domain-migration-'));
  cleanups.push(() => fs.rmSync(root, { recursive: true, force: true }));
  const write = (relative: string, value: unknown) => {
    const target = path.join(root, relative);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, JSON.stringify(value));
  };
  write('suites/example/suite.json', { id: 'example', prompt: 'Read lead.md' });
  write('suites/example/leads/local.json', { id: 'local', lead: 'exact input', expected: { score: 'hot' } });
  write('suites/example/configs/baseline.json', { id: 'baseline' });
  return { root, write };
}

describe('dataset files migration', () => {
  it('merges local additions into the new layout and is idempotent', () => {
    const { root, write } = legacyFiles();
    write('datasets/example/dataset.json', { prompt: 'Read input.md', id: 'example' });
    expect(migrateLegacyDatasetFiles(root)).toBe(true);
    expect(JSON.parse(fs.readFileSync(path.join(root, 'datasets/example/test-cases/local.json'), 'utf8'))).toEqual({ id: 'local', input: 'exact input', expected: { score: 'hot' } });
    expect(fs.existsSync(path.join(root, 'datasets/example/variants/baseline.json'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'suites'))).toBe(false);
    expect(migrateLegacyDatasetFiles(root)).toBe(false);
  });

  it('preserves both trees on conflict and publishes no missing files', () => {
    const { root, write } = legacyFiles();
    write('datasets/example/dataset.json', { id: 'example', prompt: 'User edited prompt' });
    expect(() => migrateLegacyDatasetFiles(root)).toThrow('conflict');
    expect(fs.existsSync(path.join(root, 'suites/example/leads/local.json'))).toBe(true);
    expect(fs.existsSync(path.join(root, 'datasets/example/test-cases/local.json'))).toBe(false);
  });
});
