import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Subject } from 'rxjs';
import { DbService, ExperimentRow, RunRow } from '../db/db.service';
import { HermesRunnerService } from '../runs/hermes-runner.service';
import { parseResult, runChecks, summarise } from '../scoring/checks';
import { JudgeService } from '../scoring/judge.service';
import { pairedCompare, wilson } from '../stats/stats';
import { LoadedDataset, DatasetsService } from '../datasets/datasets.service';
import { AgentVariant, CHECK_IDS, CheckResult, JudgeResult } from '../types';
import { validModelId } from './models.service';

export interface CreateExperimentDto {
  name?: string;
  datasetId: string;
  variantIds: string[];
  repeats: number;
  judge: boolean;
  variants?: AgentVariantInput[];
  testCaseIds?: string[];
}

interface AgentVariantInput {
  id: string;
  model: string;
  memory: boolean;
  skill: string | null;
  skillMode?: 'discover' | 'preload';
}

function resolveVariants(dataset: LoadedDataset, variants: AgentVariantInput[] | undefined): AgentVariant[] {
  const inputs = variants === undefined ? [] : variants;
  if (!Array.isArray(inputs) || inputs.length > 12) throw new BadRequestException('provide at most 12 custom variants');
  const seen = new Set(dataset.variants.map((c) => c.id));
  return inputs.map((v, i) => {
    if (!v || typeof v.id !== 'string' || !/^custom-[a-z0-9-]{1,40}$/.test(v.id) || seen.has(v.id))
      throw new BadRequestException('invalid or duplicate custom variant ID');
    seen.add(v.id);
    if (!validModelId(v.model)) throw new BadRequestException('enter a valid OpenAI model ID (up to 200 characters)');
    if (typeof v.memory !== 'boolean' || (v.memory && !dataset.memorySeed)) throw new BadRequestException('invalid memory setting');
    if (v.skill !== null && (typeof v.skill !== 'string' || !Object.hasOwn(dataset.skillFiles, v.skill)))
      throw new BadRequestException('skill is not available for this dataset');
    if (v.skill !== null && v.skillMode !== 'discover' && v.skillMode !== 'preload')
      throw new BadRequestException('choose Install only or Preload for the selected skill');
    const label = v.skill === null ? 'No skill' : v.skillMode === 'discover' ? 'Install only' : 'Preload';
    return {
      id: v.id, name: `Variant ${i + 1}: ${v.model} · ${label}`, description: 'Custom experiment variant',
      model: v.model, memory: v.memory, skills: v.skill === null ? [] : [v.skill],
      ...(v.skill === null ? {} : { skillMode: v.skillMode }),
      toolsets: ['file', ...(v.skill === null ? [] : ['skills']), ...(v.memory ? ['memory'] : [])],
    };
  });
}

export interface RunEvent {
  experimentId: string;
  run: RunSummary;
}

export interface RunSummary {
  id: string;
  variantId: string;
  testCaseId: string;
  repeat: number;
  status: RunRow['status'];
  passed: boolean | null;
  score: number | null;
  checks: Record<string, boolean> | null;
  judgeScore: number | null;
  costUsd: number | null;
  durationS: number | null;
  error: string | null;
}

const CONCURRENCY = Math.max(1, Number(process.env.CONCURRENCY ?? 4));

@Injectable()
export class ExperimentsService {
  private readonly log = new Logger(ExperimentsService.name);
  readonly events = new Subject<RunEvent>();
  private queue: Array<() => Promise<void>> = [];
  private active = 0;

  constructor(
    private readonly db: DbService,
    private readonly datasets: DatasetsService,
    private readonly runner: HermesRunnerService,
    private readonly judge: JudgeService,
  ) {}

