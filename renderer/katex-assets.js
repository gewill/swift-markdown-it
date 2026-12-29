import { readFile } from 'node:fs/promises';

export const katexDist = new URL('./', import.meta.resolve('katex'));

export async function formulaStylesheet() {
  const css = await readFile(new URL('katex.min.css', katexDist), 'utf8');
  // The offline bundle ships WOFF2 only. Skip older fallback formats.
  return css.replace(/,url\(fonts\/[^)]+\.(?:woff|ttf)\) format\("(?:woff|truetype)"\)/g, '').trimEnd() + '\n';
}
