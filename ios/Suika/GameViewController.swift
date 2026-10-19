import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let window = UIWindow(frame: UIScreen.main.bounds)
        window.rootViewController = GameViewController()
        self.window = window
        window.makeKeyAndVisible()
        return true
    }
}

// Serves the bundled game under a stable origin, including ES modules and localStorage.
final class GameAssets: NSObject, WKURLSchemeHandler {
    private let root: URL
    init(root: URL) { self.root = root.standardizedFileURL }

    func webView(_ webView: WKWebView, start urlSchemeTask: WKURLSchemeTask) {
        guard let url = urlSchemeTask.request.url,
              url.scheme == "suika", url.host == "app", url.path.hasPrefix("/assets/") else {
            urlSchemeTask.didFailWithError(URLError(.unsupportedURL)); return
        }
        let relative = String(url.path.dropFirst("/assets/".count))
        let file = root.appendingPathComponent(relative).standardizedFileURL
        guard !relative.isEmpty, !relative.contains("\\"), !relative.contains("\0"),
              !relative.split(separator: "/").contains(".."),
              file.path.hasPrefix(root.path + "/"),
              let data = try? Data(contentsOf: file) else {
            urlSchemeTask.didFailWithError(URLError(.fileDoesNotExist)); return
        }
        let types = ["html": "text/html", "js": "text/javascript", "css": "text/css", "svg": "image/svg+xml", "png": "image/png", "json": "application/json", "txt": "text/plain"]
        let response = URLResponse(url: url, mimeType: types[file.pathExtension.lowercased()] ?? "application/octet-stream", expectedContentLength: data.count, textEncodingName: "utf-8")
        urlSchemeTask.didReceive(response)
        urlSchemeTask.didReceive(data)
        urlSchemeTask.didFinish()
    }

    func webView(_ webView: WKWebView, stop urlSchemeTask: WKURLSchemeTask) { }
}

final class WeakGameMessages: NSObject, WKScriptMessageHandler {
    weak var owner: GameViewController?
    init(_ owner: GameViewController) { self.owner = owner }
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        owner?.receive(message)
    }
}

