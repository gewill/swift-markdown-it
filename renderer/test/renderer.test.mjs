import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { parse } from 'acorn';
import test from 'node:test';
import { JSDOM, VirtualConsole } from 'jsdom';
import { katexDist } from '../katex-assets.js';

// Run the browser bundle that ships in the Swift package, not the source. To
// compare with another build, name it in RENDERER_BASELINE.
const resources = new URL('../../Sources/MarkdownIt/Resources/web.bundle/', import.meta.url);
const bundle = fileURLToPath(new URL('markdown.min.js', resources));
const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url)));

function load(path, prepare = '') {
  const dom = new JSDOM('<!doctype html>', {
    runScripts: 'outside-only', url: 'https://preview.invalid/', virtualConsole: new VirtualConsole()
  });
  new Script(prepare).runInContext(dom.getInternalVMContext());
  new Script(readFileSync(path, 'utf8'), { filename: path }).runInContext(dom.getInternalVMContext());
  test.after(() => dom.window.close());
  return dom.window.markdown.default;
}

const candidate = load(bundle);
const baseline = process.env.RENDERER_BASELINE && load(resolve(process.env.RENDERER_BASELINE));

function render(source, options) {
  const html = candidate(source, options);
  if (baseline) assert.equal(html, baseline(source, options), source);
  return html;
}

const page = (source, options) => new JSDOM(render(source, options)).window.document.body;

test('Markdown becomes the HTML the stylesheet expects', () => {
  for (const [source, html] of [
    ['', ''],
    ['# A heading\n\n**strong**, *emphasis* and `code`.', '<h1>A heading</h1>\n<p><strong>strong</strong>, <em>emphasis</em> and <code>code</code>.</p>'],
    ['> quoted\n\n---\n\n1. first\n2. second', '<blockquote>\n<p>quoted</p>\n</blockquote>\n<hr>\n<ol>\n<li>first</li>\n<li>second</li>\n</ol>'],
    ['A [reference][id].\n\n[id]: https://example.com "Title"', '<p>A <a href="https://example.com" title="Title">reference</a>.</p>'],
    ['~~gone~~ 3~5天和6~7天', '<p><del>gone</del> 3~5天和6~7天</p>'],
    ['第一行 **粗体**\r\n第二行 😀\r\n', '<p>第一行 <strong>粗体</strong>\n第二行 😀</p>']
  ]) assert.equal(render(source), html, source);
});

test('tables, task lists and bare links work', () => {
  const root = page('| left | right |\n| :--- | ---: |\n| A | B |\n\n- [x] done\n- [ ] pending\n\nhttps://example.com。');
  assert.equal(root.querySelectorAll('table td').length, 2);
  assert.deepEqual(Array.from(root.querySelectorAll('input[type=checkbox]'), box => box.checked), [true, false]);
  assert.equal(root.querySelector('a').getAttribute('href'), 'https://example.com');
});

