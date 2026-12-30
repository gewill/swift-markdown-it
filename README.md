# swift-markdown-it

A Markdown preview view based on [markdown-it](https://github.com/markdown-it/markdown-it),
for SwiftUI, UIKit and AppKit.

- GitHub Flavored Markdown, footnotes, syntax highlighting and KaTeX formulas
- Runs offline, and treats every document as untrusted
- Updates as you type: only what has changed is rendered again
- Scrolls along with an editor, in both directions
- Lays out right-to-left text, block by block
- iOS 14, macOS 11, visionOS 1

## Installation

Add the package in Xcode under File → Add Package Dependencies, and link
`MarkdownIt` to your target. Or add it to `Package.swift`:

```swift
.package(url: "https://github.com/gewill/swift-markdown-it", from: "0.1.0")
```

## Usage

### SwiftUI

```swift
import MarkdownIt
import SwiftUI

struct ContentView: View {
  @State private var text = "## Hello\n\nSome **Markdown**."

  var body: some View {
    VStack {
      Markdown(content: $text)
      TextEditor(text: $text)
    }
  }
}
```

### UIKit and AppKit

`MarkdownWebView` is a `UIView` on iOS and visionOS, and an `NSView` on macOS.

```swift
import MarkdownIt

let preview = MarkdownWebView()
preview.style = MarkdownStyle(fontSize: 17, scalesWithTextSize: true)
preview.onOpenURL = { url in /* open the link */ }
preview.markdown = "## Hello"
view.addSubview(preview) // It scrolls by itself: give it a size.
```

Set `preview.markdown` again on every change of the text. Light and dark, and on
iOS the text size, follow the view's own traits. To pin light or dark, set
`overrideUserInterfaceStyle` or `appearance`.

| SwiftUI | UIKit and AppKit |
| --- | --- |
| `Markdown(content:)` | `markdown` |
| `Markdown(content:theme:)` | `overrideUserInterfaceStyle`, `appearance` |
| `.markdownStyle(_:)` | `style` |
| `.markdownAllowsRemoteImages(_:)` | `allowsRemoteImages` |
| `.markdownScrollProxy(_:)` | `scrollProxy` |
| `.environment(\.openURL, _)` | `onOpenURL` |
| `Markdown.prewarm()` | `MarkdownWebView.prewarm()` |

## swift-markdown-it or swiftui-markdown?

Both show the same preview. [swiftui-markdown](https://github.com/gewill/swiftui-markdown)
renders with unified, remark and rehype, and this package with markdown-it.
Changing from one to the other means changing the package and `import Markdown`
to `import MarkdownIt`.

| | swift-markdown-it | swiftui-markdown 3 |
| --- | --- | --- |
| Raw HTML | Shown as text, apart from [a few tags](#raw-html-and-links) | Rendered, after filtering |
| Interface | SwiftUI, UIKit, AppKit | SwiftUI |
| Strikethrough | `~~text~~` | `~text~` as well |
| Script size | 1.0 MB | 1.3 MB |

Pick swiftui-markdown if your documents rely on HTML such as `<details>`.
Otherwise this one is faster. Milliseconds from text to HTML in the page:

| | iPhone 16 Pro | | Mac | |
| --- | ---: | ---: | ---: | ---: |
| | markdown-it | unified | markdown-it | unified |
| 10,000 characters | 8 | 29 | 9 | 25 |
| 100,000 characters | 83 | 294 | 75 | 215 |
| 100,000 with footnotes, one edited | 43 | 299 | 33 | 230 |
| 1,000 lines of code | 30 | 299 | 28 | 235 |
| 200 formulas | 60 | 94 | 57 | 83 |

Measured in December 2026 with a prototype of this package and swiftui-markdown
3.0.1, on iOS 27.3.1 and macOS 27. An edit of a document without footnotes takes
a few milliseconds in both.

In an app on the same iPhone, with swiftui-markdown 3.0.2, a preview of 116,000
characters opens in 0.18 s instead of 0.41 s, and one of 11,000 in 0.10 s instead
of 0.13 s. For a page of text or the first preview after launch, there is no
difference.

## Documents

### Formulas

Use paired `$$` for formulas within text. A formula in a paragraph of its own is
centered. For a multiline formula, put each delimiter on its own line. A single
`$`, prices such as `$$100$$`, code and unclosed blocks stay as they are.

```markdown
Euler’s identity is $$e^{i\pi} + 1 = 0$$

$$
\sum_{i=1}^n i = \frac{n(n+1)}{2}
$$
```

Inline code that starts with `KaTeX:` and code blocks in the language `katex`
are formulas too.

### Raw HTML and links

Raw HTML is shown as the text it is, except `<br>` and what Markdown has no
syntax for: `<u>`, `<ins>`, `<mark>`, `<sub>`, `<sup>` and `<kbd>`, in pairs
within a paragraph and without attributes. What the parser returns is filtered
once more before it reaches the page, and no script in a document runs.
A link opens only when someone follows it, and outside the preview.

### Remote images

Images from the web are not loaded by default: that would tell their server when
the text is read. A link with the description takes their place. To load them:

```swift
Markdown(content: $text)
  .markdownAllowsRemoteImages()
```

## Options

### Opening the first preview faster

The page behind a preview is reused by the next one, after its document has been
removed. Call `Markdown.prewarm()` or `MarkdownWebView.prewarm()` when an editor
appears to have a page ready for the first preview too.

### Scrolling along with an editor

`MarkdownScrollProxy` keeps a preview next to an editor at the same place, in
both directions. Positions are source lines, so the editor only has to turn its
scroll offset into a line and back.

```swift
let proxy = MarkdownScrollProxy()

Markdown(content: $text)
  .markdownScrollProxy(proxy)

proxy.onScroll = { line in /* scroll the editor */ }
proxy.onOpenSource = { line in /* double-click: move the cursor there */ }
proxy.scroll(toLine: 12.5)
```

In UIKit and AppKit, set `preview.scrollProxy`, and keep the proxy yourself.

### Style

Padding and typography come from `MarkdownStyle`. Every field stands on its own.
In UIKit and AppKit, set the same value as `preview.style`.

```swift
Markdown(content: $text)
  .markdownStyle(
      MarkdownStyle(
        padding: 0, paddingTop: 115, paddingBottom: 2, paddingLeft: 130, paddingRight: 5
      )
  )
```

```swift
Markdown(content: $text)
  .markdownStyle(MarkdownStyle(padding: 35 ))
```

#### System fonts

Use CSS font-family syntax for built-in system fonts. Every field is optional
on its own, so changing just the size keeps the default typeface:

```swift
Markdown(content: $text)
  .markdownStyle(MarkdownStyle(fontSize: 20))
```

```swift
Markdown(content: $text)
  .markdownStyle(
    MarkdownStyle(
      fontFamily: "\"Avenir Next\", -apple-system, sans-serif",
      fontSize: 18,
      lineHeight: 1.6,
      codeFontFamily: "\"SF Mono\", Menlo, monospace"
    )
  )
```

#### Text size

Set `scalesWithTextSize` to let the text follow the reader's text size setting.
`fontSize` is then the size at the default setting. Limit the range the way you
would for any SwiftUI view:

```swift
Markdown(content: $text)
  .markdownStyle(MarkdownStyle(fontSize: 17, scalesWithTextSize: true))
  .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
```

#### App bundled fonts

Fonts imported by the host app can be exposed to the Markdown WebView with
`@font-face`. Use the same `fontFamily` name in the body font stack.
`ttf`, `otf`, `woff` and `woff2` files are supported; `woff2` is the smallest
and is what the example app ships.
Passing one regular face is valid; Markdown bold and italic will fall back to
WebKit synthesis when matching faces are not provided.
When `codeFontFamily` is not provided, inline code inherits `fontFamily` while
fenced code blocks keep the default monospace stack, so column alignment inside
code blocks is preserved. Set `codeFontFamily` to give both inline code and code
blocks a separate stack.

```swift
Markdown(content: $text)
  .markdownStyle(
    MarkdownStyle(
      fontFamily: "'LXGW WenKai', -apple-system, sans-serif",
      fontFaces: [
        // Using a Bundle reference directly (e.g., .main, or .module in a Swift Package):
        MarkdownFontFace(
          fontFamily: "LXGW WenKai",
          source: .bundleResource(
            name: "LXGWWenKai-Regular",
            fileExtension: "ttf",
            bundle: .main
          )
        )
      ]
    )
  )
```

Or reference a bundle by its identifier:

```swift
MarkdownFontFace(
  fontFamily: "LXGW WenKai",
  source: .appResource(
    name: "LXGWWenKai-Regular",
    fileExtension: "ttf",
    bundleIdentifier: "com.example.AppFonts"
  )
)
```

`fontWeight` and `fontStyle` describe what a face covers. Besides `.normal`,
`.bold`, `.italic` and `.oblique` they take `.value(700)`, `.range(400, 700)`
for a variable font, and `.obliqueAngle(14)`.

For Markdown documents, provide regular, bold, italic, and bold italic faces
when you want `**strong**`, `*emphasis*`, and `***strong emphasis***` to use
real font files.

```swift
Markdown(content: $text)
  .markdownStyle(
    MarkdownStyle(
      fontFamily: "'Merriweather', Georgia, serif",
      fontFaces: [
        MarkdownFontFace(
          fontFamily: "Merriweather",
          source: .appResource(name: "Merriweather-Regular", fileExtension: "ttf", bundleIdentifier: nil),
          fontWeight: .normal,
          fontStyle: .normal
        ),
        MarkdownFontFace(
          fontFamily: "Merriweather",
          source: .appResource(name: "Merriweather-Bold", fileExtension: "ttf", bundleIdentifier: nil),
          fontWeight: .bold,
          fontStyle: .normal
        ),
        MarkdownFontFace(
          fontFamily: "Merriweather",
          source: .appResource(name: "Merriweather-Italic", fileExtension: "ttf", bundleIdentifier: nil),
          fontWeight: .normal,
          fontStyle: .italic
        ),
        MarkdownFontFace(
          fontFamily: "Merriweather",
          source: .appResource(name: "Merriweather-BoldItalic", fileExtension: "ttf", bundleIdentifier: nil),
          fontWeight: .bold,
          fontStyle: .italic
        )
      ]
    )
  )
```

The example app includes a `Fonts` page that switches between the default
Markdown style, several named system font stacks, and app-bundled Atkinson
Hyperlegible / Merriweather static font families copied into the app bundle.

## Configure

In a sandboxed macOS app, the preview's web view needs outgoing network
connections. Select the macOS target in Xcode, open **Signing & Capabilities**,
and under **App Sandbox** enable **Outgoing Connections (Client)**, or add the
entitlement directly:

```xml
<key>com.apple.security.network.client</key>
<true/>
```

## Documentation

In Xcode, open the package and choose Product → Build Documentation, or run

```sh
xcodebuild docbuild -scheme swift-markdown-it -destination 'generic/platform=macOS'
```

The [example app](Example) for iOS and macOS shows each interface.

## The renderer

SwiftPM copies a prebuilt script, so using the package needs no Node.js.
[renderer/src/index.js](renderer/src/index.js) is its source, and the
[manifest](renderer/package.json) pins what goes into it:

| Package | Version | Used for |
| --- | --- | --- |
| [`markdown-it`](https://github.com/markdown-it/markdown-it) | 15.2.2 | Markdown |
| [`markdown-it-footnote`](https://github.com/markdown-it/markdown-it-footnote) | 4.2.0 | Footnotes |
| [`katex`](https://github.com/KaTeX/KaTeX) | 0.19.4 | Formulas |
| [`refractor`](https://github.com/wooorm/refractor) | 5.0.0 | Syntax highlighting, with Prism |

To update one, see the [maintainer guide](renderer/README.md).

## Credits

The view, its styles and its page scripts come from
[gewill/swiftui-markdown](https://github.com/gewill/swiftui-markdown), which began as a fork of
[jaywcjlove/swiftui-markdown](https://github.com/jaywcjlove/swiftui-markdown).

## License

[MIT](LICENSE). The licenses of the bundled packages are in
[markdown.NOTICES.txt](Sources/MarkdownIt/Resources/web.bundle/markdown.NOTICES.txt).
