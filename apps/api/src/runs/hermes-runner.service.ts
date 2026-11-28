import { Injectable, Logger } from '@nestjs/common';
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { HERMES_PYTHON, RUNNER_SCRIPT, RUNS_DIR } from '../paths';
import { LoadedDataset } from '../datasets/datasets.service';
import { AgentVariant, TestCase, TraceStep } from '../types';

export interface AgentRunResult {
  rawOutput: string | null;
  trace: TraceStep[];
  costUsd: number | null;
  inputTokens: number | null;
  outputTokens: number | null;
  apiCalls: number | null;
  durationS: number;
  finalResponse: string;
}

const RUN_TIMEOUT_MS = Number(process.env.RUN_TIMEOUT_MS ?? 180_000);
const clip = (s: string, n = 4000) => (s.length > n ? `${s.slice(0, n)}… [${s.length - n} more chars]` : s);

/**
 * Runs one test case under one variant in its own Hermes home and workspace.
 * Nothing is shared between runs: skills and memory are copied in only when the variant asks for them.
 */
@Injectable()
export class HermesRunnerService {
  private readonly log = new Logger(HermesRunnerService.name);

  async run(runId: string, dataset: LoadedDataset, variant: AgentVariant, testCase: TestCase): Promise<AgentRunResult> {
    const base = path.join(RUNS_DIR, runId);
    const home = path.join(base, 'home');
    const ws = path.join(base, 'workspace');
    fs.rmSync(base, { recursive: true, force: true });
    fs.mkdirSync(ws, { recursive: true });
    fs.mkdirSync(home, { recursive: true });

    for (const skill of variant.skills) {
      const dest = path.join(home, 'skills', skill);
      fs.mkdirSync(dest, { recursive: true });
      fs.writeFileSync(path.join(dest, 'SKILL.md'), dataset.skillFiles[skill]);
    }
    if (variant.memory && dataset.memorySeed) {
      fs.mkdirSync(path.join(home, 'memories'), { recursive: true });
      fs.writeFileSync(path.join(home, 'memories', 'MEMORY.md'), dataset.memorySeed);
    }
    fs.writeFileSync(path.join(ws, 'input.md'), testCase.input + '\n');

    const spec = {
      hermesHome: home,
      workspace: ws,
      model: variant.model,
      prompt: dataset.prompt,
      toolsets: variant.toolsets,
      memory: variant.memory,
      preloadSkills: (variant.skillMode ?? 'preload') === 'preload' ? variant.skills.map((s) => path.basename(s)) : [],
    };
    const started = Date.now();
    const { stdout, stderr, code } = await this.spawnRunner(spec);
    const durationS = (Date.now() - started) / 1000;
    fs.writeFileSync(path.join(base, 'runner.stderr.log'), stderr);

    const line = stdout.split('\n').find((l) => l.startsWith('__RESULT__'));
    if (!line) throw new Error(`runner exited ${code} without a result. stderr tail: ${stderr.slice(-800)}`);
    const out = JSON.parse(line.slice('__RESULT__'.length)) as Record<string, unknown>;

    const resultFile = path.join(ws, 'result.json');
    return {
      rawOutput: fs.existsSync(resultFile) ? fs.readFileSync(resultFile, 'utf8') : null,
      trace: toTrace((out.messages as unknown[]) ?? []),
      costUsd: num(out.estimated_cost_usd),
      inputTokens: num(out.prompt_tokens),
      outputTokens: num(out.completion_tokens),
      apiCalls: num(out.api_calls),
      durationS,
      finalResponse: String(out.final_response ?? ''),
    };
  }

  private spawnRunner(spec: object): Promise<{ stdout: string; stderr: string; code: number | null }> {
    return new Promise((resolve, reject) => {
      const child = spawn(HERMES_PYTHON, [RUNNER_SCRIPT, JSON.stringify(spec)], {
        env: { PATH: process.env.PATH, OPENAI_API_KEY: process.env.OPENAI_API_KEY, HOME: process.env.HOME, LANG: 'en_US.UTF-8' },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let stdout = '';
      let stderr = '';
      child.stdout.on('data', (d) => (stdout += d));
      child.stderr.on('data', (d) => (stderr += d));
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new Error(`run timed out after ${RUN_TIMEOUT_MS / 1000}s`));
      }, RUN_TIMEOUT_MS);
      child.on('error', (e) => {
        clearTimeout(timer);
        reject(new Error(`could not start Hermes (${HERMES_PYTHON}): ${e.message}. Run "npm run setup".`));
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        resolve({ stdout, stderr, code });
      });
    });
  }
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

interface Msg {
  role?: string;
  content?: unknown;
  tool_calls?: Array<{ function?: { name?: string; arguments?: string } }>;
  name?: string;
}

function text(content: unknown): string {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) return content.map((c) => (typeof c === 'string' ? c : (c as { text?: string }).text ?? '')).join('');
  return content == null ? '' : JSON.stringify(content);
}

/** Flatten Hermes' OpenAI-format messages into a readable step list. */
export function toTrace(messages: unknown[]): TraceStep[] {
  const steps: TraceStep[] = [];
  const pendingTools: string[] = [];
  for (const raw of messages as Msg[]) {
    if (raw.role === 'user') steps.push({ kind: 'user', text: clip(text(raw.content)) });
    else if (raw.role === 'assistant') {
      const t = text(raw.content).trim();
      if (t) steps.push({ kind: 'assistant', text: clip(t) });
      for (const tc of raw.tool_calls ?? []) {
        const tool = tc.function?.name ?? 'tool';
        pendingTools.push(tool);
        steps.push({ kind: 'tool_call', tool, text: clip(prettyArgs(tc.function?.arguments ?? '')) });
      }
    } else if (raw.role === 'tool') {
      steps.push({ kind: 'tool_result', tool: raw.name ?? pendingTools.shift(), text: clip(text(raw.content)) });
    }
  }
  return steps;
}

function prettyArgs(args: string) {
  try {
    return JSON.stringify(JSON.parse(args), null, 2);
  } catch {
    return args;
  }
}