test('pairs of simple tags work, and anything else about them is text', () => {
  const html = source => page(source).querySelector('p').innerHTML;
  assert.equal(html('<u>one **two**</u> H<sub>2</sub>O <MARK>x</MARK> <kbd>a</kbd>'),
    '<u>one <strong>two</strong></u> H<sub>2</sub>O <mark>x</mark> <kbd>a</kbd>');
  assert.equal(html('**<u>a</u>** [<ins>b</ins>](https://a.com)'), '<strong><u>a</u></strong> <a href="https://a.com"><ins>b</ins></a>');
  for (const source of ['<u>open', 'close</u>', '</u>both<u>', '<u onclick="x">a', '`<u>a</u>`', '\\<u>a']) {
    assert.equal(page(source).querySelector('u'), null, source);
    assert.equal(page(source).textContent.trim(), source.replace(/[`\\]/g, ''), source);
  }
  assert.equal(html('**a<u>b**c</u>'), '<strong>a&lt;u&gt;b</strong>c&lt;/u&gt;');
  assert.equal(html('<u>a<sub>b</u>c</sub>'), '&lt;u&gt;a<sub>b&lt;/u&gt;c</sub>');
  assert.equal(page('![<u>a</u>](x.png)').querySelector('img').alt, '<u>a</u>');
  assert.equal(page('<u>'.repeat(5000) + 'a' + '</u>'.repeat(5000)).querySelectorAll('u').length, 1);
  assert.equal(page('<u>one\n\ntwo</u>').querySelector('u'), null);
});

test('raw HTML is text, apart from line breaks and simple tags', () => {
  const root = page('one<br>two <b>three</b>\n\n<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>');
  assert.equal(root.querySelectorAll('br').length, 1);
  assert.equal(root.querySelector('b,script,img'), null);
  for (const text of ['<b>three</b>', '<script>alert(1)</script>', '<img src=x onerror=alert(1)>']) {
    assert.ok(root.textContent.includes(text), text);
  }
});

test('addresses that could run something are not links', () => {
  for (const address of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'vbscript:x', 'data:text/html,x', 'file:///etc/passwd']) {
    assert.equal(page(`[go](${address})`).querySelector('a'), null, address);
  }
});

test('bare www. addresses end where they should', () => {
  for (const [source, address] of [
    ['www.example.com:8080/guide', 'www.example.com:8080/guide'], ['(www.example.com/a)', 'www.example.com/a'],
    ['www.example.com/wiki/Paris_(Texas)', 'www.example.com/wiki/Paris_(Texas)'], ['(www.example.com/a_(b)).', 'www.example.com/a_(b)'],
    ['<www.example.com/a>', 'www.example.com/a'], ['www.example.com: this', 'www.example.com'], ['看 www.example.com/a，好', 'www.example.com/a']
  ]) assert.equal(page(source).querySelector('a')?.getAttribute('href'), `http://${address}`, source);
});

test('source lines are right behind bare addresses and line breaks', () => {
  const linesOf = source => Array.from(page(source, { attribute: 'line' }).querySelectorAll('wbr'), mark => [mark.getAttribute('line'), mark.nextSibling.textContent.trim()]);
  assert.deepEqual(linesOf('x\nwww.example.com\na@b.co y\nz').filter(([, text]) => text), [['0', 'x'], ['1', 'www.example.com'], ['2', 'a@b.co'], ['2', 'y\nz']]);
  assert.ok(linesOf('x  \nwww.example.com\ny').some(([line, text]) => line === '1' && text === 'www.example.com'));
  assert.equal(page('a\n\n```math\nx\n```', { attribute: 'line' }).querySelector('div').getAttribute('line'), '2,5,-1');
});

test('pictures that come with the text are kept, of any kind', () => {
  for (const type of ['png', 'gif', 'bmp', 'avif', 'svg+xml']) assert.ok(page(`![a](data:image/${type};base64,AAAA)`).querySelector('img'), type);
  assert.equal(page('![a](data:text/html,x)').querySelector('img'), null);
});

test('the bundle starts and renders without what old systems lack', () => {
  const old = load(bundle, 'delete Object.hasOwn; delete Array.prototype.at; delete String.prototype.at; delete Array.prototype.findLast; delete globalThis.structuredClone;');
  for (const source of ['# Hello', '```js\nconst n = 1;\n```', 'a $$x_1$$ b[^1]\n\n[^1]: c', '| a |\n|---|\n| b |']) assert.equal(old(source), candidate(source));
  // Nothing here lowers the syntax, so what a dependency brings has to be old enough.
  for (const name of readdirSync(resources).filter(name => name.endsWith('.js'))) {
    assert.doesNotThrow(() => parse(readFileSync(new URL(name, resources), 'utf8'), { ecmaVersion: 2021 }), name);
  }
  // WebKit before iOS 16.4 cannot even read a script with a lookbehind.
  assert.doesNotMatch(readFileSync(bundle, 'utf8'), /\(\?<[=!]/);
});

test('footnote names ignore case and lead both ways', () => {
  const root = page('a[^Note] b[^note] c[^注]\n\n[^NOTE]: one\n[^注]: two\n\nd[^none] e[^constructor]');
  const links = Array.from(root.querySelectorAll('a'));
  assert.equal(links.length, 6);
  for (const link of links) assert.ok(root.ownerDocument.getElementById(link.getAttribute('href').slice(1)), link.outerHTML);
  assert.equal(root.querySelectorAll('.footnotes li').length, 2);
  const ids = Array.from(page('a[^n] b[^n] c[^n-2]\n\n[^n]: one\n[^n-2]: two').querySelectorAll('[id]'), element => element.id);
  assert.equal(new Set(ids).size, ids.length, ids.join());
  assert.ok(root.textContent.includes('d[^none] e[^constructor]'));
});

test('code is highlighted up to the limit the preview sets', () => {
  const code = page('```js\nconst n = 1;\n```');
  assert.ok(code.querySelector('pre code .token'));
  assert.equal(code.querySelector('code').textContent.trim(), 'const n = 1;');
  const unknown = page('```madeuplanguage\nconst n = 1;\n```');
  assert.equal(unknown.querySelector('.token'), null);
  assert.equal(unknown.querySelector('code').textContent.trim(), 'const n = 1;');
  const long = lines => page('```js\n' + 'const n = 1;\n'.repeat(lines) + '```', { maxCodeLines: 1000 });
  assert.ok(long(1000).querySelector('.token'));
  assert.equal(long(1001).querySelector('.token'), null);
});

test('KaTeX code and paired dollars are formulas', () => {
  for (const [source, count, displays] of [
    ['A `KaTeX:x^2`.', 1, 0], ['```katex\n\\frac{a}{b}\n```', 1, 1], ['before $$x_1$$ after', 1, 0], ['$$a_1$$', 1, 1],
    ['$$面积=长×宽$$', 1, 1], ['$$\nx_1\n\ny_1\n$$\n\nnext', 1, 1], ['> $$\n> x\n> $$', 1, 1], ['- $$\n  x\n  $$', 1, 1],
    ['花了 $$，还有 $$x_1$$', 1, 0]
  ]) {
    const root = page(source);
    assert.equal(root.querySelectorAll('.katex').length, count, source);
    assert.equal(root.querySelectorAll('.katex-display').length, displays, source);
  }
});

test('ordinary dollars stay text', () => {
  for (const source of [
    'cost $5 and $10', '花了$$，又花了$$', '人均 $$100$$ 元', 'cost $$5-$$10 today', '$$I am here$$',
    '$$\nDear diary 100% sure, tell nobody\n$$', 'price: $$~$$$', '$$$x$$$', 'T$$T T$$T', 'cd $$HOME/$$USER',
    '$$\nTo be or not to be\n$$', '`$$x$$`', '\\$$x$$', '![fee $$x$$](https://e.org/a.png)', 'https://e.org/$$id$$'
  ]) assert.ok(!render(source).includes('katex'), source);
});

test('an unfinished formula keeps the Markdown that follows', () => {
  for (const source of ['$$\n\n## after\n\n**kept**', '> $$\n> x\n\n## after\n\n**kept**', 'before $$x\n\n## after\n\n**kept**']) {
    const root = page(source);
    assert.ok(root.textContent.includes('$$'), source);
    assert.equal(root.querySelector('h2')?.textContent, 'after', source);
    assert.equal(root.querySelector('strong')?.textContent, 'kept', source);
    assert.equal(root.querySelector('.katex'), null, source);
  }
});

test('a document is never cut across a display formula', () => {
  const cuts = new Script(readFileSync(new URL('blocks.js', resources), 'utf8') + '\nmarkdownCuts').runInNewContext({});
  assert.equal(cuts('before\n\n$$\nx\n\ny\n$$\n\nafter'), null);
  assert.equal(cuts('> $$\n> x\n> $$'), null);
  assert.ok(Array.isArray(cuts('before $$x$$\n\nafter')));
});

test('repeated openings do not add up', () => {
  for (const text of ['$$open\n\n', '$$\n', '[^a', '![', '**a ', '<br', '`', '~~', '> ', '[^1]: ']) {
    const source = text.repeat(10000) + '\n\n## after';
    const start = performance.now();
    render(source);
    const time = performance.now() - start;
    assert.ok(time < 4000, `${JSON.stringify(text)} took ${Math.round(time)} ms`);
  }
});

test('the bundled formula stylesheet and fonts match the installed KaTeX', () => {
  const installed = JSON.parse(readFileSync(new URL('../package.json', katexDist)));
  assert.equal(installed.version, manifest.dependencies.katex);
  const css = readFileSync(new URL('katex.css', resources), 'utf8');
  const fonts = readdirSync(new URL('fonts/', resources)).filter(name => name.endsWith('.woff2'));
  assert.equal(fonts.length, 20);
  const urls = Array.from(css.matchAll(/url\(([^)]+)\)/g), match => match[1]);
  assert.deepEqual(urls.sort(), fonts.map(name => 'fonts/' + name).sort());
  for (const name of fonts) assert.deepEqual(readFileSync(new URL(`fonts/${name}`, resources)), readFileSync(new URL(`fonts/${name}`, katexDist)), name);
});

test('every bundled package has its license in the notices', () => {
  const notices = readFileSync(new URL('markdown.NOTICES.txt', resources), 'utf8');
  for (const [name, version] of Object.entries(manifest.dependencies)) assert.ok(notices.includes(`${name}@${version}`), name);
  assert.ok(notices.includes('punycode.js@'));
});

test('the README lists each direct dependency at its pinned version', () => {
  const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
  const table = readme.split('| Package | Version | Used for |')[1].split('\n\n')[0];
  const documented = Object.fromEntries(Array.from(table.matchAll(/\| \[`([^`]+)`\]\([^)]+\) \| ([\d.]+) \|/g), ([, name, version]) => [name, version]));
  assert.deepEqual(documented, manifest.dependencies, 'Update the dependency table in README.md');
});

test('the filter behind the parser holds by itself', () => {
  const dom = new JSDOM(readFileSync(new URL('index.html', resources), 'utf8'), {
    url: 'markdown-preview://preview/index.html', runScripts: 'outside-only', pretendToBeVisual: true, virtualConsole: new VirtualConsole()
  });
  try {
    dom.window.document.fonts = new dom.window.EventTarget(); // jsdom has no FontFaceSet.
    const context = dom.getInternalVMContext();
    for (const { src } of dom.window.document.scripts) {
      const name = new URL(src).pathname.slice(1);
      new Script(readFileSync(new URL(name, resources), 'utf8'), { filename: name }).runInContext(context);
      if (name === 'main.js') break; // The rest observes a layout, which jsdom does not have.
    }
    const root = dom.window.document.getElementById('__markdown_preview__');
    const run = code => new Script(code).runInContext(context);
    run('markdownPage.render')('one **two**\n\n<script>three</script>\n\n`KaTeX:\\href{https://example.com}{Link}`');
    assert.ok(root.querySelector('strong') && root.querySelector('.katex'));
    assert.equal(root.querySelector('script,a'), null);
    root.replaceChildren(run('sanitizeMarkdown')('<p onclick="x">a<script>b</script><a href="javascript:x">c</a><img src="https://e.org/a.png" alt="d"><iframe src="https://e.org"></iframe></p>'));
    assert.equal(root.querySelector('script,iframe,img,[onclick],[href^=javascript]'), null);
    assert.ok(root.textContent.includes('a') && root.textContent.includes('c'));
  } finally { dom.window.close(); }
});