  create(dto: CreateExperimentDto) {
    const original = this.datasets.get(dto.datasetId);
    if (dto.testCaseIds !== undefined && (!Array.isArray(dto.testCaseIds) || !dto.testCaseIds.length
      || dto.testCaseIds.some((id) => typeof id !== 'string' || !original.testCases.some((testCase) => testCase.id === id))))
      throw new BadRequestException('Select at least one test case from this dataset.');
    const dataset = { ...original, variants: [...original.variants, ...resolveVariants(original, dto.variants)],
      testCases: dto.testCaseIds === undefined ? original.testCases : original.testCases.filter((testCase) => dto.testCaseIds!.includes(testCase.id)) };
    const ids = [...new Set(dto.variantIds ?? [])];
    if (ids.length < 1) throw new BadRequestException('pick at least one variant');
    for (const id of ids) if (!dataset.variants.some((c) => c.id === id)) throw new BadRequestException(`unknown variant ${id}`);
    const repeats = Math.trunc(Number(dto.repeats));
    if (!(repeats >= 1 && repeats <= 20)) throw new BadRequestException('repeats must be 1-20');

    const exp: ExperimentRow = {
      id: randomUUID().slice(0, 8),
      name: dto.name?.trim() || ids.map((id) => dataset.variants.find((c) => c.id === id)!.name).join(' vs '),
      dataset_id: dataset.id,
      variant_ids: JSON.stringify(ids),
      repeats,
      judge: dto.judge && this.judge.available ? 1 : 0,
      status: 'running',
      created_at: new Date().toISOString(),
      finished_at: null,
    };
    this.db.insertExperiment(exp, ids.map((id) => dataset.variants.find((c) => c.id === id)!), dataset.testCases);

    // Interleave variants so a partial experiment is still a fair comparison.
    const runIds: string[] = [];
    for (let r = 1; r <= repeats; r++)
      for (const testCase of dataset.testCases)
        for (const variantId of ids) {
          const id = `${exp.id}-${runIds.length + 1}`;
          this.db.insertRun({ id, experiment_id: exp.id, variant_id: variantId, test_case_id: testCase.id, repeat: r });
          runIds.push(id);
        }

    let remaining = runIds.length;
    for (const id of runIds)
      this.enqueue(async () => {
        await this.execute(id, dataset, exp.judge === 1);
        if (--remaining === 0) this.db.finishExperiment(exp.id);
      });
    return this.db.getExperiment(exp.id);
  }

  private enqueue(job: () => Promise<void>) {
    this.queue.push(job);
    this.pump();
  }

  private pump() {
    while (this.active < CONCURRENCY && this.queue.length) {
      const job = this.queue.shift()!;
      this.active++;
      job()
        .catch((e) => this.log.error(e))
        .finally(() => {
          this.active--;
          this.pump();
        });
    }
  }

  private async execute(runId: string, dataset: LoadedDataset, useJudge: boolean) {
    const row = this.db.getRun(runId)!;
    const variant = dataset.variants.find((c) => c.id === row.variant_id)!;
    const testCase = dataset.testCases.find((l) => l.id === row.test_case_id)!;
    this.db.updateRun(runId, { status: 'running', started_at: new Date().toISOString() });
    this.emit(runId);
    try {
      const res = await this.runner.run(runId, dataset, variant, testCase);
      const output = parseResult(res.rawOutput);
      const checks = runChecks(testCase, output, dataset.bookingLink);
      const { pass, score } = summarise(checks);
      let judge: JudgeResult | null = null;
      if (useJudge) {
        try {
          judge = await this.judge.grade(testCase, String(output?.reply ?? ''));
        } catch (e) {
          judge = { score: null, reasoning: '', model: '', skipped: `judge failed: ${(e as Error).message}` };
        }
      }
      this.db.updateRun(runId, {
        status: 'done',
        finished_at: new Date().toISOString(),
        duration_s: res.durationS,
        cost_usd: res.costUsd,
        input_tokens: res.inputTokens,
        output_tokens: res.outputTokens,
        api_calls: res.apiCalls,
        passed: pass ? 1 : 0,
        score,
        raw_output: res.rawOutput,
        output_json: output ? JSON.stringify(output) : null,
        checks_json: JSON.stringify(checks),
        judge_json: judge ? JSON.stringify(judge) : null,
        trace_json: JSON.stringify(res.trace),
      });
    } catch (e) {
      this.log.warn(`run ${runId} failed: ${(e as Error).message}`);
      this.db.updateRun(runId, { status: 'error', finished_at: new Date().toISOString(), error: (e as Error).message });
    }
    this.emit(runId);
  }

