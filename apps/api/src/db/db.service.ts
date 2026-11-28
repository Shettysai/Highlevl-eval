import { Injectable, OnModuleDestroy } from '@nestjs/common';
import * as fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { DATA_DIR, DB_FILE } from '../paths';
import { AgentConfig, Lead, RunStatus } from '../types';

export interface ExperimentRow {
  id: string;
  name: string;
  suite_id: string;
  config_ids: string; // JSON string[]
  repeats: number;
  judge: number;
  status: 'running' | 'done';
  created_at: string;
  finished_at: string | null;
}

export interface RunRow {
  id: string;
  experiment_id: string;
  config_id: string;
  lead_id: string;
  repeat: number;
  status: RunStatus;
  started_at: string | null;
  finished_at: string | null;
  duration_s: number | null;
  cost_usd: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  api_calls: number | null;
  passed: number | null;
  score: number | null;
  output_json: string | null; // parsed result.json
  checks_json: string | null;
  judge_json: string | null;
  trace_json: string | null;
  raw_output: string | null; // result.json as written
  error: string | null;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS experiments (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, suite_id TEXT NOT NULL, config_ids TEXT NOT NULL,
  repeats INTEGER NOT NULL, judge INTEGER NOT NULL, status TEXT NOT NULL,
  created_at TEXT NOT NULL, finished_at TEXT
);
CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY, experiment_id TEXT NOT NULL REFERENCES experiments(id), config_id TEXT NOT NULL,
  lead_id TEXT NOT NULL, repeat INTEGER NOT NULL, status TEXT NOT NULL,
  started_at TEXT, finished_at TEXT, duration_s REAL, cost_usd REAL, input_tokens INTEGER, output_tokens INTEGER,
  api_calls INTEGER, passed INTEGER, score REAL, output_json TEXT, checks_json TEXT, judge_json TEXT,
  trace_json TEXT, raw_output TEXT, error TEXT
);
CREATE TABLE IF NOT EXISTS experiment_configs (
  experiment_id TEXT NOT NULL REFERENCES experiments(id), config_id TEXT NOT NULL, config_json TEXT NOT NULL,
  PRIMARY KEY (experiment_id, config_id)
);
CREATE TABLE IF NOT EXISTS experiment_leads (
  experiment_id TEXT NOT NULL REFERENCES experiments(id), lead_id TEXT NOT NULL, lead_json TEXT NOT NULL,
  PRIMARY KEY (experiment_id, lead_id)
);
CREATE INDEX IF NOT EXISTS runs_by_experiment ON runs(experiment_id);
`;

@Injectable()
export class DbService implements OnModuleDestroy {
  readonly db: DatabaseSync;

  constructor() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    this.db = new DatabaseSync(DB_FILE);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec(SCHEMA);
    // Runs left "running" or "queued" by a previous process cannot finish: mark them so the UI does not wait forever.
    this.db.prepare(`UPDATE runs SET status='error', error='interrupted: server restarted' WHERE status IN ('running','queued')`).run();
    this.db.prepare(`UPDATE experiments SET status='done', finished_at=COALESCE(finished_at, datetime('now')) WHERE status='running'`).run();
  }

  insertExperiment(e: ExperimentRow, configs: AgentConfig[], leads: Lead[] = []) {
    this.db.exec('BEGIN');
    try {
      this.db.prepare(`INSERT INTO experiments VALUES (?,?,?,?,?,?,?,?,?)`)
        .run(e.id, e.name, e.suite_id, e.config_ids, e.repeats, e.judge, e.status, e.created_at, e.finished_at);
      const insert = this.db.prepare('INSERT INTO experiment_configs VALUES (?,?,?)');
      for (const config of configs) insert.run(e.id, config.id, JSON.stringify(config));
      const insertLead = this.db.prepare('INSERT INTO experiment_leads VALUES (?,?,?)');
      for (const lead of leads) insertLead.run(e.id, lead.id, JSON.stringify(lead));
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  configsFor(experimentId: string): AgentConfig[] {
    return (this.db.prepare('SELECT config_json FROM experiment_configs WHERE experiment_id=?').all(experimentId) as { config_json: string }[])
      .map((row) => JSON.parse(row.config_json) as AgentConfig);
  }

  leadsFor(experimentId: string): Lead[] {
    return (this.db.prepare('SELECT lead_json FROM experiment_leads WHERE experiment_id=? ORDER BY lead_id').all(experimentId) as { lead_json: string }[])
      .map((row) => JSON.parse(row.lead_json) as Lead);
  }

  insertRun(r: Pick<RunRow, 'id' | 'experiment_id' | 'config_id' | 'lead_id' | 'repeat'>) {
    this.db
      .prepare(`INSERT INTO runs (id, experiment_id, config_id, lead_id, repeat, status) VALUES (?,?,?,?,?,'queued')`)
      .run(r.id, r.experiment_id, r.config_id, r.lead_id, r.repeat);
  }

  updateRun(id: string, patch: Partial<RunRow>) {
    const keys = Object.keys(patch);
    if (!keys.length) return;
    const values = keys.map((k) => (patch as Record<string, unknown>)[k] as never);
    this.db.prepare(`UPDATE runs SET ${keys.map((k) => `${k}=?`).join(', ')} WHERE id=?`).run(...values, id);
  }

  finishExperiment(id: string) {
    this.db.prepare(`UPDATE experiments SET status='done', finished_at=? WHERE id=?`).run(new Date().toISOString(), id);
  }

  listExperiments(): ExperimentRow[] {
    return this.db.prepare(`SELECT * FROM experiments ORDER BY created_at DESC`).all() as unknown as ExperimentRow[];
  }

  getExperiment(id: string): ExperimentRow | undefined {
    return this.db.prepare(`SELECT * FROM experiments WHERE id=?`).get(id) as unknown as ExperimentRow | undefined;
  }

  runsFor(experimentId: string): RunRow[] {
    return this.db.prepare(`SELECT * FROM runs WHERE experiment_id=? ORDER BY lead_id, repeat, config_id`).all(experimentId) as unknown as RunRow[];
  }

  getRun(id: string): RunRow | undefined {
    return this.db.prepare(`SELECT * FROM runs WHERE id=?`).get(id) as unknown as RunRow | undefined;
  }

  onModuleDestroy() {
    this.db.close();
  }
}
