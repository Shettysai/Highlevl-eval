import { afterEach, describe, expect, it, vi } from 'vitest';
import { ModelsService } from '../src/experiments/models.service';
import { ExperimentsService } from '../src/experiments/experiments.service';
import { LoadedSuite, SuitesService } from '../src/suites/suites.service';
import { DbService } from '../src/db/db.service';
import { HermesRunnerService } from '../src/runs/hermes-runner.service';
import { JudgeService } from '../src/scoring/judge.service';

const suite = {
  id: 'synthetic', configs: [{ id: 'baseline', model: 'gpt-4.1-mini' }],
  leads: [], skillFiles: {}, memorySeed: null,
} as unknown as LoadedSuite;
const suites = { list: () => [suite], get: () => suite } as unknown as SuitesService;

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe('OpenAI model catalog', () => {
  it('loads account chat models, removes unrelated modalities, and caches requests', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'synthetic-key');
    const fetcher = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ data: [
      { id: 'gpt-5-mini' }, { id: 'o3' }, { id: 'gpt-4o-audio-preview' },
      { id: 'text-embedding-3-small' }, { id: 'gpt-image-1' }, { id: 'gpt-5-mini' },
    ] }) });
    vi.stubGlobal('fetch', fetcher);
    const service = new ModelsService(suites);
    const [one, two] = await Promise.all([service.list(), service.list()]);
    expect(one).toEqual({ models: ['gpt-4.1-mini', 'gpt-5-mini', 'o3'], source: 'openai', notice: null });
    expect(two).toEqual(one);
    await service.list();
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0]).toBe('https://api.openai.com/v1/models');
  });

  it('keeps suite models usable without exposing provider error details', async () => {
    vi.stubEnv('OPENAI_API_KEY', 'synthetic-key');
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('sensitive provider error')));
    const result = await new ModelsService(suites).list();
    expect(result.source).toBe('suite');
    expect(result.models).toEqual(['gpt-4.1-mini']);
    expect(result.notice).toContain('enter a model ID');
    expect(JSON.stringify(result)).not.toContain('sensitive');
  });

  it('does not call the provider when no key is configured', async () => {
    vi.stubEnv('OPENAI_API_KEY', '');
    const fetcher = vi.fn(); vi.stubGlobal('fetch', fetcher);
    expect((await new ModelsService(suites).list()).source).toBe('suite');
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe('custom experiment models', () => {
  function setup() {
    const db = { insertExperiment: vi.fn(), getExperiment: vi.fn(() => ({ id: 'test' })) };
    const service = new ExperimentsService(db as unknown as DbService, suites,
      {} as HermesRunnerService, { available: false } as JudgeService);
    return { db, service };
  }
  const dto = (model: unknown) => ({ suiteId: 'synthetic', configIds: ['custom-1'], repeats: 1, judge: false,
    variants: [{ id: 'custom-1', model: model as string, memory: false, skill: null }] });

  it('accepts and snapshots a model absent from suite presets', () => {
    const { service, db } = setup();
    service.create(dto('gpt-5-mini'));
    expect(db.insertExperiment.mock.calls[0][1][0]).toMatchObject({ model: 'gpt-5-mini', toolsets: ['file'] });
  });

  it.each(['', 'bad model', 'model\n', 'x'.repeat(201), null])('rejects malformed IDs before writing: %j', (id) => {
    const { service, db } = setup();
    expect(() => service.create(dto(id))).toThrow('valid OpenAI model ID');
    expect(db.insertExperiment).not.toHaveBeenCalled();
  });
});
