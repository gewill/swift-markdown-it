import MarkdownIt
import SwiftUI

/// `MarkdownWebView` without SwiftUI: an ordinary view controller with an editor
/// above the preview. SwiftUI only puts it on screen.
#if os(macOS)
struct PlatformViewGroup: NSViewControllerRepresentable {
    func makeNSViewController(context: Context) -> PreviewController { PreviewController() }
    func updateNSViewController(_ controller: PreviewController, context: Context) {}
}

final class PreviewController: NSViewController, NSTextViewDelegate {
    private let preview = MarkdownWebView()
    private let scrollView = NSTextView.scrollableTextView()

    override func loadView() {
        let stack = NSStackView(views: [scrollView, preview])
        stack.orientation = .vertical
        stack.alignment = .width
        stack.distribution = .fillEqually
        stack.spacing = 0
        view = stack
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        guard let editor = scrollView.documentView as? NSTextView else { return }
        editor.isRichText = false
        editor.font = .monospacedSystemFont(ofSize: 14, weight: .regular)
        editor.textContainerInset = NSSize(width: 12, height: 12)
        editor.string = sample
        editor.delegate = self
        preview.onOpenURL = { NSWorkspace.shared.open($0) }
        preview.markdown = sample
    }

    func textDidChange(_ notification: Notification) {
        guard let editor = notification.object as? NSTextView else { return }
        preview.markdown = editor.string
    }
}
#else
struct PlatformViewGroup: UIViewControllerRepresentable {
    func makeUIViewController(context: Context) -> PreviewController { PreviewController() }
    func updateUIViewController(_ controller: PreviewController, context: Context) {}
}

final class PreviewController: UIViewController, UITextViewDelegate {
    private let preview = MarkdownWebView()
    private let editor = UITextView()

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        editor.font = .preferredFont(forTextStyle: .body)
        editor.adjustsFontForContentSizeCategory = true
        editor.text = sample
        editor.delegate = self
        preview.style = MarkdownStyle(fontSize: 17, scalesWithTextSize: true)
        preview.onOpenURL = { UIApplication.shared.open($0) }
        preview.markdown = sample

        let stack = UIStackView(arrangedSubviews: [editor, preview])
        stack.axis = .vertical
        stack.distribution = .fillEqually
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        let area = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: area.topAnchor),
            stack.bottomAnchor.constraint(equalTo: area.bottomAnchor),
            stack.leadingAnchor.constraint(equalTo: area.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: area.trailingAnchor)
        ])
    }

    func textViewDidChange(_ textView: UITextView) {
        preview.markdown = textView.text
    }
}
#endif

private let sample = """
# MarkdownWebView

Edit **this text**, and the preview follows.

- [x] no SwiftUI
- [ ] $$e^{i\\pi} + 1 = 0$$

```swift
preview.markdown = editor.text
```
"""
