import * as fs from 'node:fs';
import * as path from 'node:path';
import { isDeepStrictEqual } from 'node:util';

/** Preserve locally added cases when upgrading the old on-disk layout. */
export function migrateLegacyDatasetFiles(root: string): boolean {
  const legacy = path.join(root, 'suites');
  if (!fs.existsSync(legacy)) return false;
  const files: { target: string; content: Buffer; json: boolean }[] = [];
  function visit(dir: string) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const source = path.join(dir, entry.name);
      if (entry.isDirectory()) { visit(source); continue; }
      if (!entry.isFile()) throw new Error(`Cannot migrate non-file dataset entry: ${source}`);
      const parts = path.relative(legacy, source).split(path.sep);
      const isCase = parts[1] === 'leads' && source.endsWith('.json');
      const isMetadata = parts.length === 2 && parts[1] === 'suite.json';
      if (parts[1] === 'leads') parts[1] = 'test-cases';
      if (parts[1] === 'configs') parts[1] = 'variants';
      if (isMetadata) parts[1] = 'dataset.json';
      let content = fs.readFileSync(source);
      if (isCase || isMetadata) {
        const value = JSON.parse(content.toString('utf8'));
        if (isCase && Object.hasOwn(value, 'lead')) {
          if (Object.hasOwn(value, 'input') && value.input !== value.lead)
            throw new Error(`Conflicting input fields: ${source}`);
          value.input = value.lead;
          delete value.lead;
        }
        if (isMetadata && typeof value.prompt === 'string') value.prompt = value.prompt.replaceAll('lead.md', 'input.md');
        content = Buffer.from(JSON.stringify(value, null, 2) + '\n');
      }
      files.push({ target: path.join(root, 'datasets', ...parts), content, json: source.endsWith('.json') });
    }
  }
  visit(legacy);
  const matches = (file: typeof files[number]) => {
    const current = fs.readFileSync(file.target);
    return current.equals(file.content) || (file.json && isDeepStrictEqual(JSON.parse(current.toString()), JSON.parse(file.content.toString())));
  };
  // Preflight the whole tree before writing anything. A conflict preserves both trees.
  for (const file of files) {
    if (fs.existsSync(file.target) && !matches(file)) throw new Error(`Dataset migration conflict: ${file.target}. Original files preserved.`);
  }
  for (const file of files) {
    fs.mkdirSync(path.dirname(file.target), { recursive: true });
    if (!fs.existsSync(file.target)) fs.writeFileSync(file.target, file.content, { flag: 'wx' });
  }
  for (const file of files) if (!matches(file)) throw new Error(`Dataset migration verification failed: ${file.target}`);
  fs.rmSync(legacy, { recursive: true });
  return true;
}
