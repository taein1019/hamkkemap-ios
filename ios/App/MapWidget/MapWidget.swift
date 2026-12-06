import WidgetKit
import SwiftUI
import UIKit
import ImageIO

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
    let maxPixel: CGFloat
}

// 위젯은 너무 큰 그림을 보여 주지 못하고 빈칸이 돼요. 이 휴대폰의 위젯 크기에 맞게 줄여서 읽어요
private func mapImage(_ file: URL, _ maxPixel: CGFloat) -> UIImage? {
    let options: [CFString: Any] = [
        kCGImageSourceCreateThumbnailFromImageAlways: true,
        kCGImageSourceThumbnailMaxPixelSize: maxPixel
    ]
    guard let source = CGImageSourceCreateWithURL(file as CFURL, nil),
          let image = CGImageSourceCreateThumbnailAtIndex(source, 0, options as CFDictionary) else { return nil }
    return UIImage(cgImage: image)
}

private func pixels(_ context: TimelineProviderContext) -> CGFloat {
    max(context.displaySize.width, context.displaySize.height) * UIScreen.main.scale
}

struct MapProvider: TimelineProvider {
    func placeholder(in context: Context) -> MapEntry { MapEntry(date: Date(), file: nil, maxPixel: pixels(context)) }

    func getSnapshot(in context: Context, completion: @escaping (MapEntry) -> Void) {
        completion(entry(Date(), mapFiles(), pixels(context)))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<MapEntry>) -> Void) {
        let files = mapFiles()
        let now = Date()
        let slot = (now.timeIntervalSince1970 / step).rounded(.down)
        let entries = (0..<8).map { index -> MapEntry in
            entry(index == 0 ? now : Date(timeIntervalSince1970: (slot + Double(index)) * step), files, pixels(context))
        }
        completion(Timeline(entries: entries, policy: .atEnd))
    }

    // 그림 번호는 시각으로 정해서, 시간표를 다시 만들어도 순서가 이어져요
    private func entry(_ date: Date, _ files: [URL], _ maxPixel: CGFloat) -> MapEntry {
        guard !files.isEmpty else { return MapEntry(date: date, file: nil, maxPixel: maxPixel) }
        return MapEntry(date: date, file: files[Int(date.timeIntervalSince1970 / step) % files.count], maxPixel: maxPixel)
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
        if let file = entry.file, let image = mapImage(file, entry.maxPixel) {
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
        .supportedFamilies([.systemSmall, .systemLarge])
        .withoutMargins()
    }
}
