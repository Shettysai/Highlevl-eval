import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { DATASETS_DIR, ROOT } from '../paths';
import { migrateLegacyDatasetFiles } from './legacy-layout';
import { AgentVariant, TestCase, Dataset } from '../types';

export interface LoadedDataset extends Dataset {
  dir: string;
  testCases: TestCase[];
  variants: AgentVariant[];
  skillFiles: Record<string, string>;
  memorySeed: string | null;
}

export interface DatasetContentUpdate {
  kind: 'prompt' | 'skill' | 'memory';
  skill?: string;
  content: string;
  originalContent: string | null;
}

export type CreateTestCaseInput = Omit<TestCase, 'id'>;

const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8')) as T;
const jsonFiles = (dir: string) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : []);

/** Datasets are folders on disk. They are read fresh on each request so edits show up without a restart. */
@Injectable()
export class DatasetsService {
  constructor() {
    migrateLegacyDatasetFiles(ROOT);
  }

  list(): LoadedDataset[] {
    return fs
      .readdirSync(DATASETS_DIR, { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(DATASETS_DIR, d.name, 'dataset.json')))
      .map((d) => this.load(d.name));
  }

  get(id: string): LoadedDataset {
    if (!/^[a-z0-9-]+$/.test(id) || !fs.existsSync(path.join(DATASETS_DIR, id, 'dataset.json'))) throw new NotFoundException(`dataset ${id} not found`);
    return this.load(id);
  }

  addTestCase(id: string, input: CreateTestCaseInput): { dataset: LoadedDataset; entry: TestCase } {
    const dataset = this.get(id);
    const string = (value: unknown, label: string, max: number): string => {
      if (typeof value !== 'string' || !value.trim() || value.length > max)
        throw new BadRequestException(`${label} is required (maximum ${max} characters).`);
      return value.trim();
    };
    const strings = (value: unknown, label: string, maxItems: number, maxLength: number, required: boolean): string[] => {
      if (!Array.isArray(value) || value.length > maxItems || (required && !value.length))
        throw new BadRequestException(`${label} must contain ${required ? '1' : '0'}–${maxItems} values.`);
      return [...new Set(value.map((v) => string(v, label, maxLength)))];
    };
    if (!input || typeof input !== 'object') throw new BadRequestException('Provide a test case.');
    const title = string(input.title, 'Title', 160);
    string(input.input, 'Input', 20_000);
    const inputText = input.input; // Keep the input text exactly as entered.
    if (!['easy', 'medium', 'hard'].includes(input.difficulty)) throw new BadRequestException('Choose a valid difficulty.');
    const expected = input.expected;
    if (!expected || typeof expected !== 'object') throw new BadRequestException('Provide expected output fields.');
    const name = strings(expected.name, 'Accepted first names', 10, 100, true);
    const company = string(expected.company, 'Expected company', 200);
    if (!['hot', 'warm', 'cold'].includes(expected.score)) throw new BadRequestException('Choose hot, warm or cold.');
    if (!['email', 'phone', 'sms', 'none'].includes(expected.channel)) throw new BadRequestException('Choose a valid contact channel.');
    if (!expected.reply || typeof expected.reply.send !== 'boolean') throw new BadRequestException('Choose whether a reply is expected.');
    const mustMention = strings(expected.reply.mustMention ?? [], 'Required mentions', 20, 160, false);
    if (expected.channel === 'none' && expected.reply.send) throw new BadRequestException('Channel none requires no reply.');
    if (!expected.reply.send && mustMention.length) throw new BadRequestException('Required mentions apply only when a reply is expected.');
    const entry: TestCase = {
      id: `case-${randomUUID()}`, title, difficulty: input.difficulty, input: inputText,
      expected: { name, company, score: expected.score, channel: expected.channel,
        reply: { send: expected.reply.send, ...(mustMention.length ? { mustMention } : {}) } },
    };
    const dir = path.join(dataset.dir, 'test-cases');
    fs.mkdirSync(dir, { recursive: true });
    const temp = path.join(dir, `.entry-${randomUUID()}.tmp`);
    const target = path.join(dir, `${entry.id}.json`);
    try {
      fs.writeFileSync(temp, JSON.stringify(entry, null, 2) + '\n', { flag: 'wx', mode: 0o644 });
      fs.linkSync(temp, target); // Atomic publication; never overwrites an existing test case.
    } finally {
      fs.rmSync(temp, { force: true });
    }
    return { dataset: this.get(id), entry };
  }

