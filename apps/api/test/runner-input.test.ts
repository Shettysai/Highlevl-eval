import { afterAll, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';

vi.mock('../src/paths', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  return { RUNS_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'eval-runner-input-')), HERMES_PYTHON: 'unused', RUNNER_SCRIPT: 'unused' };
});

import { RUNS_DIR } from '../src/paths';
import { HermesRunnerService } from '../src/runs/hermes-runner.service';
import { LoadedDataset } from '../src/datasets/datasets.service';
import { AgentVariant, TestCase } from '../src/types';

afterAll(() => fs.rmSync(RUNS_DIR, { recursive: true, force: true }));

it('provides the renamed input file and unchanged run settings to Hermes without calling a provider', async () => {
  const runner = new HermesRunnerService();
  const spawn = vi.fn(async () => ({ stdout: '__RESULT__{"messages":[]}', stderr: '', code: 0 }));
  Object.defineProperty(runner, 'spawnRunner', { value: spawn });
  const dataset = { prompt: 'Read input.md and write result.json', skillFiles: { 'sales/example': '# Synthetic skill' }, memorySeed: 'Synthetic memory' } as unknown as LoadedDataset;
  const variant: AgentVariant = { id: 'discover', name: 'Discover', description: '', model: 'synthetic', skills: ['sales/example'], skillMode: 'discover', toolsets: ['file', 'skills'], memory: false };
  const testCase = { id: 'case-1', input: '  Exact synthetic input\n' } as TestCase;
  await runner.run('synthetic-1', dataset, variant, testCase);
  const workspace = path.join(RUNS_DIR, 'synthetic-1/workspace');
  expect(fs.readFileSync(path.join(workspace, 'input.md'), 'utf8')).toBe(testCase.input + '\n');
  expect(fs.readdirSync(workspace)).toEqual(['input.md']);
  expect(fs.existsSync(path.join(RUNS_DIR, 'synthetic-1/home/skills/sales/example/SKILL.md'))).toBe(true);
  expect(spawn).toHaveBeenCalledWith(expect.objectContaining({ prompt: dataset.prompt, model: variant.model, toolsets: variant.toolsets, memory: false, preloadSkills: [], workspace }));
});
