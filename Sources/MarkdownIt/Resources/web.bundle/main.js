// The functions the host app calls. Text arrives as an argument, never as
// source code, and nothing in here logs it.
const markdownPage = (() => {
    const root = document.getElementById('__markdown_preview__');
    const allowsRemoteImages = location.pathname === '/index-remote-images.html';
    // What is on the page, in order: the source of each piece and its nodes.
    let pieces = [];
    let isPlain = false;

    // In characters. Laying out a formula takes quadratic time.
    const maxFormula = 20000;

    /// The parser only counts how often a formula uses macros, whatever they turn
    /// into. This is where it keeps those that the formula defines, and adds up
    /// what comes out of them.
    const maxMacroLetters = 3 * maxFormula;
    let macroLetters = 0;
    function makeMacros() {
        let letters = 0;
        // One token can hold any number of them, as in \verb.
        const count = tokens => {
            const amount = tokens.reduce((sum, token) => sum + Math.max(1, token.text?.length || 0), 0);
            letters += amount;
            macroLetters += amount;
            if (letters > maxFormula || macroLetters > maxMacroLetters) throw new Error('the macros are too long');
        };
        return new Proxy({}, {
            get(macros, name) {
                const macro = macros[name];
                if (!Array.isArray(macro?.tokens)) return macro;
                if (!(macro.numArgs > 0)) {
                    count(macro.tokens);
                    return macro;
                }
                // KaTeX 0.19 pastes arguments into a new array. Count each
                // referenced argument before it allocates those copies.
                return context => {
                    count(macro.tokens);
                    const consume = context.consumeArgs;
                    context.consumeArgs = function (numArgs, delimiters) {
                        this.consumeArgs = consume;
                        const args = consume.call(this, numArgs, delimiters);
                        for (let index = macro.tokens.length - 1; index >= 0; index -= 1) {
                            if (macro.tokens[index].text !== '#') continue;
                            const name = macro.tokens[--index]?.text;
                            if (/^[1-9]$/.test(name) && args[Number(name) - 1]) count(args[Number(name) - 1]);
                        }
                        return args;
                    };
                    return macro;
                };
            },
            set(macros, name, macro) {
                macros[name] = macro;
                return true;
            }
        });
    }
    // Never inherit a trust setting. Each formula still gets a fresh macro budget.
    const katexOptions = { trust: false, get macros() { return makeMacros(); } };

    const kebab = name => name === 'viewBox' ? name : name.replace(/^className$/, 'class').replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);
    const toHTML = ({ tagName, properties, children }) => `<${tagName}${Object.entries(properties)
        .map(([name, value]) => ` ${kebab(name)}="${value}"`).join('')}>${children.map(toHTML).join('')}</${tagName}>`;
    const copyButton = toHTML(copyElement());

    function parse(source) {
        // The parser counts from behind a byte order mark.
        const html = markdown.default(source.replace(/^\uFEFF/, ''), {
            attribute: markdownScrollSync.attribute, copyButton, katexOptions, maxFormula, maxCodeLines: 1000
        });
        const content = sanitizeMarkdown(html, {
            allowsRemoteImages, inspect: markdownScrollSync.collect, didReplace: markdownScrollSync.inherit
        });
        // Each block follows its own text, so Arabic and English can share a
        // page. What is inside a block follows the block. On a <pre>, `auto`
        // would choose anew for every line; the style sheet settles that one.
        // The notes go by their list: the heading before it is always English.
        for (const block of content.children) {
            if (block.matches('section.footnotes')) block.querySelector('ol').dir = 'auto';
            else if (block.localName !== 'pre') block.dir = 'auto';
        }
        return content;
    }

    /// Shows the document as plain text if it cannot be rendered. Leaving the
    /// previous one in place would pass it off as this one.
    function render(source, pieceSize) {
        if (isPlain) clearContent();
        try {
            renderPieces(source, pieceSize);
        } catch (error) {
            renderPlain(source);
        }
    }

    function renderPlain(source) {
        clearContent();
        const plain = document.createElement('div');
        plain.style.whiteSpace = 'pre-wrap';
        plain.dir = 'auto';
        plain.textContent = source;
        root.append(plain);
        isPlain = true;
        markdownScrollSync.didRender([{ source, nodes: [] }]);
    }

    function clearContent() {
        pieces = [];
        isPlain = false;
        root.replaceChildren();
    }

    function renderPieces(text, pieceSize) {
        const { head, tail: unchanged, middle } = markdownPieces(pieces.map(piece => piece.source), text, pieceSize);
        // Reuse only a freshly parsed fragment within this render. Each copy
        // has its own DOM and line map and consumes the same macro budget.
        let lastMacroPiece;
        const parsePiece = source => {
            const before = macroLetters;
            if (lastMacroPiece?.source === source && before + lastMacroPiece.macroLetters <= maxMacroLetters) {
                macroLetters += lastMacroPiece.macroLetters;
                const nodes = lastMacroPiece.nodes.map(node => {
                    const copy = node.cloneNode(true);
                    markdownScrollSync.transfer(node, copy);
                    return copy;
                });
                return { source, nodes, before, macroLetters: lastMacroPiece.macroLetters };
            }
            const content = parse(source);
            content.append('\n');
            const piece = { source, nodes: Array.from(content.childNodes), before, macroLetters: macroLetters - before };
            lastMacroPiece = piece.macroLetters > 0 && macroLetters <= maxMacroLetters ? piece : undefined;
            return piece;
        };
        const previous = pieces[head - 1];
        macroLetters = head > 0 ? previous.before + previous.macroLetters : 0;
        const added = middle.map(parsePiece);
        // Which macro is one too many depends on all that come before it.
        const isOver = letters => letters > maxMacroLetters;
        const rest = pieces.slice(pieces.length - unchanged).map(piece => {
            const isSame = piece.macroLetters === 0 || piece.before === macroLetters || (isOver(piece.before) && isOver(macroLetters)) ||
                !isOver(Math.max(piece.before, macroLetters) + piece.macroLetters);
            if (!isSame) return parsePiece(piece.source);
            piece.before = macroLetters;
            macroLetters += piece.macroLetters;
            return piece;
        });
        let tail = 0;
        while (tail < unchanged && rest[unchanged - 1 - tail] === pieces[pieces.length - 1 - tail]) tail += 1;
        added.push(...rest.slice(0, unchanged - tail));
        const replaced = pieces.slice(head, pieces.length - tail);
        const kept = pieces.slice(pieces.length - tail);
        const following = kept.flatMap(piece => piece.nodes)[0] || null;

        // Not if some of `added` was there before: a node has only one place.
        if (tail === unchanged) reuseEqualNodes(replaced, added);

        const reused = new Set(added.flatMap(piece => piece.nodes));
        for (const node of replaced.flatMap(piece => piece.nodes)) {
            if (!reused.has(node)) node.remove();
        }
        let next = following;
        for (const node of added.flatMap(piece => piece.nodes).reverse()) {
            if (node.parentNode !== root) root.insertBefore(node, next);
            next = node;
        }
        pieces = [...pieces.slice(0, head), ...added, ...kept];
        markdownScrollSync.didRender(pieces);
    }

    /// Keeps the nodes at either end that render the same as before, so a loaded
    /// image or a selection survives an edit elsewhere in its piece.
    function reuseEqualNodes(replaced, added) {
        const before = replaced.flatMap(piece => piece.nodes);
        const slots = added.flatMap(piece => piece.nodes.map((_, index) => ({ piece, index })));
        const reuse = (node, { piece, index }) => {
            if (!node.isEqualNode(piece.nodes[index])) return false;
            markdownScrollSync.transfer(piece.nodes[index], node);
            piece.nodes[index] = node;
            return true;
        };
        let start = 0;
        while (start < before.length && start < slots.length && reuse(before[start], slots[start])) start += 1;
        let end = 0;
        while (end < Math.min(before.length, slots.length) - start &&
            reuse(before[before.length - 1 - end], slots[slots.length - 1 - end])) end += 1;
    }

    /// Leaves nothing of the document behind, for a page that will be reused.
    function clear() {
        clearContent();
        // Following a footnote used to leave its name here.
        if (location.hash) history.replaceState(null, '', location.pathname);
        getSelection().removeAllRanges();
        scrollTo(0, 0);
        markdownScrollSync.reset();
        clearTimeout(copiedTimer);
        markdown.forget();
        // `RegExp.input` holds on to the last text that was searched.
        /^/.test('');
    }

    function setTheme(mode) {
        document.documentElement.setAttribute('data-color-mode', mode);
    }

    /// Custom properties go straight onto the root element. Rewriting a <style>
    /// sheet instead re-parses every @font-face in it and drops the already
    /// loaded fonts, which shows up as a flash of fallback text on each change.
    function setStyle(padding, variables) {
        keepReadingPosition(() => {
            root.style.padding = '';
            Object.assign(root.style, padding);
            for (const [name, value] of Object.entries(variables)) {
                if (value === null) document.documentElement.style.removeProperty(name);
                else document.documentElement.style.setProperty(name, value);
            }
            markdownScrollSync.layoutChanged();
        });
    }

    function setFontFaces(css) {
        let element = document.getElementById('__markdown_font_faces__');
        if (!element) {
            element = document.createElement('style');
            element.id = '__markdown_font_faces__';
            document.head.appendChild(element);
        }
        element.textContent = css;
    }

    /// What is seen is what is copied. The source of a formula can hold more: its
    /// comments, for one.
    function textOf(block) {
        // Without the MathML, which repeats every formula out of sight.
        block.classList.add('markdown-copying');
        const text = block.innerText;
        block.classList.remove('markdown-copying');
        return text;
    }

    let copiedTimer = 0;

    // One listener for every copy button: inline handlers would need the policy
    // to allow inline scripts, which is what keeps scripts in a document out.
    root.addEventListener('click', event => {
        const button = event.target.closest('.copied');
        const block = button && button.closest('pre');
        if (!block) return;
        copyTextToClipboard(textOf(block), () => {
            root.querySelector('.copied.active')?.classList.remove('active');
            button.classList.add('active');
            clearTimeout(copiedTimer);
            copiedTimer = setTimeout(() => button.classList.remove('active'), 2000);
        });
    });
    // Jumps within the page are made here. As a navigation they would put a part
    // of the document into the address and the history of a page that is reused.
    root.addEventListener('click', event => {
        const link = event.target.closest('a[href]');
        const target = link && link.getAttribute('href');
        if (!target || !target.startsWith('#')) return;
        event.preventDefault();
        // The names of footnotes are encoded where they are defined, too.
        const id = target.slice(1);
        let decoded = id;
        try { decoded = decodeURIComponent(id); } catch (error) { /* Not encoded. */ }
        const element = document.getElementById(id) || document.getElementById(decoded);
        if (!element || !root.contains(element)) return;
        element.scrollIntoView();
        takeReadingPosition();
    });
    // Only a selection has a menu worth showing. The page's own offers Reload.
    document.addEventListener('contextmenu', event => {
        if (getSelection().isCollapsed) event.preventDefault();
    });

    return { render, renderPlain, parse, clear, setTheme, setStyle, setFontFaces };
})();

// Once every script has run, or the first render could come before the ones
// that watch for it.
document.addEventListener('DOMContentLoaded', () => {
    if (window.webkit) window.webkit.messageHandlers.mdPreviewDidReady.postMessage(null);
});
