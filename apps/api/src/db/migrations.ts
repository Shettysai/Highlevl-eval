import { DatabaseSync } from 'node:sqlite';

/** Upgrade pre-dataset naming in place. Legacy spellings exist only at this compatibility boundary. */
export function migrateLegacyNames(db: DatabaseSync): boolean {
  const tables = () => new Set((db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as { name: string }[]).map((r) => r.name));
  const columns = (table: string) => new Set((db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((r) => r.name));
  const tableRenames = [['experiment_configs', 'experiment_variants'], ['experiment_leads', 'experiment_test_cases']];
  const columnRenames = [
    ['experiments', 'suite_id', 'dataset_id'], ['experiments', 'config_ids', 'variant_ids'],
    ['runs', 'config_id', 'variant_id'], ['runs', 'lead_id', 'test_case_id'],
    ['experiment_variants', 'config_id', 'variant_id'], ['experiment_variants', 'config_json', 'variant_json'],
    ['experiment_test_cases', 'lead_id', 'test_case_id'], ['experiment_test_cases', 'lead_json', 'test_case_json'],
  ];
  if (!tableRenames.some(([old]) => tables().has(old)) && !columnRenames.some(([table, old]) => columns(table).has(old))) return false;
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const [old, next] of tableRenames) {
      if (!tables().has(old)) continue;
      if (tables().has(next)) throw new Error(`Cannot migrate ${old}: ${next} already exists. No records were removed.`);
      db.exec(`ALTER TABLE ${old} RENAME TO ${next}`);
    }
    for (const [table, old, next] of columnRenames) {
      if (!columns(table).has(old)) continue;
      if (columns(table).has(next)) throw new Error(`Cannot migrate ${table}.${old}: ${next} already exists.`);
      db.exec(`ALTER TABLE ${table} RENAME COLUMN ${old} TO ${next}`);
    }
    if (tables().has('experiment_test_cases')) {
      const rows = db.prepare('SELECT experiment_id, test_case_id, test_case_json FROM experiment_test_cases').all() as {
        experiment_id: string; test_case_id: string; test_case_json: string;
      }[];
      const update = db.prepare('UPDATE experiment_test_cases SET test_case_json=? WHERE experiment_id=? AND test_case_id=?');
      for (const row of rows) {
        const value = JSON.parse(row.test_case_json) as Record<string, unknown>;
        if (Object.hasOwn(value, 'lead') && !Object.hasOwn(value, 'input')) {
          const { lead, ...rest } = value;
          update.run(JSON.stringify({ ...rest, input: lead }), row.experiment_id, row.test_case_id);
        }
      }
    }
    db.exec('COMMIT');
    return true;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
