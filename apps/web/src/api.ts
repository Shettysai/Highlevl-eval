export type CheckId = 'extraction' | 'label' | 'channel' | 'reply';
export const CHECKS: { id: CheckId; label: string; short: string }[] = [
  { id: 'extraction', label: 'Extraction', short: 'Ext' },
  { id: 'label', label: 'Lead label', short: 'Lbl' },
  { id: 'channel', label: 'Channel', short: 'Ch' },
  { id: 'reply', label: 'Reply rules', short: 'Rep' },
];

export interface AgentVariant {
  id: string; name: string; description: string; model: string; skills: string[]; skillMode?: 'preload' | 'discover'; memory: boolean; toolsets: string[];
}
export interface AgentVariantInput {
  id: string; model: string; memory: boolean; skill: string | null; skillMode?: 'discover' | 'preload';
}
export interface TestCase {
  id: string; title: string; difficulty: 'easy' | 'medium' | 'hard'; input: string;
  expected: { name: string[]; company: string; score: string; channel: string; reply: { send: boolean; mustMention?: string[] } };
}
export type CreateTestCaseInput = Omit<TestCase, 'id'>;
export interface Dataset {
  id: string; name: string; description: string; bookingLink: string; prompt: string;
  testCases: TestCase[]; variants: AgentVariant[]; skillFiles: Record<string, string>; memorySeed: string | null;
}
export interface DatasetContentUpdate {
  kind: 'prompt' | 'skill' | 'memory'; skill?: string; content: string; originalContent: string | null;
}
export interface Interval { low: number; high: number }
export type Verdict = 'better' | 'worse' | 'no-difference' | 'cant-tell';
export interface Paired {
  n: number; diff: number; ci: Interval; verdict: Verdict; wins: number; losses: number; ties: number; extraPairsNeeded: number | null;
}
export interface RunSummary {
  id: string; variantId: string; testCaseId: string; repeat: number; status: 'queued' | 'running' | 'done' | 'error';
  passed: boolean | null; score: number | null; checks: Record<CheckId, boolean> | null; judgeScore: number | null;
  costUsd: number | null; durationS: number | null; error: string | null;
}
export interface PerVariant {
  variant: AgentVariant; total: number; done: number; errors: number; passed: number; passRate: number | null; ci: Interval;
  meanScore: number | null; checkRates: Record<CheckId, number | null>; costUsd: number; costPerRun: number | null;
  meanDurationS: number | null; meanTokens: number | null; judgeMean: number | null; judgeN: number;
}
export interface Comparison {
  a: string; b: string; pass: Paired; score: Paired; checks: Record<CheckId, Paired>; judge: Paired;
  byTestCase: { testCaseId: string; a: number | null; b: number | null }[];
}
export interface ExperimentInfo {
  id: string; name: string; datasetId: string; variantIds: string[]; repeats: number; judge: boolean;
  status: 'running' | 'done'; createdAt: string; finishedAt: string | null;
}
export interface Results {
  experiment: ExperimentInfo & { judgeAvailable: boolean };
  dataset: { id: string; name: string; description: string };
  testCases: { id: string; title: string; difficulty: string }[];
  variants: AgentVariant[];
  perVariant: PerVariant[];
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
  trace: TraceStep[]; testCase: TestCase | null; variant: AgentVariant | null;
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
  models: () => http<{ models: string[]; source: 'openai' | 'dataset'; notice: string | null }>('/api/models'),
  datasets: () => http<(Dataset & { skills: string[] })[]>('/api/datasets'),
  dataset: (id: string) => http<Dataset>(`/api/datasets/${id}`),
  addTestCase: (id: string, body: CreateTestCaseInput) =>
    http<{ dataset: Dataset; entry: TestCase }>(`/api/datasets/${id}/test-cases`, { method: 'POST', body: JSON.stringify(body) }),
  updateDatasetContent: (id: string, body: DatasetContentUpdate) =>
    http<Dataset>(`/api/datasets/${id}/content`, { method: 'PATCH', body: JSON.stringify(body) }),
  experiments: () => http<ExperimentListItem[]>('/api/experiments'),
  results: (id: string) => http<Results>(`/api/experiments/${id}`),
  run: (id: string) => http<RunDetail>(`/api/runs/${id}`),
  create: (body: { name?: string; datasetId: string; variantIds: string[]; repeats: number; judge: boolean; variants?: AgentVariantInput[]; testCaseIds?: string[] }) =>
    http<{ id: string }>('/api/experiments', { method: 'POST', body: JSON.stringify(body) }),
  events: (id: string) => new EventSource(`/api/experiments/${id}/events`),
};

export const pct = (x: number | null | undefined, digits = 0) => (x == null ? '–' : `${(x * 100).toFixed(digits)}%`);
export const pts = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : '±'}${Math.abs(x * 100).toFixed(0)} pts`;
export const usd = (x: number | null | undefined) => (x == null ? '–' : x < 0.01 ? `$${x.toFixed(4)}` : `$${x.toFixed(2)}`);
export const secs = (x: number | null | undefined) => (x == null ? '–' : `${x.toFixed(1)}s`);
export const VARIANT_COLORS = ['var(--variant-a)', 'var(--variant-b)', 'var(--variant-c)', 'var(--variant-d)', 'var(--variant-e)'];
export const VERDICT_META: Record<Verdict, { label: string; color: string; soft: string }> = {
  better: { label: 'Better', color: 'var(--pass)', soft: 'var(--pass-soft)' },
  worse: { label: 'Worse', color: 'var(--fail)', soft: 'var(--fail-soft)' },
  'no-difference': { label: 'No difference', color: 'var(--neutral)', soft: 'var(--surface-2)' },
  'cant-tell': { label: "Can't tell yet", color: 'var(--warn)', soft: 'var(--warn-soft)' },
};