  private emit(runId: string) {
    const row = this.db.getRun(runId)!;
    this.events.next({ experimentId: row.experiment_id, run: toSummary(row) });
  }

  list() {
    return this.db.listExperiments().map((e) => {
      const r = this.results(e.id);
      const first = r.comparisons[0];
      return {
        ...fromRow(e),
        total: r.progress.total,
        finished: r.progress.finished,
        costUsd: r.perVariant.reduce((s, p) => s + p.costUsd, 0),
        headline: first ? { verdict: first.pass.verdict, diff: first.pass.diff } : null,
        rates: r.perVariant.map((p) => ({ name: p.variant.name, passRate: p.passRate, ci: p.ci, verdict: r.comparisons.find((c) => c.b === p.variant.id)?.pass.verdict ?? null })),
      };
    });
  }

  run(id: string) {
    const r = this.db.getRun(id);
    if (!r) throw new NotFoundException(`run ${id} not found`);
    const exp = this.db.getExperiment(r.experiment_id)!;
    const dataset = this.datasets.get(exp.dataset_id);
    return {
      ...toSummary(r),
      experimentId: r.experiment_id,
      experimentName: exp.name,
      startedAt: r.started_at,
      apiCalls: r.api_calls,
      inputTokens: r.input_tokens,
      outputTokens: r.output_tokens,
      rawOutput: r.raw_output,
      output: r.output_json ? JSON.parse(r.output_json) : null,
      checkResults: r.checks_json ? (JSON.parse(r.checks_json) as CheckResult[]) : [],
      judge: r.judge_json ? (JSON.parse(r.judge_json) as JudgeResult) : null,
      trace: r.trace_json ? JSON.parse(r.trace_json) : [],
      testCase: this.db.testCasesFor(exp.id).find((l) => l.id === r.test_case_id) ?? dataset.testCases.find((l) => l.id === r.test_case_id) ?? null,
      variant: (this.db.variantsFor(exp.id).find((c) => c.id === r.variant_id) ?? dataset.variants.find((c) => c.id === r.variant_id)) ?? null,
    };
  }

