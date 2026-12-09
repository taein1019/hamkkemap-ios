import Foundation
import Capacitor
import WidgetKit

// 홈 화면 위젯에 보여 줄 지도 그림을 앱 그룹 폴더에 저장하고 지워요. 위젯 확장(MapWidget)이 같은 폴더를 읽어요.
@objc(HomeWidgetPlugin)
public class HomeWidgetPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "HomeWidget"
    public let jsName = "HomeWidget"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "save", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "count", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clear", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setInfo", returnType: CAPPluginReturnPromise)
    ]

    private static let group = "group.com.taeincompany.hamkkemap"

    private func folders() -> (live: URL, temp: URL)? {
        guard let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Self.group) else { return nil }
        return (root.appendingPathComponent("widget", isDirectory: true), root.appendingPathComponent("widget.tmp", isDirectory: true))
    }

    // D-day용 시작한 날짜. 그림 폴더와 따로 두어서, 그림을 새로 저장해도 지워지지 않아요
    private func infoURL() -> URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: Self.group)?.appendingPathComponent("widget-info.json")
    }

    @objc func setInfo(_ call: CAPPluginCall) {
        guard var url = infoURL() else { return call.reject("앱 그룹 폴더를 열 수 없어요") }
        let anniv = call.getString("anniv") ?? ""
        do {
            if anniv.isEmpty {
                if FileManager.default.fileExists(atPath: url.path) { try FileManager.default.removeItem(at: url) }
            } else {
                let info: [String: String] = ["anniv": anniv, "label": call.getString("label") ?? "", "accent": call.getString("accent") ?? "", "on": call.getString("on") ?? "", "kind": call.getString("kind") ?? ""]
                try JSONSerialization.data(withJSONObject: info).write(to: url, options: .atomic)
                var values = URLResourceValues()
                values.isExcludedFromBackup = true
                try url.setResourceValues(values)
            }
        } catch {
            return call.reject("날짜를 저장하지 못했어요: \(error.localizedDescription)")
        }
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    @objc func save(_ call: CAPPluginCall) {
        guard let images = call.getArray("images", String.self), !images.isEmpty, images.count <= 6 else { return call.reject("그림이 없어요") }
        guard let dir = folders() else { return call.reject("앱 그룹 폴더를 열 수 없어요") }
        let fm = FileManager.default
        do {
            // 임시 폴더에 모두 쓴 뒤 한 번에 바꿔요. 중간에 실패하면 이전 그림이 남아요
            if fm.fileExists(atPath: dir.temp.path) { try fm.removeItem(at: dir.temp) }
            try fm.createDirectory(at: dir.temp, withIntermediateDirectories: true)
            for (index, text) in images.enumerated() {
                guard let data = Data(base64Encoded: text) else { return call.reject("그림을 읽을 수 없어요") }
                try data.write(to: dir.temp.appendingPathComponent("map-\(index).jpg"))
            }
            // 사진이 iCloud 백업으로 올라가지 않게
            var temp = dir.temp
            var values = URLResourceValues()
            values.isExcludedFromBackup = true
            try temp.setResourceValues(values)
            if fm.fileExists(atPath: dir.live.path) { try fm.removeItem(at: dir.live) }
            try fm.moveItem(at: dir.temp, to: dir.live)
        } catch {
            return call.reject("그림을 저장하지 못했어요: \(error.localizedDescription)")
        }
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }

    // 저장된 그림 수. 앱이 "그림이 이미 있는지" 확인해요
    @objc func count(_ call: CAPPluginCall) {
        guard let dir = folders() else { return call.reject("앱 그룹 폴더를 열 수 없어요") }
        let files = (try? FileManager.default.contentsOfDirectory(atPath: dir.live.path)) ?? []
        call.resolve(["count": files.filter { $0.hasSuffix(".jpg") }.count])
    }

    @objc func clear(_ call: CAPPluginCall) {
        guard let dir = folders() else { return call.reject("앱 그룹 폴더를 열 수 없어요") }
        let fm = FileManager.default
        do {
            for url in [dir.live, dir.temp, infoURL()].compactMap({ $0 }) where fm.fileExists(atPath: url.path) { try fm.removeItem(at: url) }
        } catch {
            return call.reject("그림을 지우지 못했어요: \(error.localizedDescription)")
        }
        WidgetCenter.shared.reloadAllTimelines()
        call.resolve()
    }
}