  updateContent(id: string, edit: DatasetContentUpdate): LoadedDataset {
    const dataset = this.get(id);
    if (!edit || !['prompt', 'skill', 'memory'].includes(edit.kind)
      || typeof edit.content !== 'string' || edit.content.length > 50_000
      || (edit.originalContent !== null && typeof edit.originalContent !== 'string'))
      throw new BadRequestException('Provide content and its original value (maximum 50,000 characters).');
    if (edit.kind !== 'memory' && !edit.content.trim())
      throw new BadRequestException('The prompt and skill cannot be empty.');

    let current: string | null;
    let file: string;
    let value = edit.content;
    if (edit.kind === 'prompt') {
      current = dataset.prompt;
      file = path.join(dataset.dir, 'dataset.json');
      value = JSON.stringify({ ...readJson<Record<string, unknown>>(file), prompt: value }, null, 2) + '\n';
    } else if (edit.kind === 'skill') {
      if (typeof edit.skill !== 'string' || !Object.hasOwn(dataset.skillFiles, edit.skill))
        throw new BadRequestException('Choose an existing skill in this dataset.');
      current = dataset.skillFiles[edit.skill];
      file = path.join(dataset.dir, 'skills', edit.skill, 'SKILL.md');
    } else {
      current = dataset.memorySeed;
      file = path.join(dataset.dir, 'memory', 'MEMORY.md');
    }
    if (current !== edit.originalContent)
      throw new ConflictException('This content changed since you opened it. Reload the latest version before saving.');

    fs.mkdirSync(path.dirname(file), { recursive: true });
    const temp = path.join(path.dirname(file), `.content-${randomUUID()}.tmp`);
    try {
      fs.writeFileSync(temp, value, { flag: 'wx', mode: fs.existsSync(file) ? fs.statSync(file).mode & 0o777 : 0o644 });
      fs.renameSync(temp, file);
    } finally {
      fs.rmSync(temp, { force: true });
    }
    return this.get(id);
  }

  private load(id: string): LoadedDataset {
    const dir = path.join(DATASETS_DIR, id);
    const dataset = readJson<Dataset>(path.join(dir, 'dataset.json'));
    const testCases = jsonFiles(path.join(dir, 'test-cases')).map((f) => readJson<TestCase>(path.join(dir, 'test-cases', f)));
    const variants = jsonFiles(path.join(dir, 'variants')).map((f) => readJson<AgentVariant>(path.join(dir, 'variants', f)));
    const skillFiles: Record<string, string> = {};
    for (const c of variants)
      for (const s of c.skills) {
        const file = path.join(dir, 'skills', s, 'SKILL.md');
        if (!fs.existsSync(file)) throw new Error(`variant ${c.id}: skill ${s} has no SKILL.md`);
        skillFiles[s] = fs.readFileSync(file, 'utf8');
      }
    const memFile = path.join(dir, 'memory', 'MEMORY.md');
    const memorySeed = fs.existsSync(memFile) ? fs.readFileSync(memFile, 'utf8') : null;
    // Baseline first: variants are sorted by file name, so put "baseline" at the front if present.
    variants.sort((a, b) => (a.id === 'baseline' ? -1 : b.id === 'baseline' ? 1 : 0));
    return { ...dataset, dir, testCases, variants, skillFiles, memorySeed };
  }
}
