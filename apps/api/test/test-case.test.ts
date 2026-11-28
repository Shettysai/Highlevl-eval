import { afterEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { CreateTestCaseInput, LoadedDataset, DatasetsService } from '../src/datasets/datasets.service';

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true }); });
const input = (): CreateTestCaseInput => ({
  title: 'Synthetic new enquiry', difficulty: 'medium', input: '  From: Example\nMessage: Synthetic input.\n',
  expected: { name: ['Example', 'Example', 'Alias'], company: 'Example Co', score: 'warm', channel: 'email', reply: { send: true, mustMention: ['Sam'] } },
});

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-dataset-entry-')); dirs.push(dir);
  const testCases = path.join(dir, 'test-cases'); fs.mkdirSync(testCases);
  const original = JSON.stringify({ id: 'existing', ...input() });
  fs.writeFileSync(path.join(testCases, 'existing.json'), original);
  const service = new DatasetsService();
  vi.spyOn(service, 'get').mockImplementation(() => ({ id: 'synthetic', dir,
    testCases: fs.readdirSync(testCases).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(testCases, f), 'utf8'))),
  }) as LoadedDataset);
  return { service, dir, testCases, original };
}

describe('new dataset entries', () => {
  it('persists a complete case, preserves exact input and leaves existing cases untouched', () => {
    const { service, testCases, original } = fixture();
    const { entry, dataset } = service.addTestCase('synthetic', input());
    expect(entry.id).toMatch(/^case-[a-f0-9-]{36}$/);
    expect(entry.input).toBe(input().input);
    expect(entry.expected.name).toEqual(['Example', 'Alias']);
    expect(dataset.testCases).toHaveLength(2);
    expect(JSON.parse(fs.readFileSync(path.join(testCases, entry.id + '.json'), 'utf8'))).toEqual(entry);
    expect(fs.readFileSync(path.join(testCases, 'existing.json'), 'utf8')).toBe(original);
    expect(fs.readdirSync(testCases).every((f) => f.endsWith('.json'))).toBe(true);
  });

  it('generates safe unique IDs regardless of an extra client-supplied ID', () => {
    const { service, testCases } = fixture();
    const a = service.addTestCase('synthetic', { ...input(), id: '../../outside' } as CreateTestCaseInput);
    const b = service.addTestCase('synthetic', input());
    expect(a.entry.id).not.toEqual(b.entry.id);
    expect(fs.readdirSync(testCases)).toHaveLength(3);
  });

  it('accepts a no-contact case with no reply or required mentions', () => {
    const { service } = fixture(); const body = input();
    body.expected.channel = 'none'; body.expected.reply = { send: false };
    expect(service.addTestCase('synthetic', body).entry.expected.reply).toEqual({ send: false });
  });

  it.each([
    { label: 'blank title', edit: (b: CreateTestCaseInput) => { b.title = ' '; } },
    { label: 'blank input', edit: (b: CreateTestCaseInput) => { b.input = ''; } },
    { label: 'oversized input', edit: (b: CreateTestCaseInput) => { b.input = 'x'.repeat(20_001); } },
    { label: 'missing names', edit: (b: CreateTestCaseInput) => { b.expected.name = []; } },
    { label: 'missing company', edit: (b: CreateTestCaseInput) => { b.expected.company = ''; } },
    { label: 'invalid score', edit: (b: CreateTestCaseInput) => { b.expected.score = 'invalid' as never; } },
    { label: 'invalid channel', edit: (b: CreateTestCaseInput) => { b.expected.channel = 'invalid' as never; } },
    { label: 'reply to no-contact testCase', edit: (b: CreateTestCaseInput) => { b.expected.channel = 'none'; } },
    { label: 'mentions without reply', edit: (b: CreateTestCaseInput) => { b.expected.reply.send = false; } },
  ])('rejects $label before publishing a file', ({ edit }) => {
    const { service, testCases } = fixture(); const body = input(); edit(body);
    expect(() => service.addTestCase('synthetic', body)).toThrow();
    expect(fs.readdirSync(testCases)).toEqual(['existing.json']);
  });
});
