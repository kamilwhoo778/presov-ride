// Prešov as an app: the game's own files in a full-screen web view, without the browser around it.
import AVFoundation
import UIKit
import WebKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  func application(_ app: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
    try? AVAudioSession.sharedInstance().setCategory(.playback, options: .mixWithOthers)
    app.isIdleTimerDisabled = true
    window = UIWindow(frame: UIScreen.main.bounds)
    window?.rootViewController = Game()
    window?.makeKeyAndVisible()
    return true
  }
}

// Serves the bundled files under presov://city/…
final class Files: NSObject, WKURLSchemeHandler {
  private let root = Bundle.main.resourceURL!.appendingPathComponent("game", isDirectory: true).standardizedFileURL
  private let reading = DispatchQueue(label: "files", qos: .userInitiated, attributes: .concurrent)
  private var live = Set<ObjectIdentifier>() // touched on the main thread only
  private let types = ["html": "text/html", "js": "text/javascript", "mjs": "text/javascript", "css": "text/css", "json": "application/json", "webp": "image/webp",
    "png": "image/png", "jpg": "image/jpeg", "mp3": "audio/mpeg", "glb": "model/gltf-binary", "wasm": "application/wasm", "txt": "text/plain"]

  func webView(_ view: WKWebView, start task: WKURLSchemeTask) {
    let id = ObjectIdentifier(task), url = task.request.url!
    live.insert(id)
    reading.async {
      var file = self.root.appendingPathComponent(url.path).standardizedFileURL
      if url.path.hasSuffix("/") { file.appendPathComponent("index.html") }
      let data = file.path.hasPrefix(self.root.path + "/") ? try? Data(contentsOf: file, options: .mappedIfSafe) : nil
      let type = self.types[file.pathExtension] ?? "application/octet-stream", text = type.hasPrefix("text") || type.hasSuffix("json")
      let head = ["Content-Type": text ? type + "; charset=utf-8" : type, "Content-Length": String(data?.count ?? 0), "Cache-Control": "no-store"]
      DispatchQueue.main.async {
        guard self.live.remove(id) != nil else { return } // the page has given up on it
        task.didReceive(HTTPURLResponse(url: url, statusCode: data == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: head)!)
        task.didReceive(data ?? Data())
        task.didFinish()
      }
    }
  }
  func webView(_ view: WKWebView, stop task: WKURLSchemeTask) { live.remove(ObjectIdentifier(task)) }
}

final class Game: UIViewController, WKNavigationDelegate, WKScriptMessageHandler {
  private var web: WKWebView!
  private let store = UserDefaults.standard
  override var prefersStatusBarHidden: Bool { true }
  override var prefersHomeIndicatorAutoHidden: Bool { true }
  override var preferredScreenEdgesDeferringSystemGestures: UIRectEdge { .all }
  override var supportedInterfaceOrientations: UIInterfaceOrientationMask { .all }

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = UIColor(red: 0.11, green: 0.114, blue: 0.122, alpha: 1)
    let set = WKWebViewConfiguration()
    set.setURLSchemeHandler(Files(), forURLScheme: "presov")
    set.allowsInlineMediaPlayback = true
    set.mediaTypesRequiringUserActionForPlayback = []
    set.userContentController.add(self, name: "app")
    web = WKWebView(frame: view.bounds, configuration: set)
    web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    web.navigationDelegate = self
    web.isOpaque = false
    web.backgroundColor = .clear
    web.scrollView.isScrollEnabled = false
    web.scrollView.contentInsetAdjustmentBehavior = .never
    web.allowsLinkPreview = false
    if #available(iOS 16.4, *) { web.isInspectable = true }
    view.addSubview(web)
    open()
  }
  // The page learns how much memory the phone has and how often the picture was too heavy for it.
  private func open() {
    let memory = Double(ProcessInfo.processInfo.physicalMemory) / 1_073_741_824, falls = store.integer(forKey: "falls")
    let scripts = web.configuration.userContentController
    scripts.removeAllUserScripts()
    scripts.addUserScript(WKUserScript(source: "window.presovApp = { memory: \(memory), falls: \(falls) }", injectionTime: .atDocumentStart, forMainFrameOnly: true))
    web.load(URLRequest(url: URL(string: "presov://city/index.html")!))
  }
  func webViewWebContentProcessDidTerminate(_ view: WKWebView) {
    if UIApplication.shared.applicationState == .active { store.set(min(2, store.integer(forKey: "falls") + 1), forKey: "falls") }
    open()
  }
  func userContentController(_ all: WKUserContentController, didReceive message: WKScriptMessage) {
    if message.body as? String == "fresh" { store.set(0, forKey: "falls") }
  }
  func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
    guard let url = action.request.url, let scheme = url.scheme, scheme.hasPrefix("http") else { return decisionHandler(.allow) }
    UIApplication.shared.open(url)
    decisionHandler(.cancel)
  }
}
