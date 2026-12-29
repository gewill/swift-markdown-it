import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { formulaStylesheet } from './katex-assets.js';
import { notices } from './notices.js';
import { rollup } from 'rollup';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import commonjs from '@rollup/plugin-commonjs';
import json from '@rollup/plugin-json';
import terser from '@rollup/plugin-terser';

const resources = new URL('../Sources/MarkdownIt/Resources/web.bundle/', import.meta.url);
// The other build of linkify-it has class fields, which Safari 14.0 may not read.
const linkify = {
  name: 'linkify',
  resolveId: id => id === 'linkify-it' ? createRequire(import.meta.url).resolve(id) : null
};
const bundle = await rollup({
  input: fileURLToPath(new URL('./src/index.js', import.meta.url)),
  plugins: [json(), linkify, nodeResolve({ browser: true }), commonjs({ transformMixedEsModules: true })],
  onwarn(warning, warn) {
    if (warning.code === 'UNRESOLVED_IMPORT') throw new Error(warning.message);
    warn(warning);
  }
});

try {
  const { output } = await bundle.generate({
    format: 'umd',
    name: 'markdown',
    exports: 'named',
    banner: '/*! swift-markdown-it | See markdown.NOTICES.txt */',
    plugins: [terser({ maxWorkers: 1 })]
  });
  if (output.length !== 1 || output[0].imports.length || output[0].dynamicImports.length) {
    throw new Error('The offline preview requires one self-contained script.');
  }
  const files = {
    'markdown.min.js': output[0].code,
    'markdown.NOTICES.txt': await notices(output[0].modules),
    'katex.css': await formulaStylesheet()
  };
  for (const [name, content] of Object.entries(files)) {
    const target = new URL(name, resources);
    if (!process.argv.includes('--check')) {
      await writeFile(target, content);
    } else if (await readFile(target, 'utf8') !== content) {
      throw new Error(`Stale ${name}. Run npm --prefix renderer run build.`);
    }
  }
} finally {
  await bundle.close();
}