final class GameViewController: UIViewController, WKNavigationDelegate {
    private var web: WKWebView!
    private var exportInProgress = false
    private var backgroundTask = UIBackgroundTaskIdentifier.invalid
    private let haptic = UIImpactFeedbackGenerator(style: .light)

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 16/255, green: 27/255, blue: 23/255, alpha: 1)
        overrideUserInterfaceStyle = .dark
        guard let game = Bundle.main.resourceURL?.appendingPathComponent("Game"),
              let bridgeURL = Bundle.main.url(forResource: "ios-bridge", withExtension: "js"),
              let bridge = try? String(contentsOf: bridgeURL, encoding: .utf8) else {
            showFailure("游戏资源缺失，请重新安装完整版本。"); return
        }
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        configuration.allowsInlineMediaPlayback = true
        configuration.mediaTypesRequiringUserActionForPlayback = .all
        configuration.setURLSchemeHandler(GameAssets(root: game), forURLScheme: "suika")
        configuration.userContentController.add(WeakGameMessages(self), name: "suikaIOS")
        configuration.userContentController.addUserScript(WKUserScript(source: bridge, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        web = WKWebView(frame: .zero, configuration: configuration)
        web.navigationDelegate = self
        web.isOpaque = false
        web.backgroundColor = view.backgroundColor
        web.scrollView.backgroundColor = view.backgroundColor
        web.scrollView.isScrollEnabled = false
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        NSLayoutConstraint.activate([
            web.leadingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: view.safeAreaLayoutGuide.trailingAnchor),
            web.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            web.bottomAnchor.constraint(equalTo: view.safeAreaLayoutGuide.bottomAnchor)
        ])
        NotificationCenter.default.addObserver(self, selector: #selector(pauseForBackground), name: UIApplication.willResignActiveNotification, object: nil)
        web.load(URLRequest(url: URL(string: "suika://app/assets/index.html")!))
    }

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }
    override var prefersHomeIndicatorAutoHidden: Bool { true }

    @objc private func pauseForBackground() {
        guard let web = web else { return }
        if backgroundTask == .invalid {
            backgroundTask = UIApplication.shared.beginBackgroundTask(withName: "Save game checkpoint") { [weak self] in self?.endBackgroundTask() }
        }
        web.evaluateJavaScript("window.suikaLifecycle && window.suikaLifecycle.pause()") { [weak self] _, _ in self?.endBackgroundTask() }
    }

    private func endBackgroundTask() {
        if backgroundTask != .invalid { UIApplication.shared.endBackgroundTask(backgroundTask); backgroundTask = .invalid }
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = navigationAction.request.url
        decisionHandler(url?.scheme == "suika" && url?.host == "app" && url?.path.hasPrefix("/assets/") == true ? .allow : .cancel)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        // Reload recovers an unfinished checkpoint through the existing record store.
        webView.reload()
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        showFailure("游戏资源未能加载：\(error.localizedDescription)")
    }

    private func showFailure(_ message: String) {
        let label = UILabel()
        label.numberOfLines = 0
        label.textAlignment = .center
        label.textColor = .white
        label.text = message
        label.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(label)
        NSLayoutConstraint.activate([label.centerXAnchor.constraint(equalTo: view.centerXAnchor), label.centerYAnchor.constraint(equalTo: view.centerYAnchor), label.widthAnchor.constraint(lessThanOrEqualTo: view.widthAnchor, constant: -48)])
    }

    func receive(_ message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame,
              message.frameInfo.securityOrigin.protocol == "suika", message.frameInfo.securityOrigin.host == "app",
              let body = message.body as? [String: Any], let action = body["action"] as? String else { return }
        if action == "haptic" { haptic.impactOccurred(); return }
        guard action == "export", let id = body["id"] as? String,
              id.range(of: "^export-[0-9]{1,10}$", options: .regularExpression) != nil else { return }
        guard !exportInProgress else { reply(id, ["ok": false, "error": "请先完成当前导出"]); return }
        guard let format = body["format"] as? String, ["csv", "json"].contains(format),
              let text = body["body"] as? String, let data = text.data(using: .utf8), data.count <= 20 * 1024 * 1024 else {
            reply(id, ["ok": false, "error": "导出内容无效或超出 20 MB"]); return
        }
        guard presentedViewController == nil else { reply(id, ["ok": false, "error": "请先关闭当前窗口"]); return }
        do {
            let directory = FileManager.default.temporaryDirectory.appendingPathComponent("suika-export-" + UUID().uuidString)
            try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
            let file = directory.appendingPathComponent("西瓜切水果-游戏记录." + format)
            try data.write(to: file, options: .atomic)
            let share = UIActivityViewController(activityItems: [file], applicationActivities: nil)
            share.popoverPresentationController?.sourceView = view
            share.popoverPresentationController?.sourceRect = CGRect(x: view.bounds.midX, y: view.bounds.midY, width: 1, height: 1)
            share.completionWithItemsHandler = { [weak self] _, completed, _, error in
                self?.exportInProgress = false
                self?.reply(id, error == nil ? ["ok": true, "canceled": !completed] : ["ok": false, "error": error!.localizedDescription])
                try? FileManager.default.removeItem(at: directory)
            }
            exportInProgress = true
            present(share, animated: true)
        } catch { reply(id, ["ok": false, "error": error.localizedDescription]) }
    }

    private func reply(_ id: String, _ result: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: ["id": id, "result": result]), let json = String(data: data, encoding: .utf8) else { return }
        web?.evaluateJavaScript("window.__suikaIOSReply && window.__suikaIOSReply(\(json))", completionHandler: nil)
    }

    deinit {
        NotificationCenter.default.removeObserver(self)
        let task = backgroundTask
        if task != .invalid {
            DispatchQueue.main.async { UIApplication.shared.endBackgroundTask(task) }
        }
    }
}
