export type CheckId = 'extraction' | 'label' | 'channel' | 'reply';
export const CHECKS: { id: CheckId; label: string; short: string }[] = [
  { id: 'extraction', label: 'Extraction', short: 'Ext' },
  { id: 'label', label: 'Lead label', short: 'Lbl' },
  { id: 'channel', label: 'Channel', short: 'Ch' },
  { id: 'reply', label: 'Reply rules', short: 'Rep' },
];

export interface AgentConfig {
  id: string; name: string; description: string; model: string; skills: string[]; skillMode?: 'preload' | 'discover'; memory: boolean; toolsets: string[];
}
export interface ExperimentVariant {
  id: string; model: string; memory: boolean; skill: string | null; skillMode?: 'discover' | 'preload';
}
export interface Lead {
  id: string; title: string; difficulty: 'easy' | 'medium' | 'hard'; lead: string;
  expected: { name: string[]; company: string; score: string; channel: string; reply: { send: boolean; mustMention?: string[] } };
}
export type DatasetEntryInput = Omit<Lead, 'id'>;
export interface Suite {
  id: string; name: string; description: string; bookingLink: string; prompt: string;
  leads: Lead[]; configs: AgentConfig[]; skillFiles: Record<string, string>; memorySeed: string | null;
}
export interface SuiteContentUpdate {
  kind: 'prompt' | 'skill' | 'memory'; skill?: string; content: string; originalContent: string | null;
}
export interface Interval { low: number; high: number }
export type Verdict = 'better' | 'worse' | 'no-difference' | 'cant-tell';
export interface Paired {
  n: number; diff: number; ci: Interval; verdict: Verdict; wins: number; losses: number; ties: number; extraPairsNeeded: number | null;
}
export interface RunSummary {
  id: string; configId: string; leadId: string; repeat: number; status: 'queued' | 'running' | 'done' | 'error';
  passed: boolean | null; score: number | null; checks: Record<CheckId, boolean> | null; judgeScore: number | null;
  costUsd: number | null; durationS: number | null; error: string | null;
}
export interface PerConfig {
  config: AgentConfig; total: number; done: number; errors: number; passed: number; passRate: number | null; ci: Interval;
  meanScore: number | null; checkRates: Record<CheckId, number | null>; costUsd: number; costPerRun: number | null;
  meanDurationS: number | null; meanTokens: number | null; judgeMean: number | null; judgeN: number;
}
export interface Comparison {
  a: string; b: string; pass: Paired; score: Paired; checks: Record<CheckId, Paired>; judge: Paired;
  byLead: { leadId: string; a: number | null; b: number | null }[];
}
export interface ExperimentInfo {
  id: string; name: string; suiteId: string; configIds: string[]; repeats: number; judge: boolean;
  status: 'running' | 'done'; createdAt: string; finishedAt: string | null;
}
export interface Results {
  experiment: ExperimentInfo & { judgeAvailable: boolean };
  suite: { id: string; name: string; description: string };
  leads: { id: string; title: string; difficulty: string }[];
  configs: AgentConfig[];
  perConfig: PerConfig[];
  comparisons: Comparison[];
  runs: RunSummary[];
  progress: { total: number; finished: number };
}
export interface ExperimentListItem extends ExperimentInfo {
  total: number; finished: number; costUsd: number;
  headline: { verdict: Verdict; diff: number } | null;
  rates: { name: string; passRate: number | null; ci: Interval; verdict: Verdict | null }[];
}
export interface TraceStep { kind: 'user' | 'assistant' | 'tool_call' | 'tool_result'; text: string; tool?: string }
export interface RunDetail extends RunSummary {
  experimentId: string; experimentName: string; startedAt: string | null; apiCalls: number | null;
  inputTokens: number | null; outputTokens: number | null; rawOutput: string | null; output: Record<string, unknown> | null;
  checkResults: { id: CheckId; pass: boolean; reason: string }[];
  judge: { score: number | null; reasoning: string; model: string; skipped?: string } | null;
  trace: TraceStep[]; lead: Lead | null; config: AgentConfig | null;
}

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { headers: { 'content-type': 'application/json' }, ...init });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { message?: string }).message ?? `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  models: () => http<{ models: string[]; source: 'openai' | 'suite'; notice: string | null }>('/api/models'),
  suites: () => http<(Suite & { skills: string[] })[]>('/api/suites'),
  suite: (id: string) => http<Suite>(`/api/suites/${id}`),
  addDatasetEntry: (id: string, body: DatasetEntryInput) =>
    http<{ suite: Suite; entry: Lead }>(`/api/suites/${id}/entries`, { method: 'POST', body: JSON.stringify(body) }),
  updateSuiteContent: (id: string, body: SuiteContentUpdate) =>
    http<Suite>(`/api/suites/${id}/content`, { method: 'PATCH', body: JSON.stringify(body) }),
  experiments: () => http<ExperimentListItem[]>('/api/experiments'),
  results: (id: string) => http<Results>(`/api/experiments/${id}`),
  run: (id: string) => http<RunDetail>(`/api/runs/${id}`),
  create: (body: { name?: string; suiteId: string; configIds: string[]; repeats: number; judge: boolean; variants?: ExperimentVariant[]; leadIds?: string[] }) =>
    http<{ id: string }>('/api/experiments', { method: 'POST', body: JSON.stringify(body) }),
  events: (id: string) => new EventSource(`/api/experiments/${id}/events`),
};

export const pct = (x: number | null | undefined, digits = 0) => (x == null ? '–' : `${(x * 100).toFixed(digits)}%`);
export const pts = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : '±'}${Math.abs(x * 100).toFixed(0)} pts`;
export const usd = (x: number | null | undefined) => (x == null ? '–' : x < 0.01 ? `$${x.toFixed(4)}` : `$${x.toFixed(2)}`);
export const secs = (x: number | null | undefined) => (x == null ? '–' : `${x.toFixed(1)}s`);
export const CONFIG_COLORS = ['var(--cfg-a)', 'var(--cfg-b)', 'var(--cfg-c)', 'var(--cfg-d)', 'var(--cfg-e)'];
export const VERDICT_META: Record<Verdict, { label: string; color: string; soft: string }> = {
  better: { label: 'Better', color: 'var(--pass)', soft: 'var(--pass-soft)' },
  worse: { label: 'Worse', color: 'var(--fail)', soft: 'var(--fail-soft)' },
  'no-difference': { label: 'No difference', color: 'var(--neutral)', soft: 'var(--surface-2)' },
  'cant-tell': { label: "Can't tell yet", color: 'var(--warn)', soft: 'var(--warn-soft)' },
};
