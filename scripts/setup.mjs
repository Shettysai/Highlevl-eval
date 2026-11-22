// Idempotent setup: clones Hermes Agent at a pinned commit and builds its Python 3.14 environment.
// Fast no-op once done, so `npm run dev` can call it every time.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const HERMES_REPO = 'https://github.com/NousResearch/hermes-agent';
const HERMES_COMMIT = 'da8e7d71'; // tested commit; bump deliberately
const hermesDir = join(ROOT, 'vendor', 'hermes-agent');
const hermesPy = join(hermesDir, '.venv', 'bin', 'python');
const toolsPy = join(ROOT, '.tools', 'bin', 'python');
const uv = join(ROOT, '.tools', 'bin', 'uv');

const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts });
const has = (cmd) => { try { execFileSync(cmd, ['--version'], { stdio: 'ignore' }); return true; } catch { return false; } };

if (!existsSync(join(ROOT, '.env'))) console.warn('[setup] no .env found. Copy .env.example to .env and add OPENAI_API_KEY.');

if (existsSync(hermesPy)) process.exit(0);

const python = process.env.PYTHON ?? 'python3.14';
if (!has(python)) {
  console.error(`[setup] Hermes Agent needs Python 3.14 ("${python}" not found). Install it (brew install python@3.14) or set PYTHON=/path/to/python3.14.`);
  process.exit(1);
}
if (!existsSync(join(hermesDir, '.git'))) {
  console.log(`[setup] cloning Hermes Agent @ ${HERMES_COMMIT}`);
  mkdirSync(hermesDir, { recursive: true });
  run('git', ['init', '-q'], { cwd: hermesDir });
  run('git', ['remote', 'add', 'origin', HERMES_REPO], { cwd: hermesDir });
  run('git', ['fetch', '-q', '--depth', '1', 'origin', HERMES_COMMIT], { cwd: hermesDir });
  run('git', ['checkout', '-q', 'FETCH_HEAD'], { cwd: hermesDir });
}
if (!existsSync(uv)) {
  console.log('[setup] installing uv into .tools/');
  run(python, ['-m', 'venv', join(ROOT, '.tools')]);
  run(toolsPy, ['-m', 'pip', 'install', '-q', 'uv']);
}
// Hermes exact-pins its dependencies in uv.lock; plain pip cannot resolve them.
console.log('[setup] installing Hermes dependencies from uv.lock');
run(uv, ['sync', '--frozen', '--python', python], { cwd: hermesDir });
console.log('[setup] done');
