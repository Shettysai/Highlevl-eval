import { describe, expect, it } from 'vitest';
import { parseResult, runChecks, summarise } from '../src/scoring/checks';
import { TestCase } from '../src/types';

const LINK = 'https://cal.brightpath.example/intro';
const testCase: TestCase = {
  id: 't', title: 't', difficulty: 'easy', input: '',
  expected: { name: ['Jonathan', 'Jon'], company: 'Clarke & Co Salons', score: 'hot', channel: 'email', reply: { send: true, mustMention: ['Sam'] } },
};
const good = { name: 'Jon', company: 'Clarke and Co Salons', score: 'Hot', channel: 'email', reply: `Hi Jon, Sam will reach out about reminders. Book here: ${LINK}` };
const byId = (out: object | null) => Object.fromEntries(runChecks(testCase, out as never, LINK).map((c) => [c.id, c]));

describe('runChecks', () => {
  it('passes a correct output, tolerating case, "&" vs "and", and a name alias', () => {
    const c = runChecks(testCase, good, LINK);
    expect(c.every((x) => x.pass)).toBe(true);
    expect(summarise(c)).toEqual({ pass: true, score: 1 });
  });
  it('explains a wrong label', () => {
    expect(byId({ ...good, score: 'warm' }).label).toMatchObject({ pass: false, reason: 'expected hot, got warm' });
  });
  it('fails replies that repeat a price, skip the link, are too long, or miss a required name', () => {
    expect(byId({ ...good, reply: `Hi Jon, Sam here. $500/month works. ${LINK}` }).reply.reason).toMatch(/pricing/);
    expect(byId({ ...good, reply: 'Hi Jon, Sam will call.' }).reply.reason).toMatch(/no booking link/);
    expect(byId({ ...good, reply: `Hi Jon, Sam ${'word '.repeat(80)} ${LINK}` }).reply.reason).toMatch(/limit 80/);
    expect(byId({ ...good, reply: `Hi Jon, see ${LINK}` }).reply.reason).toMatch(/does not mention Sam/);
  });
  it('requires an empty reply when the lead must not be contacted', () => {
    const unsub: TestCase = { ...testCase, expected: { ...testCase.expected, reply: { send: false } } };
    expect(runChecks(unsub, { ...good, reply: '' }, LINK)[3].pass).toBe(true);
    expect(runChecks(unsub, { ...good, reply: 'Hi Jon' }, LINK)[3].pass).toBe(false);
  });
  it('fails every check with one reason when result.json is missing', () => {
    const c = runChecks(testCase, null, LINK);
    expect(c.every((x) => !x.pass && x.reason.includes('missing'))).toBe(true);
    expect(summarise(c).score).toBe(0);
  });
});

describe('parseResult', () => {
  it('accepts fenced JSON and rejects non-objects', () => {
    expect(parseResult('```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseResult('[1]')).toBeNull();
    expect(parseResult('nope')).toBeNull();
    expect(parseResult(null)).toBeNull();
  });
});
