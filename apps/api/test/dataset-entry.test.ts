import { afterEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DatasetEntryInput, LoadedSuite, SuitesService } from '../src/suites/suites.service';

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true }); });
const input = (): DatasetEntryInput => ({
  title: 'Synthetic new enquiry', difficulty: 'medium', lead: '  From: Example\nMessage: Synthetic input.\n',
  expected: { name: ['Example', 'Example', 'Alias'], company: 'Example Co', score: 'warm', channel: 'email', reply: { send: true, mustMention: ['Sam'] } },
});

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-dataset-entry-')); dirs.push(dir);
  const leads = path.join(dir, 'leads'); fs.mkdirSync(leads);
  const original = JSON.stringify({ id: 'existing', ...input() });
  fs.writeFileSync(path.join(leads, 'existing.json'), original);
  const service = new SuitesService();
  vi.spyOn(service, 'get').mockImplementation(() => ({ id: 'synthetic', dir,
    leads: fs.readdirSync(leads).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(fs.readFileSync(path.join(leads, f), 'utf8'))),
  }) as LoadedSuite);
  return { service, dir, leads, original };
}

describe('new dataset entries', () => {
  it('persists a complete case, preserves exact input and leaves existing cases untouched', () => {
    const { service, leads, original } = fixture();
    const { entry, suite } = service.addDatasetEntry('synthetic', input());
    expect(entry.id).toMatch(/^case-[a-f0-9-]{36}$/);
    expect(entry.lead).toBe(input().lead);
    expect(entry.expected.name).toEqual(['Example', 'Alias']);
    expect(suite.leads).toHaveLength(2);
    expect(JSON.parse(fs.readFileSync(path.join(leads, entry.id + '.json'), 'utf8'))).toEqual(entry);
    expect(fs.readFileSync(path.join(leads, 'existing.json'), 'utf8')).toBe(original);
    expect(fs.readdirSync(leads).every((f) => f.endsWith('.json'))).toBe(true);
  });

  it('generates safe unique IDs regardless of an extra client-supplied ID', () => {
    const { service, leads } = fixture();
    const a = service.addDatasetEntry('synthetic', { ...input(), id: '../../outside' } as DatasetEntryInput);
    const b = service.addDatasetEntry('synthetic', input());
    expect(a.entry.id).not.toEqual(b.entry.id);
    expect(fs.readdirSync(leads)).toHaveLength(3);
  });

  it('accepts a no-contact case with no reply or required mentions', () => {
    const { service } = fixture(); const body = input();
    body.expected.channel = 'none'; body.expected.reply = { send: false };
    expect(service.addDatasetEntry('synthetic', body).entry.expected.reply).toEqual({ send: false });
  });

  it.each([
    { label: 'blank title', edit: (b: DatasetEntryInput) => { b.title = ' '; } },
    { label: 'blank input', edit: (b: DatasetEntryInput) => { b.lead = ''; } },
    { label: 'oversized input', edit: (b: DatasetEntryInput) => { b.lead = 'x'.repeat(20_001); } },
    { label: 'missing names', edit: (b: DatasetEntryInput) => { b.expected.name = []; } },
    { label: 'missing company', edit: (b: DatasetEntryInput) => { b.expected.company = ''; } },
    { label: 'invalid score', edit: (b: DatasetEntryInput) => { b.expected.score = 'invalid' as never; } },
    { label: 'invalid channel', edit: (b: DatasetEntryInput) => { b.expected.channel = 'invalid' as never; } },
    { label: 'reply to no-contact lead', edit: (b: DatasetEntryInput) => { b.expected.channel = 'none'; } },
    { label: 'mentions without reply', edit: (b: DatasetEntryInput) => { b.expected.reply.send = false; } },
  ])('rejects $label before publishing a file', ({ edit }) => {
    const { service, leads } = fixture(); const body = input(); edit(body);
    expect(() => service.addDatasetEntry('synthetic', body)).toThrow();
    expect(fs.readdirSync(leads)).toEqual(['existing.json']);
  });
});
