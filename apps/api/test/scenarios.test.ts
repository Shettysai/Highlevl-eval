import { describe, expect, it, vi } from 'vitest';
import { ExperimentsService } from '../src/experiments/experiments.service';
import { DbService, ExperimentRow } from '../src/db/db.service';
import { SuitesService, LoadedSuite } from '../src/suites/suites.service';
import { HermesRunnerService } from '../src/runs/hermes-runner.service';
import { JudgeService } from '../src/scoring/judge.service';
import { Lead } from '../src/types';

function setup() {
  const leads = ['first', 'second'].map((id) => ({ id, title: id, difficulty: 'easy', lead: 'Synthetic input',
    expected: { name: ['Example'], company: 'Example', score: 'hot', channel: 'email', reply: { send: true } } })) as Lead[];
  const suite = { id: 'example', name: 'Example', leads, configs: [
    { id: 'baseline', name: 'Baseline', model: 'gpt-4.1-mini', skills: [], toolsets: ['file'], memory: false },
  ], skillFiles: {}, memorySeed: null } as unknown as LoadedSuite;
  let experiment: ExperimentRow;
  let snapshot: Lead[] = [];
  const db = {
    insertExperiment: vi.fn((e: ExperimentRow, _configs: unknown, selected: Lead[]) => { experiment = e; snapshot = JSON.parse(JSON.stringify(selected)); }),
    getExperiment: vi.fn(() => experiment), insertRun: vi.fn(), configsFor: () => [],
    leadsFor: () => snapshot, runsFor: () => [],
  };
  const service = new ExperimentsService(db as unknown as DbService, { get: () => suite } as unknown as SuitesService,
    {} as HermesRunnerService, { available: false } as JudgeService);
  Object.defineProperty(service, 'enqueue', { value: vi.fn() }); // no models or persistent DB used
  return { db, service, suite };
}
const base = { suiteId: 'example', configIds: ['baseline'], repeats: 1, judge: false };

describe('selected scenarios', () => {
  it('runs only selected tasks, deduplicates selection and keeps expected-answer snapshots', () => {
    const { service, db, suite } = setup();
    const e = service.create({ ...base, leadIds: ['second', 'second'] });
    expect(db.insertRun).toHaveBeenCalledTimes(1);
    expect(db.insertRun.mock.calls[0][0]).toMatchObject({ lead_id: 'second' });
    suite.leads[1].title = 'Changed after experiment creation';
    expect(service.results(e!.id).leads).toEqual([{ id: 'second', title: 'second', difficulty: 'easy' }]);
  });
  it('keeps all tasks when no selection is provided', () => {
    const { service, db } = setup();
    service.create(base);
    expect(db.insertRun).toHaveBeenCalledTimes(2);
  });
  it.each([{ leadIds: [] }, { leadIds: ['unknown'] }])('rejects invalid selections before writing: %j', ({ leadIds }) => {
    const { service, db } = setup();
    expect(() => service.create({ ...base, leadIds })).toThrow('Select at least one task');
    expect(db.insertExperiment).not.toHaveBeenCalled();
  });
});
