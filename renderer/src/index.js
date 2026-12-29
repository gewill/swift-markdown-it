// Turns Markdown into the HTML the preview page expects. Raw HTML is text, apart
// from <br> and pairs of a few simple tags. main.js still sanitizes the result before it reaches the page.
import './compat.js';
import MarkdownIt from 'markdown-it';
import footnote from 'markdown-it-footnote';
import katex from 'katex';
import { refractor } from 'refractor/all';
import { looksLikeMath } from '../math-text.js';

const md = new MarkdownIt({ html: false, linkify: true, maxNesting: 400 });
const { escapeHtml } = md.utils;

// Bare addresses only where GitHub sees them: with a scheme, www. or an @.
md.linkify.set({ fuzzyLink: false, fuzzyEmail: true });
md.linkify.add('www.', {
  validate: (text, position, self) => {
    const match = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?(?:[/?#][^\s<>，。、；：！？（）《》「」]*)?/i.exec(text.slice(position));
    if (!match) return 0;
    const [address] = match;
    // A parenthesis that was opened within the address belongs to it.
    let extra = address.split(')').length - address.split('(').length;
    let end = address.length;
    while (/[?!.,:*_~'"]/.test(address[end - 1]) || (address[end - 1] === ')' && extra > 0)) {
      if (address[end - 1] === ')') extra -= 1;
      end -= 1;
    }
    return end;
  },
  normalize: match => { match.url = `http://${match.url}`; }
});

// The filter behind the parser allows pictures of any kind that come with the text.
const { validateLink } = md;
md.validateLink = url => validateLink(url) || /^data:image\/[\w.+-]+[;,]/i.test(url);

md.use(footnote);
md.disable('footnote_inline');

// [^A] refers to [^a], as on GitHub. Whatever the rules read a label from, they
// see the same spelling of it.
const sameNote = label => md.utils.normalizeReference(label).toLowerCase();
const noteRefs = () => new Proxy({}, {
  get: (refs, label) => refs[sameNote(label)],
  set: (refs, label, id) => { refs[sameNote(label)] = id; return true; }
});
md.core.ruler.before('footnote_tail', 'footnote_labels', ({ tokens, env }) => {
  const unify = ({ meta, children }) => {
    if (meta?.label !== undefined) meta.label = sameNote(meta.label);
    children?.forEach(unify);
  };
  if (!env.footnotes) return;
  tokens.forEach(unify);
  env.footnotes.list?.forEach(unifyNote);
});
function unifyNote(note) { note.label = sameNote(note.label); }

// Where each inline token starts, to tell its line.
class InlineState extends md.inline.State {
  push(...token) { return this.mark(super.push(...token)); }
  pushPending() { return this.mark(super.pushPending()); }
  mark(token) { token.at = this.pos; return token; }
}
md.inline.State = InlineState;

const inlineToken = (state, type, content) => {
  const token = state.push(type, '', 0);
  token.content = content;
  return token;
};

md.inline.ruler.before('escape', 'dollar_math', (state, silent) => {
  const { src, pos } = state;
  if (!src.startsWith('$$', pos) || src[pos + 2] === '$' || /[\w`/$]/.test(src[pos - 1] || '')) return false;
  if (state.noDollars) return false;
  const end = src.indexOf('$$', pos + 2);
  if (end < 0) { state.noDollars = true; return false; }
  const value = src.slice(pos + 2, end);
  if (end + 2 > state.posMax || /[\w`$]/.test(src[end + 2] || '') || !looksLikeMath(value, true)) return false;
  if (!silent) inlineToken(state, 'math_inline', value.replace(/\n/g, ' ').trim());
  state.pos = end + 2;
  return true;
});

md.inline.ruler.before('autolink', 'line_break', (state, silent) => {
  const tag = state.src[state.pos] === '<' && /^<br *\/?>/i.exec(state.src.slice(state.pos, state.pos + 20));
  if (!tag) return false;
  if (!silent) inlineToken(state, 'html_break', '');
  state.pos += tag[0].length;
  return true;
});

// What Markdown has no syntax for. Only without attributes, and only in pairs.
md.inline.ruler.before('autolink', 'simple_tag', (state, silent) => {
  const tag = state.src[state.pos] === '<' && /^<(\/?)(u|ins|mark|sub|sup|kbd)>/i.exec(state.src.slice(state.pos, state.pos + 8));
  if (!tag) return false;
  if (!silent) Object.assign(inlineToken(state, 'simple_tag', tag[0]), { tag: tag[2].toLowerCase(), isClosing: tag[1] !== '' });
  state.pos += tag[0].length;
  return true;
});

// A tag without its other half, or one that crosses bold text or a link, is text.
// So is one within itself, which keeps the page from nesting without end.
md.core.ruler.after('inline', 'simple_tag_pairs', ({ tokens }) => {
  const pair = (children, isAlt) => {
    const open = [];
    for (const token of children) {
      if (token.type === 'image') pair(token.children || [], true);
      if (token.type === 'simple_tag') {
        const { tag, isClosing } = token;
        token.type = 'text';
        if (isAlt) continue;
        const last = open[open.length - 1];
        if (!isClosing && !open.some(other => other.tag === tag && other.type === 'text')) open.push(token);
        else if (isClosing && last?.tag === tag && last.type === 'text') {
          open.pop();
          last.type = 'simple_open';
          token.type = 'simple_close';
        }
      } else if (token.nesting > 0) {
        open.push(token);
      } else if (token.nesting < 0) {
        while (open.length > 0 && open.pop().type === 'text');
      }
    }
  };
  for (const { children } of tokens) if (children) pair(children, false);
});

md.block.ruler.before('fence', 'dollar_block', (state, startLine, endLine, silent) => {
  // The same spaces as in blocks.js, which must not cut a formula in two.
  const isDelimiter = index => /^\$\$[ \t]*$/.test(state.src.slice(state.bMarks[index] + state.tShift[index], state.eMarks[index]));
  if (state.sCount[startLine] - state.blkIndent >= 4 || !isDelimiter(startLine)) return false;
  let next = startLine + 1;
  while (next < endLine && state.sCount[next] >= state.blkIndent && !isDelimiter(next)) next += 1;
  if (next >= endLine || !isDelimiter(next)) return false;
  const value = state.getLines(startLine + 1, next, state.blkIndent, false);
  if (value.trim() && !looksLikeMath(value, false)) return false;
  if (silent) return true;
  const token = state.push('math_block', '', 0);
  Object.assign(token, { content: value, block: true, map: [startLine, next + 1] });
  state.line = next + 1;
  return true;
}, { alt: ['paragraph', 'reference', 'blockquote', 'list'] });

md.core.ruler.after('inline', 'tasks', ({ tokens, Token }) => {
  const lists = [];
  tokens.forEach((token, index) => {
    if (/^(?:bullet|ordered)_list_open$/.test(token.type)) lists.push(token);
    else if (/^(?:bullet|ordered)_list_close$/.test(token.type)) lists.pop();
    if (token.type !== 'list_item_open' || tokens[index + 1]?.type !== 'paragraph_open') return;
    const { children, content } = tokens[index + 2];
    const box = /^\[([ x])\](?=\s+\S)/i.exec(content);
    if (!box || children[0]?.type !== 'text' || !children[0].content.startsWith(box[0])) return;
    const input = new Token('task', 'input', 0);
    input.content = box[1];
    children[0].content = children[0].content.slice(3);
    // A line break after the box is a space.
    if (children[0].content === '' && children[1]?.type === 'softbreak') {
      children[1].type = 'text';
      children[1].content = ' ';
      children[1].at += 1;
    }
    children.unshift(input);
    token.attrSet('class', 'task-list-item');
    lists[lists.length - 1].attrSet('class', 'contains-task-list');
  });
});

function formula(value, displayMode, options) {
  try {
    return katex.renderToString(value, { ...options, displayMode, throwOnError: true });
  } catch {
    try {
      return katex.renderToString(value, { ...options, displayMode, strict: 'ignore', throwOnError: false });
    } catch (error) {
      return `<span class="katex-error" style="color:#cc0000" title="${escapeHtml(String(error))}">${escapeHtml(value)}</span>`;
    }
  }
}

/// The code in one element per line, each closing and reopening the colours it
/// cuts through. Walks the text once.
function codeLines(content, language, meta, maxLines) {
  const count = content.replace(/\n$/, '').split('\n').length;
  if (count > maxLines) return `<code${language && ` class="language-${language}"`}>${escapeHtml(content)}</code>`;
  const ranges = (/\{([\d,-]+)\}/.exec(meta.replace(/\s/g, ''))?.[1] || '').split(',').map(part => /^(\d+)(?:-(\d+))?$/.exec(part))
    .filter(Boolean).map(([, from, to = from]) => [Math.min(from, to), Math.max(from, to)]);
  let number = 0;
  const open = [];
  const startLine = () => {
    number += 1;
    const isMarked = ranges.some(([from, to]) => number >= from && number <= to);
    return `<span class="code-line line-number${isMarked ? ' highlight-line' : ''}" line="${number}">${open.join('')}`;
  };
  const endLine = () => '</span>'.repeat(open.length + 1);
  let isOpen = false;
  let html = '';
  const text = value => {
    for (const part of value.match(/[^\n]*\n|[^\n]+/g) || []) {
      if (!isOpen) html += startLine();
      isOpen = true;
      html += escapeHtml(part);
      if (part.endsWith('\n')) { html += endLine(); isOpen = false; }
    }
  };
  const visit = node => {
    if (node.type === 'text') return text(node.value);
    const tag = `<span class="${escapeHtml([].concat(node.properties.className).join(' '))}">`;
    open.push(tag);
    if (isOpen) html += tag;
    node.children.forEach(visit);
    open.pop();
    if (isOpen) html += '</span>';
  };
  if (language && refractor.registered(language)) refractor.highlight(content, language).children.forEach(visit);
  else text(content);
  if (isOpen) html += endLine();
  return `<code class="${language ? `language-${language} ` : ''}code-highlight">${html}</code>`;
}

const { rules } = md.renderer;
const renderToken = md.renderer.renderToken.bind(md.renderer);
rules.s_open = () => '<del>';
rules.s_close = () => '</del>';
rules.html_break = () => '<br>';
rules.simple_open = (tokens, index) => `<${tokens[index].tag}>`;
rules.simple_close = (tokens, index) => `</${tokens[index].tag}>`;
rules.task = (tokens, index) => `<input type="checkbox"${tokens[index].content === ' ' ? '' : ' checked'} disabled>`;
for (const name of ['th_open', 'td_open']) {
  rules[name] = (tokens, index, options) => {
    const token = tokens[index];
    const align = /text-align:(\w+)/.exec(token.attrGet('style') || '')?.[1];
    token.attrs = align ? [['align', align]] : null;
    return renderToken(tokens, index, options);
  };
}
const noteName = ({ label }) => escapeHtml(encodeURIComponent(label));
// No name contains a colon once it is encoded, so [^a-2] keeps its own.
const nth = subId => subId > 0 ? `:${subId + 1}` : '';
rules.footnote_ref = (tokens, index, options, env) => {
  const { meta } = tokens[index];
  const name = noteName(meta);
  return `<sup${lines(tokens[index], env)}><a href="#user-content-fn-${name}" id="user-content-fnref-${name}${nth(meta.subId)}" data-footnote-ref="" aria-describedby="footnote-label">${meta.id + 1}</a></sup>`;
};
rules.footnote_block_open = () => '<section data-footnotes="" class="footnotes"><h2 class="sr-only" id="footnote-label">Footnotes</h2>\n<ol>\n';
rules.footnote_block_close = () => '</ol>\n</section>\n';
rules.footnote_open = (tokens, index) => `<li id="user-content-fn-${noteName(tokens[index].meta)}">\n`;
rules.footnote_close = () => '</li>\n';
rules.footnote_anchor = (tokens, index) => {
  const { meta } = tokens[index];
  return ` <a href="#user-content-fnref-${noteName(meta)}${nth(meta.subId)}" data-footnote-backref="" aria-label="Back to reference ${meta.id + 1}${meta.subId > 0 ? `-${meta.subId + 1}` : ''}" class="data-footnote-backref">↩${meta.subId > 0 ? `<sup>${meta.subId + 1}</sup>` : ''}</a>`;
};
const image = rules.image;
rules.image = (tokens, index, options, env, self) => image(tokens, index, options, env, self).replace('<img', `<img${lines(tokens[index], env)}`);

const lines = ({ line }, { attribute }) => attribute && line !== undefined ? ` ${attribute}="${line},${line + 1},-1"` : '';

/// `attribute` names what carries the source lines through the HTML: of an
/// element its own, first and last, and of a text or formula those of the empty
/// element before it.
function renderInline(token, startLine, isLoose, options, env) {
  const { attribute, settings } = env;
  const { children, content } = token;
  const ends = [];
  for (let at = content.indexOf('\n'); at >= 0; at = content.indexOf('\n', at + 1)) ends.push(at);
  // On a single line the element around it says enough.
  const marks = attribute && startLine !== null && (ends.length > 0 || !isLoose);
  let passed = 0;
  let isText = false;
  const mark = () => marks ? `<wbr ${attribute}="${startLine + passed}">` : '';
  let html = '';
  for (let index = 0; index < children.length; index += 1) {
    const child = children[index];
    if (child.at !== undefined) {
      while (passed > 0 && ends[passed - 1] >= child.at) passed -= 1;
      while (passed < ends.length && ends[passed] < child.at) passed += 1;
    }
    if (marks) child.line = startLine + passed;
    if (child.type === 'text' || child.type === 'text_special' || child.type === 'softbreak') {
      const text = child.type === 'softbreak' ? '\n' : child.content;
      if (text === '') continue;
      if (!isText) html += mark();
      isText = true;
      html += escapeHtml(text);
      // A link made from a bare address does not know where it starts.
      if (child.type === 'softbreak') passed += 1;
      continue;
    }
    isText = child.type === 'hardbreak';
    if (child.type === 'hardbreak') {
      html += `<br>${mark()}\n`;
      passed += 1;
    } else if (child.type === 'math_inline' || (child.type === 'code_inline' && /^katex:/i.test(child.content))) {
      const value = child.type === 'math_inline' ? child.content : child.content.replace(/^katex: ?/i, '');
      if (value.length > settings.maxFormula) html += `<code>${mark()}${escapeHtml(child.content)}</code>`;
      else html += mark() + formula(value, child.type === 'math_inline' && children.length === 1, settings.katexOptions);
    } else if (child.type === 'code_inline') {
      html += `<code>${mark()}${escapeHtml(child.content)}</code>`;
    } else {
      const rule = rules[child.type];
      html += rule ? rule(children, index, options, env, md.renderer) : renderToken(children, index, options);
    }
  }
  return html;
}

export default function render(source = '', settings = {}) {
  const { attribute, copyButton = '', maxCodeLines = Infinity, maxFormula = Infinity, katexOptions = {} } = settings;
  const env = { attribute, settings: { maxFormula, katexOptions } };
  if (source.includes('[^')) env.footnotes = { refs: noteRefs() };
  const tokens = md.parse(source, env);
  const { options } = md;
  const sourceLines = attribute ? source.split(/\r\n|\r|\n/) : [];
  const linesOf = (token, codeStart = -1) => {
    if (!attribute || !token.map) return '';
    const [start] = token.map;
    let end = Math.min(token.map[1], sourceLines.length);
    while (end > start + 1 && sourceLines[end - 1].trim() === '') end -= 1;
    return `${start},${end},${codeStart}`;
  };
  let html = '';
  let row = null;
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    const { type } = token;
    if (type === 'inline') {
      const parent = tokens[index - 1];
      html += renderInline(token, (token.map || row)?.[0] ?? null, !parent.hidden, options, env);
      continue;
    }
    const isFence = type === 'fence';
    const own = linesOf(token, isFence ? 1 : type === 'code_block' ? 0 : -1);
    const attributes = own && ` ${attribute}="${own}"`;
    if (type === 'tr_open') row = token.map || row;
    if (type === 'math_block') {
      const isLong = token.content.length > maxFormula;
      html += `<div${attributes}>${isLong ? escapeHtml(token.content) : formula(token.content, true, katexOptions)}</div>\n`;
    } else if (isFence || type === 'code_block') {
      const info = isFence ? md.utils.unescapeAll(token.info).trim() : '';
      const [, name, meta] = /^(\S*)([^]*)$/.exec(info);
      const language = escapeHtml(name.toLowerCase());
      const isFormula = /^(?:katex|math$)/i.test(name) && token.content.length <= maxFormula;
      if (isFormula) {
        const content = formula(token.content, true, katexOptions);
        html += language === 'math' ? `<div${own && ` ${attribute}="${linesOf(token)}"`}>${content}</div>\n` : `<pre class="language-katex"${attributes}>${content}${copyButton}</pre>\n`;
      } else {
        html += `<pre${language && ` class="language-${language}"`}${attributes}>${codeLines(token.content, language, meta, maxCodeLines)}${copyButton}</pre>\n`;
      }
    } else {
      if (own && token.nesting >= 0 && !token.hidden) token.attrPush([attribute, own]);
      const rule = rules[type];
      html += rule ? rule(tokens, index, options, env, md.renderer) : renderToken(tokens, index, options);
    }
  }
  // The page puts its own line break between two pieces.
  return html.replace(/\n$/, '');
}

/// Lets go of the last text: the search for addresses keeps it.
export function forget() {
  md.linkify.test('');
}
