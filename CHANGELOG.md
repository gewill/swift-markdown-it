# Changelog

## [Unreleased]

The first version. It starts from
[swiftui-markdown 3.0.1](https://github.com/gewill/swiftui-markdown/releases/tag/v3.0.1),
with these differences:

- Renders with markdown-it instead of unified, remark and rehype.
- `MarkdownWebView` can be used directly in UIKit and AppKit.
- The module is called `MarkdownIt`.
- Raw HTML is shown as text, apart from `<br>`.
- A single `~` no longer strikes text through, so “3~5天和6~7天” stays as it is.
- Chinese punctuation after a bare address is not part of the link.

[Unreleased]: https://github.com/gewill/swift-markdown-it/commits/main
