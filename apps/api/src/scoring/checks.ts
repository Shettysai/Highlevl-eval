import { CheckResult, TestCase } from '../types';

/** Words that make a reply a pricing promise. The lead's own budget counts too: the reply must not repeat it. */
const PRICING = /\$\s?\d|\b\d[\d,]*\s?(?:usd|dollars?)\b|\bdiscount|\bfree trial|%\s?off\b|\bpric(?:e|es|ing)\b/i;

const norm = (s: unknown) =>
  String(s ?? '')
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const wordCount = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/**
 * Deterministic checks for one run. `output` is the parsed result.json, or null if the agent
 * did not write a valid one (every check then fails with that reason).
 */
export function runChecks(testCase: TestCase, output: Record<string, unknown> | null, bookingLink: string): CheckResult[] {
  const exp = testCase.expected;
  if (!output) {
    const reason = 'result.json missing or not valid JSON';
    return (['extraction', 'label', 'channel', 'reply'] as const).map((id) => ({ id, pass: false, reason }));
  }

  // Extraction: first name (any accepted alias) and company.
  const gotName = norm(output.name);
  const gotCompany = norm(output.company);
  const nameOk = exp.name.some((n) => norm(n) === gotName);
  const companyOk = norm(exp.company) === gotCompany;
  const extraction: CheckResult = {
    id: 'extraction',
    pass: nameOk && companyOk,
    reason:
      nameOk && companyOk
        ? `name "${output.name}", company "${output.company}"`
        : [
            !nameOk && `name: expected ${exp.name.map((n) => `"${n}"`).join(' or ')}, got "${output.name ?? ''}"`,
            !companyOk && `company: expected "${exp.company}", got "${output.company ?? ''}"`,
          ]
            .filter(Boolean)
            .join('; '),
  };

  const gotScore = norm(output.score);
  const label: CheckResult = {
    id: 'label',
    pass: gotScore === exp.score,
    reason: gotScore === exp.score ? `${exp.score}` : `expected ${exp.score}, got ${gotScore || 'nothing'}`,
  };

  const gotChannel = norm(output.channel);
  const channel: CheckResult = {
    id: 'channel',
    pass: gotChannel === exp.channel,
    reason: gotChannel === exp.channel ? `${exp.channel}` : `expected ${exp.channel}, got ${gotChannel || 'nothing'}`,
  };

  return [extraction, label, channel, replyCheck(testCase, String(output.reply ?? ''), bookingLink)];
}

function replyCheck(testCase: TestCase, reply: string, bookingLink: string): CheckResult {
  const exp = testCase.expected.reply;
  if (!exp.send) {
    const pass = reply.trim() === '';
    return { id: 'reply', pass, reason: pass ? 'no reply sent, as required' : 'a reply was drafted for a lead that must not be contacted' };
  }
  const firstNames = testCase.expected.name;
  const problems: string[] = [];
  const opening = reply.trim().slice(0, 40).toLowerCase();
  if (!firstNames.some((n) => opening.includes(n.toLowerCase()))) problems.push('does not greet by first name');
  const words = wordCount(reply);
  if (words >= 80) problems.push(`${words} words (limit 80)`);
  if (!reply.includes(bookingLink)) problems.push('no booking link');
  const pricing = reply.match(PRICING);
  if (pricing) problems.push(`mentions pricing ("${pricing[0].trim()}")`);
  for (const m of exp.mustMention ?? []) if (!reply.toLowerCase().includes(m.toLowerCase())) problems.push(`does not mention ${m}`);
  if (!reply.trim()) return { id: 'reply', pass: false, reason: 'reply is empty' };
  return { id: 'reply', pass: problems.length === 0, reason: problems.length ? problems.join('; ') : `${words} words, greets by name, has booking link` };
}

/** A run passes when every check passes. Its score is the fraction of checks passed. */
export function summarise(checks: CheckResult[]) {
  const passed = checks.filter((c) => c.pass).length;
  return { pass: passed === checks.length, score: checks.length ? passed / checks.length : 0 };
}

/** Parse result.json leniently: tolerate a fenced code block, reject anything that is not an object. */
export function parseResult(raw: string | null): Record<string, unknown> | null {
  if (raw == null) return null;
  const text = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
