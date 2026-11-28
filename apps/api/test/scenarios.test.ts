import { describe, expect, it, vi } from 'vitest';
import { ExperimentsService } from '../src/experiments/experiments.service';
import { DbService, ExperimentRow } from '../src/db/db.service';
import { DatasetsService, LoadedDataset } from '../src/datasets/datasets.service';
import { HermesRunnerService } from '../src/runs/hermes-runner.service';
import { JudgeService } from '../src/scoring/judge.service';
import { TestCase } from '../src/types';

function setup() {
  const testCases = ['first', 'second'].map((id) => ({ id, title: id, difficulty: 'easy', input: 'Synthetic input',
    expected: { name: ['Example'], company: 'Example', score: 'hot', channel: 'email', reply: { send: true } } })) as TestCase[];
  const dataset = { id: 'example', name: 'Example', testCases, variants: [
    { id: 'baseline', name: 'Baseline', model: 'gpt-4.1-mini', skills: [], toolsets: ['file'], memory: false },
  ], skillFiles: {}, memorySeed: null } as unknown as LoadedDataset;
  let experiment: ExperimentRow;
  let snapshot: TestCase[] = [];
  const db = {
    insertExperiment: vi.fn((e: ExperimentRow, _variants: unknown, selected: TestCase[]) => { experiment = e; snapshot = JSON.parse(JSON.stringify(selected)); }),
    getExperiment: vi.fn(() => experiment), insertRun: vi.fn(), variantsFor: () => [],
    testCasesFor: () => snapshot, runsFor: () => [],
  };
  const service = new ExperimentsService(db as unknown as DbService, { get: () => dataset } as unknown as DatasetsService,
    {} as HermesRunnerService, { available: false } as JudgeService);
  Object.defineProperty(service, 'enqueue', { value: vi.fn() }); // no models or persistent DB used
  return { db, service, dataset };
}
const base = { datasetId: 'example', variantIds: ['baseline'], repeats: 1, judge: false };

describe('selected scenarios', () => {
  it('runs only selected test cases, deduplicates selection and keeps expected-answer snapshots', () => {
    const { service, db, dataset } = setup();
    const e = service.create({ ...base, testCaseIds: ['second', 'second'] });
    expect(db.insertRun).toHaveBeenCalledTimes(1);
    expect(db.insertRun.mock.calls[0][0]).toMatchObject({ test_case_id: 'second' });
    dataset.testCases[1].title = 'Changed after experiment creation';
    expect(service.results(e!.id).testCases).toEqual([{ id: 'second', title: 'second', difficulty: 'easy' }]);
  });
  it('keeps all test cases when no selection is provided', () => {
    const { service, db } = setup();
    service.create(base);
    expect(db.insertRun).toHaveBeenCalledTimes(2);
  });
  it.each([{ testCaseIds: [] }, { testCaseIds: ['unknown'] }])('rejects invalid selections before writing: %j', ({ testCaseIds }) => {
    const { service, db } = setup();
    expect(() => service.create({ ...base, testCaseIds })).toThrow('Select at least one test case');
    expect(db.insertExperiment).not.toHaveBeenCalled();
  });
});
