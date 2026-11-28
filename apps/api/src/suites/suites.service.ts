import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { SUITES_DIR } from '../paths';
import { AgentConfig, Lead, Suite } from '../types';

export interface LoadedSuite extends Suite {
  dir: string;
  leads: Lead[];
  configs: AgentConfig[];
  skillFiles: Record<string, string>;
  memorySeed: string | null;
}

export interface SuiteContentUpdate {
  kind: 'prompt' | 'skill' | 'memory';
  skill?: string;
  content: string;
  originalContent: string | null;
}

export type DatasetEntryInput = Omit<Lead, 'id'>;

const readJson = <T>(file: string): T => JSON.parse(fs.readFileSync(file, 'utf8')) as T;
const jsonFiles = (dir: string) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort() : []);

/** Suites are folders on disk. They are read fresh on each request so edits show up without a restart. */
@Injectable()
export class SuitesService {
  list(): LoadedSuite[] {
    return fs
      .readdirSync(SUITES_DIR, { withFileTypes: true })
      .filter((d) => d.isDirectory() && fs.existsSync(path.join(SUITES_DIR, d.name, 'suite.json')))
      .map((d) => this.load(d.name));
  }

  get(id: string): LoadedSuite {
    if (!/^[a-z0-9-]+$/.test(id) || !fs.existsSync(path.join(SUITES_DIR, id, 'suite.json'))) throw new NotFoundException(`suite ${id} not found`);
    return this.load(id);
  }

  addDatasetEntry(id: string, input: DatasetEntryInput): { suite: LoadedSuite; entry: Lead } {
    const suite = this.get(id);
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
    string(input.lead, 'Input', 20_000);
    const lead = input.lead; // Keep the input text exactly as entered.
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
    const entry: Lead = {
      id: `case-${randomUUID()}`, title, difficulty: input.difficulty, lead,
      expected: { name, company, score: expected.score, channel: expected.channel,
        reply: { send: expected.reply.send, ...(mustMention.length ? { mustMention } : {}) } },
    };
    const dir = path.join(suite.dir, 'leads');
    fs.mkdirSync(dir, { recursive: true });
    const temp = path.join(dir, `.entry-${randomUUID()}.tmp`);
    const target = path.join(dir, `${entry.id}.json`);
    try {
      fs.writeFileSync(temp, JSON.stringify(entry, null, 2) + '\n', { flag: 'wx', mode: 0o644 });
      fs.linkSync(temp, target); // Atomic publication; never overwrites an existing test case.
    } finally {
      fs.rmSync(temp, { force: true });
    }
    return { suite: this.get(id), entry };
  }

  updateContent(id: string, edit: SuiteContentUpdate): LoadedSuite {
    const suite = this.get(id);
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
      current = suite.prompt;
      file = path.join(suite.dir, 'suite.json');
      value = JSON.stringify({ ...readJson<Record<string, unknown>>(file), prompt: value }, null, 2) + '\n';
    } else if (edit.kind === 'skill') {
      if (typeof edit.skill !== 'string' || !Object.hasOwn(suite.skillFiles, edit.skill))
        throw new BadRequestException('Choose an existing skill in this suite.');
      current = suite.skillFiles[edit.skill];
      file = path.join(suite.dir, 'skills', edit.skill, 'SKILL.md');
    } else {
      current = suite.memorySeed;
      file = path.join(suite.dir, 'memory', 'MEMORY.md');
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

  private load(id: string): LoadedSuite {
    const dir = path.join(SUITES_DIR, id);
    const suite = readJson<Suite>(path.join(dir, 'suite.json'));
    const leads = jsonFiles(path.join(dir, 'leads')).map((f) => readJson<Lead>(path.join(dir, 'leads', f)));
    const configs = jsonFiles(path.join(dir, 'configs')).map((f) => readJson<AgentConfig>(path.join(dir, 'configs', f)));
    const skillFiles: Record<string, string> = {};
    for (const c of configs)
      for (const s of c.skills) {
        const file = path.join(dir, 'skills', s, 'SKILL.md');
        if (!fs.existsSync(file)) throw new Error(`config ${c.id}: skill ${s} has no SKILL.md`);
        skillFiles[s] = fs.readFileSync(file, 'utf8');
      }
    const memFile = path.join(dir, 'memory', 'MEMORY.md');
    const memorySeed = fs.existsSync(memFile) ? fs.readFileSync(memFile, 'utf8') : null;
    // Baseline first: configs are sorted by file name, so put "baseline" at the front if present.
    configs.sort((a, b) => (a.id === 'baseline' ? -1 : b.id === 'baseline' ? 1 : 0));
    return { ...suite, dir, leads, configs, skillFiles, memorySeed };
  }
}
