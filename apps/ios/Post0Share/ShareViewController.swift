import SwiftUI
import UIKit

final class ShareViewController: UIViewController {
    private let model = ShareModel(sessions: KeychainSharedSessionStore.bundled(), snapshots: .shared(), outbox: .shared())

    override func viewDidLoad() {
        super.viewDidLoad()
        overrideUserInterfaceStyle = .light
        let host = UIHostingController(rootView: ShareRootView(model: model, cancel: { [weak self] in self?.cancel() },
                                                               done: { [weak self] in self?.finish() }))
        addChild(host)
        host.view.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(host.view)
        NSLayoutConstraint.activate([
            host.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            host.view.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            host.view.topAnchor.constraint(equalTo: view.topAnchor),
            host.view.bottomAnchor.constraint(equalTo: view.bottomAnchor)
        ])
        host.didMove(toParent: self)
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        let providers = (extensionContext?.inputItems ?? []).compactMap { ($0 as? NSExtensionItem)?.attachments }.flatMap { $0 }
        Task { await model.start(with: providers) }
    }

    private func cancel() {
        extensionContext?.cancelRequest(withError: NSError(domain: NSCocoaErrorDomain, code: NSUserCancelledError))
    }

    private func finish() {
        extensionContext?.completeRequest(returningItems: nil)
    }
}
