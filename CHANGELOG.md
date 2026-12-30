# Changelog

## [Unreleased]

## [0.1.1] - 2026-12-31

- Arabic, Hebrew and other text that runs from right to left is laid out that
  way, block by block. Code and formulas still run from left to right.

## [0.1.0] - 2026-12-30

The first version. Until 1.0, a minor version may change the interface. It
starts from
[swiftui-markdown 3.0.1](https://github.com/gewill/swiftui-markdown/releases/tag/v3.0.1),
with these differences:

- Renders with markdown-it instead of unified, remark and rehype.
- `MarkdownWebView` can be used directly in UIKit and AppKit.
- The module is called `MarkdownIt`.
- Raw HTML is shown as text, apart from `<br>` and pairs of `<u>`, `<ins>`,
  `<mark>`, `<sub>`, `<sup>` and `<kbd>` without attributes.
- A single `~` no longer strikes text through, so “3~5天和6~7天” stays as it is.
- Chinese punctuation after a bare address is not part of the link.

[Unreleased]: https://github.com/gewill/swift-markdown-it/compare/v0.1.1...main
[0.1.1]: https://github.com/gewill/swift-markdown-it/releases/tag/v0.1.1
[0.1.0]: https://github.com/gewill/swift-markdown-it/releases/tag/v0.1.0
