// Collect notices from the modules Rollup actually included. Group identical
// texts without losing a package name or its resolved version.
import { readdir, readFile } from 'node:fs/promises';
import { isAbsolute, join } from 'node:path';

export async function notices(modules) {
  const directories = new Set();
  for (const [id, info] of Object.entries(modules)) {
    if (!isAbsolute(id) || !info.renderedLength) continue;
    const match = id.replaceAll('\\', '/').match(/^(.+\/node_modules\/(?:@[^/]+\/)?[^/]+)\//);
    if (match) directories.add(match[1]);
  }
  if (!directories.size) throw new Error('No bundled dependencies found.');
  const groups = new Map();
  for (const directory of directories) {
    const { name, version } = JSON.parse(await readFile(join(directory, 'package.json')));
    const file = (await readdir(directory)).find(entry => /^licen[cs]e(-\w+)?(\.(md|txt))?$/i.test(entry));
    if (!file) throw new Error(`${name} ${version} ships no license file.`);
    const text = (await readFile(join(directory, file), 'utf8')).trim().replace(/[ \t]+$/gm, '').replaceAll('\r\n', '\n');
    if (!text) throw new Error(`Missing license for ${name}`);
    if (!groups.has(text)) groups.set(text, []);
    groups.get(text).push(`${name}@${version}`);
  }
  const sections = [...groups].map(([text, names]) => names.sort().join('\n') + '\n\n' + text);
  const original = await readFile(new URL('./LICENSE', import.meta.url), 'utf8');
  return [original.trim(), ...sections.sort()].join('\n\n---\n\n') + '\n';
}