  /** Everything the results page needs, computed from stored runs. */
  results(id: string) {
    const e = this.db.getExperiment(id);
    if (!e) throw new NotFoundException(`experiment ${id} not found`);
    const original = this.datasets.get(e.dataset_id);
    const storedTestCases = this.db.testCasesFor(id);
    const dataset = { ...original, testCases: storedTestCases.length ? storedTestCases : original.testCases };
    const variantIds = JSON.parse(e.variant_ids) as string[];
    const variants = new Map(dataset.variants.map((c) => [c.id, c]));
    for (const variant of this.db.variantsFor(id)) variants.set(variant.id, variant);
    const runs = this.db.runsFor(id);
    const done = runs.filter((r) => r.status === 'done');
    const judgeOf = (r: RunRow) => (r.judge_json ? (JSON.parse(r.judge_json) as JudgeResult).score : null);
    const checksOf = (r: RunRow) => Object.fromEntries((JSON.parse(r.checks_json ?? '[]') as CheckResult[]).map((c) => [c.id, c.pass]));

    const perVariant = variantIds.map((cid) => {
      const mine = runs.filter((r) => r.variant_id === cid);
      const ok = done.filter((r) => r.variant_id === cid);
      const k = ok.filter((r) => r.passed === 1).length;
      const judged = ok.map(judgeOf).filter((s): s is number => s != null);
      const checkRates = Object.fromEntries(
        CHECK_IDS.map((c) => [c, ok.length ? ok.filter((r) => checksOf(r)[c]).length / ok.length : null]),
      );
      return {
        variant: variants.get(cid)!,
        total: mine.length,
        done: ok.length,
        errors: mine.filter((r) => r.status === 'error').length,
        passed: k,
        passRate: ok.length ? k / ok.length : null,
        ci: wilson(k, ok.length),
        meanScore: ok.length ? sum(ok.map((r) => r.score)) / ok.length : null,
        checkRates,
        costUsd: sum(mine.map((r) => r.cost_usd)),
        costPerRun: ok.length ? sum(ok.map((r) => r.cost_usd)) / ok.length : null,
        meanDurationS: ok.length ? sum(ok.map((r) => r.duration_s)) / ok.length : null,
        meanTokens: ok.length ? sum(ok.map((r) => (r.input_tokens ?? 0) + (r.output_tokens ?? 0))) / ok.length : null,
        judgeMean: judged.length ? judged.reduce((a, b) => a + b, 0) / judged.length : null,
        judgeN: judged.length,
      };
    });

    // Compare every variant against the first one, pairing on (testCase, repeat).
    const key = (r: RunRow) => `${r.test_case_id}#${r.repeat}`;
    const base = variantIds[0];
    const baseRuns = new Map(done.filter((r) => r.variant_id === base).map((r) => [key(r), r]));
    const comparisons = variantIds.slice(1).map((cid) => {
      const pairs = done.filter((r) => r.variant_id === cid && baseRuns.has(key(r))).map((b) => [baseRuns.get(key(b))!, b] as const);
      const metric = (f: (r: RunRow) => number | null) =>
        pairedCompare(pairs.map(([a, b]) => [f(a), f(b)]).filter((p): p is [number, number] => p[0] != null && p[1] != null));
      return {
        a: base,
        b: cid,
        pass: metric((r) => r.passed),
        score: metric((r) => r.score),
        checks: Object.fromEntries(CHECK_IDS.map((c) => [c, metric((r) => (checksOf(r)[c] ? 1 : 0))])),
        judge: metric((r) => {
          const s = judgeOf(r);
          return s == null ? null : (s - 1) / 4; // rescale 1-5 to 0-1 so it sits on the same axis
        }),
        // Per-test-case pass-rate change: shows where the difference comes from.
        byTestCase: dataset.testCases.map((l) => {
          const lp = pairs.filter(([a]) => a.test_case_id === l.id);
          return {
            testCaseId: l.id,
            a: lp.length ? lp.filter(([a]) => a.passed === 1).length / lp.length : null,
            b: lp.length ? lp.filter(([, b]) => b.passed === 1).length / lp.length : null,
          };
        }),
      };
    });

    return {
      experiment: { ...fromRow(e), judgeAvailable: this.judge.available },
      dataset: { id: dataset.id, name: dataset.name, description: dataset.description },
      testCases: dataset.testCases.map(({ id, title, difficulty }) => ({ id, title, difficulty })),
      variants: variantIds.map((cid) => variants.get(cid)!),
      perVariant,
      comparisons,
      runs: runs.map(toSummary),
      progress: { total: runs.length, finished: runs.filter((r) => r.status === 'done' || r.status === 'error').length },
    };
  }
}

const sum = (xs: Array<number | null>) => xs.reduce<number>((s, x) => s + (x ?? 0), 0);

function fromRow(e: ExperimentRow) {
  return {
    id: e.id,
    name: e.name,
    datasetId: e.dataset_id,
    variantIds: JSON.parse(e.variant_ids) as string[],
    repeats: e.repeats,
    judge: e.judge === 1,
    status: e.status,
    createdAt: e.created_at,
    finishedAt: e.finished_at,
  };
}

function toSummary(r: RunRow): RunSummary {
  return {
    id: r.id,
    variantId: r.variant_id,
    testCaseId: r.test_case_id,
    repeat: r.repeat,
    status: r.status,
    passed: r.passed == null ? null : r.passed === 1,
    score: r.score,
    checks: r.checks_json ? Object.fromEntries((JSON.parse(r.checks_json) as CheckResult[]).map((c) => [c.id, c.pass])) : null,
    judgeScore: r.judge_json ? (JSON.parse(r.judge_json) as JudgeResult).score : null,
    costUsd: r.cost_usd,
    durationS: r.duration_s,
    error: r.error,
  };
}
