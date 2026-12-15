import SwiftUI
import WebKit

@MainActor
final class ProviderWebController {
    private(set) var isActive = false
    private weak var webView: WKWebView?
    private var finish: ((ProviderWebOutcome) -> Void)?
    private var receiveCallback: ((URL) throws -> ProviderWebCompletion?)?

    func cancel() {
        conclude(.cancelled)
    }

    func stopForSignOut() {
        conclude(.cancelled)
    }

    @discardableResult
    func receive(_ url: URL) -> Bool {
        guard isActive, let receiveCallback else { return false }
        do {
            guard let completion = try receiveCallback(url) else { return false }
            conclude(.completed(completion))
        } catch let error as ProviderWebFailure {
            conclude(.failed(error))
        } catch {
            conclude(.failed(.untrustedCallback))
        }
        return true
    }

    func attach(_ webView: WKWebView, router: ProviderWebRouter, flow: ProviderWebFlow,
                finish: @escaping (ProviderWebOutcome) -> Void) {
        self.webView = webView
        self.finish = finish
        receiveCallback = { try router.completion(for: $0, flow: flow) }
        isActive = true
    }

    fileprivate func detach(_ webView: WKWebView) {
        guard self.webView === webView else { return }
        webView.stopLoading()
        self.webView = nil
        finish = nil
        receiveCallback = nil
        isActive = false
    }

    fileprivate func conclude(_ outcome: ProviderWebOutcome) {
        guard isActive else { return }
        webView?.stopLoading()
        isActive = false
        let callback = finish
        finish = nil
        receiveCallback = nil
        callback?(outcome)
    }
}

struct ProviderWebView: UIViewRepresentable {
    let page: ProviderWebPage
    let flow: ProviderWebFlow
    let router: ProviderWebRouter
    let webViewConfiguration: WKWebViewConfiguration
    let controller: ProviderWebController
    let onOpenExternal: (URL) -> Void
    let onOutcome: (ProviderWebOutcome) -> Void

    func makeCoordinator() -> Coordinator {
        Coordinator(flow: flow, router: router, onOpenExternal: onOpenExternal, controller: controller)
    }

    func makeUIView(context: Context) -> WKWebView {
        if let script = page.initializationScript {
            webViewConfiguration.userContentController.addUserScript(
                WKUserScript(source: script, injectionTime: .atDocumentStart, forMainFrameOnly: true)
            )
        }
        webViewConfiguration.userContentController.add(context.coordinator, name: "post0Native")
        let webView = WKWebView(frame: .zero, configuration: webViewConfiguration)
        webView.navigationDelegate = context.coordinator
        controller.attach(webView, router: router, flow: flow, finish: onOutcome)
        context.coordinator.observeSignIn(webView)
        webView.load(URLRequest(url: page.url))
        return webView
    }

    func updateUIView(_ webView: WKWebView, context: Context) {}

    static func dismantleUIView(_ webView: WKWebView, coordinator: Coordinator) {
        webView.configuration.userContentController.removeScriptMessageHandler(forName: "post0Native")
        coordinator.stopObservingSignIn()
        coordinator.controller.detach(webView)
        webView.navigationDelegate = nil
    }

    @MainActor
    final class Coordinator: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
        let controller: ProviderWebController
        private let policy: ProviderWebNavigationPolicy
        private let router: ProviderWebRouter
        private let onOpenExternal: (URL) -> Void
        private let flow: ProviderWebFlow
        private var urlObservation: NSKeyValueObservation?

        init(flow: ProviderWebFlow, router: ProviderWebRouter,
             onOpenExternal: @escaping (URL) -> Void,
             controller: ProviderWebController) {
            policy = ProviderWebNavigationPolicy(router: router, flow: flow)
            self.router = router
            self.onOpenExternal = onOpenExternal
            self.controller = controller
            self.flow = flow
        }

        // Web sign-in never sends a post0:// callback: the page reloads and the
        // server redirects into the app. Watch the page URL and finish once it
        // leaves /auth with an auth cookie set.
        func observeSignIn(_ webView: WKWebView) {
            guard flow == .signIn else { return }
            urlObservation = webView.observe(\.url, options: [.new]) { [weak self] webView, _ in
                Task { @MainActor in self?.completeSignInIfSignedIn(webView) }
            }
        }

        func stopObservingSignIn() {
            urlObservation?.invalidate()
            urlObservation = nil
        }

        private func completeSignInIfSignedIn(_ webView: WKWebView) {
            guard controller.isActive, let url = webView.url,
                  router.leftSignInPages(url, flow: flow) else { return }
            let cookieStore = webView.configuration.websiteDataStore.httpCookieStore
            Task { @MainActor [weak self] in
                let cookies = await cookieStore.allCookies()
                guard let self, cookies.contains(where: { $0.name == "auth" && !$0.value.isEmpty }) else { return }
                self.stopObservingSignIn()
                self.controller.conclude(.completed(.signedIn))
            }
        }

        func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = navigationAction.request.url else {
                controller.conclude(.failed(.unsupportedNavigation))
                decisionHandler(.cancel)
                return
            }
            switch policy.decision(for: url) {
            case .allow:
                decisionHandler(.allow)
            case let .complete(completion):
                decisionHandler(.cancel)
                controller.conclude(.completed(completion))
            case let .fail(error):
                decisionHandler(.cancel)
                controller.conclude(.failed(error))
            }
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            controller.conclude(.failed(.navigationFailed(error.localizedDescription)))
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!,
                     withError error: Error) {
            controller.conclude(.failed(.navigationFailed(error.localizedDescription)))
        }

        func userContentController(_ userContentController: WKUserContentController,
                                   didReceive message: WKScriptMessage) {
            do {
                let origin = message.frameInfo.securityOrigin
                guard router.trustsBridgeOrigin(
                    scheme: origin.protocol,
                    host: origin.host,
                    port: origin.port,
                    isMainFrame: message.frameInfo.isMainFrame
                ) else {
                    throw ProviderWebFailure.malformedBridgeMessage
                }
                onOpenExternal(try ProviderWebExternalRequest(messageBody: message.body).url)
            } catch let error as ProviderWebFailure {
                controller.conclude(.failed(error))
            } catch {
                controller.conclude(.failed(.malformedBridgeMessage))
            }
        }
    }
}
