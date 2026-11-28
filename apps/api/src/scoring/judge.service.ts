import { Injectable } from '@nestjs/common';
import { JudgeResult, TestCase } from '../types';

const MODEL = process.env.JUDGE_MODEL ?? 'claude-haiku-4-5';
// USD per million tokens for the default judge model. Used only to show judging cost next to agent cost.
const PRICE_IN = Number(process.env.JUDGE_PRICE_IN ?? 1);
const PRICE_OUT = Number(process.env.JUDGE_PRICE_OUT ?? 5);

const RUBRIC = `You grade the first reply a sales agent drafted for an inbound lead.
Score 1-5 on one question: does the reply address what this lead actually asked for, in a professional tone, without inventing facts?
5 = specific to the lead's need, professional, nothing invented.
4 = good, minor generic phrasing.
3 = polite but generic; could be sent to any lead.
2 = misses the lead's need, or awkward tone.
1 = wrong, rude, off-topic, invents facts, or just repeats the lead's words back.
Do not grade length, links, or formatting rules: other checks cover those.
Answer with JSON only: {"reasoning": "<one or two sentences>", "score": <1-5>}`;

/**
 * Reply-quality judge. A different model family from the agent (Claude grading GPT), temperature 0.
 * Its score is reported next to the pass rate and never changes pass/fail.
 */
@Injectable()
export class JudgeService {
  get available() {
    return Boolean(process.env.ANTHROPIC_API_KEY);
  }

  async grade(testCase: TestCase, reply: string): Promise<JudgeResult> {
    if (!testCase.expected.reply.send) return { score: null, reasoning: '', model: MODEL, skipped: 'no reply expected for this lead' };
    if (!reply.trim()) return { score: null, reasoning: '', model: MODEL, skipped: 'agent wrote no reply' };
    if (!this.available) return { score: null, reasoning: '', model: MODEL, skipped: 'ANTHROPIC_API_KEY not set' };

    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': process.env.ANTHROPIC_API_KEY!, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 300,
        temperature: 0,
        system: RUBRIC,
        messages: [{ role: 'user', content: `LEAD:\n${testCase.input}\n\nREPLY:\n${reply}` }],
      }),
    });
    if (!res.ok) throw new Error(`judge HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    const body = (await res.json()) as { content: Array<{ text?: string }>; usage?: { input_tokens: number; output_tokens: number } };
    const textOut = body.content.map((c) => c.text ?? '').join('');
    const match = textOut.match(/\{[\s\S]*\}/);
    const parsed = match ? (JSON.parse(match[0]) as { score?: number; reasoning?: string }) : {};
    const score = typeof parsed.score === 'number' && parsed.score >= 1 && parsed.score <= 5 ? parsed.score : null;
    const costUsd = body.usage ? (body.usage.input_tokens * PRICE_IN + body.usage.output_tokens * PRICE_OUT) / 1e6 : undefined;
    return { score, reasoning: parsed.reasoning ?? textOut, model: MODEL, costUsd };
  }
}
