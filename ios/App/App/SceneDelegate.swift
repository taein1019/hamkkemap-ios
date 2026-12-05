import UIKit
import Capacitor
import WebKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = MapViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

// 코스 지도 칸은 바깥 지도 페이지(naver-map.html)를 액자(iframe)로 보여 줘요.
// WKWebView 는 액자에서도 "bridge" 로 메시지를 보낼 수 있어서, 앱 화면(맨 바깥 화면)에서 온 것만 Capacitor 에 넘겨요.
final class MapViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(HomeWidgetPlugin())   // 홈 화면 위젯 그림 저장
        guard let webView = webView, let handler = webView.navigationDelegate as? WebViewDelegationHandler else { return }
        let controller = webView.configuration.userContentController
        controller.removeScriptMessageHandler(forName: "bridge")
        controller.add(MainFrameOnly(target: handler), name: "bridge")
    }
}

private final class MainFrameOnly: NSObject, WKScriptMessageHandler {
    private let target: WKScriptMessageHandler
    init(target: WKScriptMessageHandler) { self.target = target }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame else { return }
        target.userContentController(userContentController, didReceive: message)
    }
}
