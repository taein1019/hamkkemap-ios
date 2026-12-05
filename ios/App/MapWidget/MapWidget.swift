import WidgetKit
import SwiftUI
import UIKit

// 홈 화면 위젯 "우리 지도". 앱이 앱 그룹 폴더에 저장해 둔 지도 그림만 보여 주고, 서버에는 접속하지 않아요.
private let appGroup = "group.com.taeincompany.hamkkemap"
private let step: TimeInterval = 10800   // 3시간마다 다음 그림

private func mapFiles() -> [URL] {
    guard let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup) else { return [] }
    let folder = root.appendingPathComponent("widget", isDirectory: true)
    let files = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
    return files.filter { $0.pathExtension == "jpg" }.sorted { $0.lastPathComponent < $1.lastPathComponent }
}

struct MapEntry: TimelineEntry {
    let date: Date
    let file: URL?
}

struct MapProvider: TimelineProvider {
    func placeholder(in context: Context) -> MapEntry { MapEntry(date: Date(), file: nil) }

    func getSnapshot(in context: Context, completion: @escaping (MapEntry) -> Void) {
        completion(entry(Date(), mapFiles()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<MapEntry>) -> Void) {
        let files = mapFiles()
        let now = Date()
        let slot = (now.timeIntervalSince1970 / step).rounded(.down)
        let entries = (0..<8).map { index -> MapEntry in
            entry(index == 0 ? now : Date(timeIntervalSince1970: (slot + Double(index)) * step), files)
        }
        completion(Timeline(entries: entries, policy: .atEnd))
    }

    // 그림 번호는 시각으로 정해서, 시간표를 다시 만들어도 순서가 이어져요
    private func entry(_ date: Date, _ files: [URL]) -> MapEntry {
        guard !files.isEmpty else { return MapEntry(date: date, file: nil) }
        return MapEntry(date: date, file: files[Int(date.timeIntervalSince1970 / step) % files.count])
    }
}

struct MapWidgetView: View {
    let entry: MapEntry

    var body: some View {
        content
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .mapBackground(Color(red: 230 / 255, green: 223 / 255, blue: 1))   // #e6dfff
    }

    @ViewBuilder private var content: some View {
        if let file = entry.file, let image = UIImage(contentsOfFile: file.path) {
            Image(uiImage: image).resizable().scaledToFit()
        } else {
            Text("함께할지도를 열면 우리 지도가 보여요")
                .font(.footnote)
                .multilineTextAlignment(.center)
                .foregroundColor(Color(red: 43 / 255, green: 35 / 255, blue: 64 / 255))
                .padding(16)
        }
    }
}

private extension View {
    @ViewBuilder func mapBackground(_ color: Color) -> some View {
        if #available(iOSApplicationExtension 17.0, *) {
            containerBackground(color, for: .widget)
        } else {
            background(color)
        }
    }
}

private extension WidgetConfiguration {
    func withoutMargins() -> some WidgetConfiguration {
        if #available(iOSApplicationExtension 17.0, *) {
            return contentMarginsDisabled()
        } else {
            return self
        }
    }
}

@main
struct HomeMapWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "HomeMapWidget", provider: MapProvider()) { entry in
            MapWidgetView(entry: entry)
        }
        .configurationDisplayName("우리 지도")
        .description("사진으로 채운 우리 지도를 봐요.")
        .supportedFamilies([.systemLarge])
        .withoutMargins()
    }
}
