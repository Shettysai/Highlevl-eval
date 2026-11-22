import { Injectable, NotFoundException } from '@nestjs/common';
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
