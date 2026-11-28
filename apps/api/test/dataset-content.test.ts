import { afterEach, describe, expect, it, vi } from 'vitest';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { LoadedDataset, DatasetsService } from '../src/datasets/datasets.service';

const dirs: string[] = [];
afterEach(() => { for (const dir of dirs.splice(0)) fs.rmSync(dir, { recursive: true, force: true }); });

function fixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eval-dataset-content-'));
  dirs.push(dir);
  const skill = 'sales/example';
  fs.mkdirSync(path.join(dir, 'skills', skill), { recursive: true });
  fs.writeFileSync(path.join(dir, 'dataset.json'), JSON.stringify({ id: 'example', prompt: 'Original prompt', bookingLink: 'https://example.test' }));
  fs.writeFileSync(path.join(dir, 'skills', skill, 'SKILL.md'), '# Original skill');
  const read = () => ({
    ...JSON.parse(fs.readFileSync(path.join(dir, 'dataset.json'), 'utf8')), dir,
    skillFiles: { [skill]: fs.readFileSync(path.join(dir, 'skills', skill, 'SKILL.md'), 'utf8') },
    memorySeed: fs.existsSync(path.join(dir, 'memory', 'MEMORY.md')) ? fs.readFileSync(path.join(dir, 'memory', 'MEMORY.md'), 'utf8') : null,
  }) as LoadedDataset;
  const service = new DatasetsService();
  vi.spyOn(service, 'get').mockImplementation(read);
  return { service, read, dir, skill };
}

describe('editable dataset content', () => {
  it('saves the prompt while preserving dataset metadata and skill content', () => {
    const { service, read } = fixture();
    service.updateContent('example', { kind: 'prompt', content: 'Updated prompt', originalContent: 'Original prompt' });
    expect(read()).toMatchObject({ prompt: 'Updated prompt', bookingLink: 'https://example.test', skillFiles: { 'sales/example': '# Original skill' } });
  });

  it('saves a skill and creates, edits, or clears the memory seed', () => {
    const { service, read, skill } = fixture();
    service.updateContent('example', { kind: 'skill', skill, content: '# Updated skill', originalContent: '# Original skill' });
    expect(read().skillFiles[skill]).toBe('# Updated skill');
    service.updateContent('example', { kind: 'memory', content: 'Synthetic customer context', originalContent: null });
    expect(read().memorySeed).toBe('Synthetic customer context');
    service.updateContent('example', { kind: 'memory', content: '', originalContent: 'Synthetic customer context' });
    expect(read().memorySeed).toBe('');
  });

  it('rejects stale edits without overwriting the newest content', () => {
    const { service, read } = fixture();
    service.updateContent('example', { kind: 'prompt', content: 'New version', originalContent: 'Original prompt' });
    expect(() => service.updateContent('example', { kind: 'prompt', content: 'Stale overwrite', originalContent: 'Original prompt' })).toThrow('changed since you opened it');
    expect(read().prompt).toBe('New version');
  });

  it.each(['../../outside', 'toString', 'sales/missing'])('rejects a skill outside the dataset: %s', (skill) => {
    const { service, read } = fixture();
    expect(() => service.updateContent('example', { kind: 'skill', skill, content: 'bad', originalContent: null })).toThrow('existing skill');
    expect(read().skillFiles['sales/example']).toBe('# Original skill');
  });

  it('rejects empty instructions and oversized edits', () => {
    const { service } = fixture();
    expect(() => service.updateContent('example', { kind: 'prompt', content: ' ', originalContent: 'Original prompt' })).toThrow('cannot be empty');
    expect(() => service.updateContent('example', { kind: 'memory', content: 'a'.repeat(50_001), originalContent: null })).toThrow('50,000');
  });
});
