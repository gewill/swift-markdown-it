//
//  BaseMarkdownGroup.swift
//  Example
//
//  Created by 王楚江 on 2022/3/11.
//
import MarkdownIt
import SwiftUI

struct BaseMarkdownGroup: View {
    @State private var mdStr: String = """
        Base Markdown
        ===

        A preview based on [markdown-it](https://github.com/markdown-it/markdown-it), for SwiftUI, UIKit and AppKit.

        ## Installation

        You can add this package to an Xcode project by adding it as a package dependency.

        1. From the File menu, select Add Packages…
        2. Enter https://github.com/gewill/swift-markdown-it in the Search or Enter Package URL search field
        3. Link `MarkdownIt` to your application target

        Or add the following to `Package.swift`:

        ```swift
        .package(url: "https://github.com/gewill/swift-markdown-it", branch: "main")
        ```

        Or [add the package in Xcode](https://developer.apple.com/documentation/xcode/adding_package_dependencies_to_your_app).


        
        ## Usage

        ```swift
        import SwiftUI
        import MarkdownIt

        struct ContentView: View {
            @State private var mdStr: String = \"\""
              ## Hello World
              
              Render Markdown text in SwiftUI.
              \"\""
            var body: some View {
              VStack {
                Markdown(content: $mdStr)
                TextEditor(text: $mdStr)
              }
            }
        }
        ```

        ## License

        Licensed under the MIT License.
        
        Here is a simple footnote[^1]. With some additional text after it.

        [^1]: My reference.
        
        """
    var body: some View {
        Markdown(content: $mdStr)
            .markdownAllowsRemoteImages()
    }
}
