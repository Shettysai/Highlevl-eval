import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Subject } from 'rxjs';
import { DbService, ExperimentRow, RunRow } from '../db/db.service';
import { HermesRunnerService } from '../runs/hermes-runner.service';
import { parseResult, runChecks, summarise } from '../scoring/checks';
import { JudgeService } from '../scoring/judge.service';
import { pairedCompare, wilson } from '../stats/stats';
import { LoadedSuite, SuitesService } from '../suites/suites.service';
import { AgentConfig, CHECK_IDS, CheckResult, JudgeResult } from '../types';
import { validModelId } from './models.service';

export interface CreateExperimentDto {
  name?: string;
  suiteId: string;
  configIds: string[];
  repeats: number;
  judge: boolean;
  variants?: VariantInput[];
  leadIds?: string[];
}

interface VariantInput {
  id: string;
  model: string;
  memory: boolean;
  skill: string | null;
  skillMode?: 'discover' | 'preload';
}

function resolveVariants(suite: LoadedSuite, variants: VariantInput[] | undefined): AgentConfig[] {
  const inputs = variants === undefined ? [] : variants;
  if (!Array.isArray(inputs) || inputs.length > 12) throw new BadRequestException('provide at most 12 custom variants');
  const seen = new Set(suite.configs.map((c) => c.id));
  return inputs.map((v, i) => {
    if (!v || typeof v.id !== 'string' || !/^custom-[a-z0-9-]{1,40}$/.test(v.id) || seen.has(v.id))
      throw new BadRequestException('invalid or duplicate custom variant ID');
    seen.add(v.id);
    if (!validModelId(v.model)) throw new BadRequestException('enter a valid OpenAI model ID (up to 200 characters)');
    if (typeof v.memory !== 'boolean' || (v.memory && !suite.memorySeed)) throw new BadRequestException('invalid memory setting');
    if (v.skill !== null && (typeof v.skill !== 'string' || !Object.hasOwn(suite.skillFiles, v.skill)))
      throw new BadRequestException('skill is not available for this suite');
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
  configId: string;
  leadId: string;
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
    private readonly suites: SuitesService,
    private readonly runner: HermesRunnerService,
    private readonly judge: JudgeService,
  ) {}

  create(dto: CreateExperimentDto) {
    const original = this.suites.get(dto.suiteId);
    if (dto.leadIds !== undefined && (!Array.isArray(dto.leadIds) || !dto.leadIds.length
      || dto.leadIds.some((id) => typeof id !== 'string' || !original.leads.some((lead) => lead.id === id))))
      throw new BadRequestException('Select at least one task from this eval suite.');
    const suite = { ...original, configs: [...original.configs, ...resolveVariants(original, dto.variants)],
      leads: dto.leadIds === undefined ? original.leads : original.leads.filter((lead) => dto.leadIds!.includes(lead.id)) };
    const ids = [...new Set(dto.configIds ?? [])];
    if (ids.length < 1) throw new BadRequestException('pick at least one configuration');
    for (const id of ids) if (!suite.configs.some((c) => c.id === id)) throw new BadRequestException(`unknown config ${id}`);
    const repeats = Math.trunc(Number(dto.repeats));
    if (!(repeats >= 1 && repeats <= 20)) throw new BadRequestException('repeats must be 1-20');

    const exp: ExperimentRow = {
      id: randomUUID().slice(0, 8),
      name: dto.name?.trim() || ids.map((id) => suite.configs.find((c) => c.id === id)!.name).join(' vs '),
      suite_id: suite.id,
      config_ids: JSON.stringify(ids),
      repeats,
      judge: dto.judge && this.judge.available ? 1 : 0,
      status: 'running',
      created_at: new Date().toISOString(),
      finished_at: null,
    };
    this.db.insertExperiment(exp, ids.map((id) => suite.configs.find((c) => c.id === id)!), suite.leads);

    // Interleave configs so a partial experiment is still a fair comparison.
    const runIds: string[] = [];
    for (let r = 1; r <= repeats; r++)
      for (const lead of suite.leads)
        for (const configId of ids) {
          const id = `${exp.id}-${runIds.length + 1}`;
          this.db.insertRun({ id, experiment_id: exp.id, config_id: configId, lead_id: lead.id, repeat: r });
          runIds.push(id);
        }

    let remaining = runIds.length;
    for (const id of runIds)
      this.enqueue(async () => {
        await this.execute(id, suite, exp.judge === 1);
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

  private async execute(runId: string, suite: LoadedSuite, useJudge: boolean) {
    const row = this.db.getRun(runId)!;
    const config = suite.configs.find((c) => c.id === row.config_id)!;
    const lead = suite.leads.find((l) => l.id === row.lead_id)!;
    this.db.updateRun(runId, { status: 'running', started_at: new Date().toISOString() });
    this.emit(runId);
    try {
      const res = await this.runner.run(runId, suite, config, lead);
      const output = parseResult(res.rawOutput);
      const checks = runChecks(lead, output, suite.bookingLink);
      const { pass, score } = summarise(checks);
      let judge: JudgeResult | null = null;
      if (useJudge) {
        try {
          judge = await this.judge.grade(lead, String(output?.reply ?? ''));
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
        costUsd: r.perConfig.reduce((s, p) => s + p.costUsd, 0),
        headline: first ? { verdict: first.pass.verdict, diff: first.pass.diff } : null,
        rates: r.perConfig.map((p) => ({ name: p.config.name, passRate: p.passRate, ci: p.ci, verdict: r.comparisons.find((c) => c.b === p.config.id)?.pass.verdict ?? null })),
      };
    });
  }

  run(id: string) {
    const r = this.db.getRun(id);
    if (!r) throw new NotFoundException(`run ${id} not found`);
    const exp = this.db.getExperiment(r.experiment_id)!;
    const suite = this.suites.get(exp.suite_id);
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
      lead: this.db.leadsFor(exp.id).find((l) => l.id === r.lead_id) ?? suite.leads.find((l) => l.id === r.lead_id) ?? null,
      config: (this.db.configsFor(exp.id).find((c) => c.id === r.config_id) ?? suite.configs.find((c) => c.id === r.config_id)) ?? null,
    };
  }

  /** Everything the results page needs, computed from stored runs. */
  results(id: string) {
    const e = this.db.getExperiment(id);
    if (!e) throw new NotFoundException(`experiment ${id} not found`);
    const original = this.suites.get(e.suite_id);
    const storedLeads = this.db.leadsFor(id);
    const suite = { ...original, leads: storedLeads.length ? storedLeads : original.leads };
    const configIds = JSON.parse(e.config_ids) as string[];
    const configs = new Map(suite.configs.map((c) => [c.id, c]));
    for (const config of this.db.configsFor(id)) configs.set(config.id, config);
    const runs = this.db.runsFor(id);
    const done = runs.filter((r) => r.status === 'done');
    const judgeOf = (r: RunRow) => (r.judge_json ? (JSON.parse(r.judge_json) as JudgeResult).score : null);
    const checksOf = (r: RunRow) => Object.fromEntries((JSON.parse(r.checks_json ?? '[]') as CheckResult[]).map((c) => [c.id, c.pass]));

    const perConfig = configIds.map((cid) => {
      const mine = runs.filter((r) => r.config_id === cid);
      const ok = done.filter((r) => r.config_id === cid);
      const k = ok.filter((r) => r.passed === 1).length;
      const judged = ok.map(judgeOf).filter((s): s is number => s != null);
      const checkRates = Object.fromEntries(
        CHECK_IDS.map((c) => [c, ok.length ? ok.filter((r) => checksOf(r)[c]).length / ok.length : null]),
      );
      return {
        config: configs.get(cid)!,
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

    // Compare every config against the first one, pairing on (lead, repeat).
    const key = (r: RunRow) => `${r.lead_id}#${r.repeat}`;
    const base = configIds[0];
    const baseRuns = new Map(done.filter((r) => r.config_id === base).map((r) => [key(r), r]));
    const comparisons = configIds.slice(1).map((cid) => {
      const pairs = done.filter((r) => r.config_id === cid && baseRuns.has(key(r))).map((b) => [baseRuns.get(key(b))!, b] as const);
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
        // Per-lead pass-rate change: shows where the difference comes from.
        byLead: suite.leads.map((l) => {
          const lp = pairs.filter(([a]) => a.lead_id === l.id);
          return {
            leadId: l.id,
            a: lp.length ? lp.filter(([a]) => a.passed === 1).length / lp.length : null,
            b: lp.length ? lp.filter(([, b]) => b.passed === 1).length / lp.length : null,
          };
        }),
      };
    });

    return {
      experiment: { ...fromRow(e), judgeAvailable: this.judge.available },
      suite: { id: suite.id, name: suite.name, description: suite.description },
      leads: suite.leads.map(({ id, title, difficulty }) => ({ id, title, difficulty })),
      configs: configIds.map((cid) => configs.get(cid)!),
      perConfig,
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
    suiteId: e.suite_id,
    configIds: JSON.parse(e.config_ids) as string[],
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
    configId: r.config_id,
    leadId: r.lead_id,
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
