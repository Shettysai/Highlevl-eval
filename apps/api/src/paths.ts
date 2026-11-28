import * as path from 'node:path';

/** Repo root: apps/api/{src,dist} -> ../../.. */
export const ROOT = path.resolve(process.env.EVALS_ROOT ?? path.join(__dirname, '..', '..', '..'));
export const DATASETS_DIR = path.join(ROOT, 'datasets');
export const DATA_DIR = path.join(ROOT, 'data');
export const RUNS_DIR = path.join(DATA_DIR, 'runs');
export const DB_FILE = path.join(DATA_DIR, 'evals.sqlite');
export const RUNNER_SCRIPT = path.join(ROOT, 'runner', 'run_one.py');
export const HERMES_PYTHON = process.env.HERMES_PYTHON ?? path.join(ROOT, 'vendor', 'hermes-agent', '.venv', 'bin', 'python');
