export type Score = 'hot' | 'warm' | 'cold';
export type Channel = 'email' | 'phone' | 'sms' | 'none';

export interface Dataset {
  id: string;
  name: string;
  description: string;
  bookingLink: string;
  prompt: string;
}

export interface TestCase {
  id: string;
  title: string;
  difficulty: 'easy' | 'medium' | 'hard';
  input: string;
  expected: {
    /** Any of these first names is accepted. */
    name: string[];
    company: string;
    score: Score;
    channel: Channel;
    reply: { send: boolean; mustMention?: string[] };
  };
}

export interface AgentVariant {
  id: string;
  name: string;
  description: string;
  model: string;
  /** Skill paths relative to the dataset's skills/ folder, e.g. "sales/lead-qualification". */
  skills: string[];
  /**
   * preload: skill text goes into the system prompt (like `hermes -s <skill>`).
   * discover: skill is only installed; the agent must find it with its skills tools. Default preload.
   */
  skillMode?: 'preload' | 'discover';
  /** Seed the dataset's memory/MEMORY.md into the run's Hermes home. */
  memory: boolean;
  toolsets: string[];
}

export type CheckId = 'extraction' | 'label' | 'channel' | 'reply';
export const CHECK_IDS: CheckId[] = ['extraction', 'label', 'channel', 'reply'];

export interface CheckResult {
  id: CheckId;
  pass: boolean;
  reason: string;
}

export interface JudgeResult {
  score: number | null;
  reasoning: string;
  model: string;
  skipped?: string;
  costUsd?: number;
}

export type RunStatus = 'queued' | 'running' | 'done' | 'error';

export interface TraceStep {
  kind: 'user' | 'assistant' | 'tool_call' | 'tool_result';
  text: string;
  tool?: string;
}
