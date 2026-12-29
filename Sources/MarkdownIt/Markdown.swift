import SwiftUI

#if os(OSX)
    public typealias MarkdownViewRepresentable = NSViewRepresentable
#else
    public typealias MarkdownViewRepresentable = UIViewRepresentable
#endif

/// A SwiftUI view that renders Markdown as a live preview.
///
/// The preview runs in a web view, offline. It supports GitHub Flavored
/// Markdown, syntax highlighting and KaTeX without further setup.
///
/// ```swift
/// struct ContentView: View {
///     @State private var text = "# Hello\n\nSome **Markdown**."
///
///     var body: some View {
///         Markdown(content: $text)
///     }
/// }
/// ```
///
/// The binding is read continuously, so editing the text elsewhere — in a
/// `TextEditor`, say — updates the preview as you type.
///
/// Padding and typography come from ``MarkdownStyle``, applied with
/// ``SwiftUICore/View/markdownStyle(_:)``. Light and dark follow the environment's
/// colour scheme unless you pass one to ``init(content:theme:)-(Binding<String>,_)``.
///
/// Links are opened with the environment's `openURL` action rather than
/// navigated to inside the preview.
///
/// In UIKit and AppKit, use ``MarkdownWebView``.
public struct Markdown: MarkdownViewRepresentable {
    @Binding var content: String
    var theme: ColorScheme?
    @Environment(\.colorScheme) private var colorScheme
    @Environment(\.sizeCategory) private var sizeCategory
    @Environment(\.openURL) private var openURL
    @Environment(\.markdownStyle) private var style
    @Environment(\.markdownAllowsRemoteImages) private var allowsRemoteImages
    @Environment(\.markdownScrollProxy) private var scrollProxy

    /// Creates a preview of the given Markdown.
    /// - Parameters:
    ///   - content: The Markdown to render. Changes to it are reflected in the
    ///     preview.
    ///   - theme: The colour scheme to render with, or nil to follow the
    ///     environment's.
    public init(content: Binding<String>, theme: ColorScheme? = nil) {
        _content = content
        self.theme = theme
    }

    /// Creates a preview of Markdown that is only read.
    /// - Parameters:
    ///   - content: The Markdown to render.
    ///   - theme: The colour scheme to render with, or nil to follow the
    ///     environment's.
    public init(content: String, theme: ColorScheme? = nil) {
        self.init(content: .constant(content), theme: theme)
    }

    private func update(_ view: MarkdownWebView) {
        view.onOpenURL = { [openURL] in openURL($0) }
        view.allowsRemoteImages = allowsRemoteImages
        view.scrollProxy = scrollProxy
        view.environment = .init(colorScheme: theme ?? colorScheme, sizeCategory: sizeCategory)
        view.style = style
        // A reused page is live already, so the content has to come last.
        view.markdown = content
    }

    // MARK: macOS

    public func makeNSView(context: Context) -> MarkdownWebView {
        let view = MarkdownWebView()
        update(view)
        return view
    }

    public func updateNSView(_ view: MarkdownWebView, context: Context) {
        update(view)
    }

    public static func dismantleNSView(_ view: MarkdownWebView, coordinator: ()) {
        view.dismantle()
    }

    // MARK: iOS

    public func makeUIView(context: Context) -> MarkdownWebView {
        let view = MarkdownWebView()
        update(view)
        return view
    }

    public func updateUIView(_ view: MarkdownWebView, context: Context) {
        update(view)
    }

    public static func dismantleUIView(_ view: MarkdownWebView, coordinator: ()) {
        view.dismantle()
    }

    /// Loads a preview page ahead of time, so the first preview opens as quickly
    /// as the ones after it.
    ///
    /// Call it on the main thread when a preview is likely to follow, such as
    /// when an editor appears. It does nothing if a page is already waiting.
    public static func prewarm() {
        PreviewPage.prewarm()
    }
}

extension View {
    /// Sets the style for Markdown previews in this view hierarchy.
    ///
    /// ```swift
    /// Markdown(content: $text)
    ///     .markdownStyle(MarkdownStyle(padding: 24, fontSize: 17))
    /// ```
    ///
    /// The style travels through the environment, so it can be applied to a
    /// container and picked up by any preview inside it. Changing it updates
    /// previews that are already on screen.
    /// - Parameter markdownStyle: The style to apply.
    public func markdownStyle(_ markdownStyle: MarkdownStyle) -> some View {
      return environment(\.markdownStyle, markdownStyle)
    }

    /// Sets whether Markdown previews in this view hierarchy load images from
    /// the web.
    ///
    /// They do not by default: loading an image tells its server when, and from
    /// which address, the text is being read. A blocked image is replaced by its
    /// description, linking to the original. Images embedded as `data:` URLs are
    /// always shown.
    ///
    /// Changing this while a preview is on screen reloads it.
    /// - Parameter isAllowed: Whether `http` and `https` images are loaded.
    public func markdownAllowsRemoteImages(_ isAllowed: Bool = true) -> some View {
      return environment(\.markdownAllowsRemoteImages, isAllowed)
    }
}

extension EnvironmentValues {
  fileprivate var markdownStyle: MarkdownStyle {
    get { self[MarkdownStyleKey.self] }
    set {
        self[MarkdownStyleKey.self] = newValue
    }
  }
}

private struct MarkdownStyleKey: EnvironmentKey {
  static let defaultValue = MarkdownStyle()
}

extension EnvironmentValues {
  var markdownAllowsRemoteImages: Bool {
    get { self[MarkdownAllowsRemoteImagesKey.self] }
    set { self[MarkdownAllowsRemoteImagesKey.self] = newValue }
  }
}

private struct MarkdownAllowsRemoteImagesKey: EnvironmentKey {
  static let defaultValue = false
}

#if DEBUG
struct Markdown_Previews: PreviewProvider {
    static var previews: some View {
        Markdown(content: "## Hello World\n\nMarkdown Preview.")
    }
}
#endif
