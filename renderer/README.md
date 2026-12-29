# Maintaining the renderer

[src/index.js](src/index.js) turns Markdown into the HTML the preview page
expects. Rollup puts it and its packages into one script, which is checked in
along with KaTeX's stylesheet and the licenses. The npm project is private.

## Updating a package

1. Change the version in the [manifest](package.json) and in the table of the
   [README](../README.md#the-renderer). Read the package's release notes.
2. With the [pinned Node.js version](.node-version), run from the repository root

   ```sh
   npm --prefix renderer install --ignore-scripts
   npm --prefix renderer run build
   npm --prefix renderer test
   swift test
   ```

3. To see what an update changes, name the last bundle. Every document in the
   tests is then rendered with both.

   ```sh
   git show main:Sources/MarkdownIt/Resources/web.bundle/markdown.min.js > /tmp/last.js
   RENDERER_BASELINE=/tmp/last.js npm --prefix renderer test
   ```

4. Commit the manifest, lockfile, script, stylesheet and notices together. CI
   builds them again and rejects a script that does not match its source.

## What to look out for

- [main.js](../Sources/MarkdownIt/Resources/web.bundle/main.js) passes a random
  attribute name with every document. The renderer writes source lines into it,
  and scrolling along with an editor depends on them. `PreviewPageTests` checks
  them.
- To find the line of a piece of text, `index.js` replaces markdown-it's inline
  state with one that notes where each token starts. Check it when `StateInline`
  changes.
- [blocks.js](../Sources/MarkdownIt/Resources/web.bundle/blocks.js) cuts long
  documents into pieces so that an edit renders only one of them. Pieces have to
  give the same HTML as the whole.
- The parser leaves raw HTML as text, and `html` stays off.
  [sanitize.js](../Sources/MarkdownIt/Resources/web.bundle/sanitize.js) filters
  its output all the same. It is shared with swiftui-markdown: fix a problem in
  both.
- KaTeX's stylesheet and its 20 WOFF2 fonts have to match the script. The build
  writes the stylesheet. Copy the fonts by hand if a test says they differ.
- [notices.js](notices.js) collects the licenses of the packages Rollup included,
  and stops if one ships none.
