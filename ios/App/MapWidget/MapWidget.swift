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

// 앱이 넘겨 준 시작한 날짜. 숫자는 위젯이 날마다 직접 세요
struct DayInfo {
    let start: Date
    let label: String
    let accent: Color
    let onAccent: Color   // 알약 안 글씨·아이콘 색 (연보라 위에서는 진한 색)
    let symbol: String   // 모임 종류별 아이콘
}

private func dayInfo() -> DayInfo? {
    guard let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup),
          let data = try? Data(contentsOf: root.appendingPathComponent("widget-info.json")),
          let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: String],
          let text = json["anniv"] else { return nil }
    let parts = text.split(separator: "-").compactMap { Int($0) }
    guard parts.count == 3,
          let start = Calendar.current.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2])) else { return nil }
    func color(_ hex: String?, _ fallback: Color) -> Color {
        guard let hex = hex, hex.count == 7, hex.hasPrefix("#"), let value = Int(hex.dropFirst(), radix: 16) else { return fallback }
        return Color(red: Double((value >> 16) & 255) / 255, green: Double((value >> 8) & 255) / 255, blue: Double(value & 255) / 255)
    }
    let accent = color(json["accent"], Color(red: 184 / 255, green: 151 / 255, blue: 250 / 255))   // #b897fa 로고 연보라
    let onAccent = color(json["on"], Color(red: 43 / 255, green: 35 / 255, blue: 64 / 255))   // #2b2340
    let symbol = ["friends": "person.2.fill", "family": "house.fill"][json["kind"] ?? ""] ?? "heart.fill"
    return DayInfo(start: start, label: json["label"] ?? "", accent: accent, onAccent: onAccent, symbol: symbol)
}

// 앱의 D-day와 같은 규칙: 시작한 날이 1일째, 아직 안 왔으면 D-3
private func dayText(_ info: DayInfo, _ date: Date) -> (big: String, caption: String) {
    let cal = Calendar.current
    let days = (cal.dateComponents([.day], from: cal.startOfDay(for: info.start), to: cal.startOfDay(for: date)).day ?? 0) + 1
    if days > 0 {
        let number = NumberFormatter()
        number.numberStyle = .decimal
        return ("\(number.string(from: NSNumber(value: days)) ?? String(days))일", info.label + "부터")
    }
    return ("D-\(1 - days)", info.label)
}

struct MapEntry: TimelineEntry {
    let date: Date
    let file: URL?
    let maxPixel: CGFloat
    var info: DayInfo? = nil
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
        completion(entry(Date(), mapFiles(), pixels(context), dayInfo()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<MapEntry>) -> Void) {
        let files = mapFiles()
        let info = dayInfo()
        let now = Date()
        let slot = (now.timeIntervalSince1970 / step).rounded(.down)
        let entries = (0..<8).map { index -> MapEntry in
            entry(index == 0 ? now : Date(timeIntervalSince1970: (slot + Double(index)) * step), files, pixels(context), info)
        }
        completion(Timeline(entries: entries, policy: .atEnd))
    }

    // 그림 번호는 시각으로 정해서, 시간표를 다시 만들어도 순서가 이어져요
    private func entry(_ date: Date, _ files: [URL], _ maxPixel: CGFloat, _ info: DayInfo?) -> MapEntry {
        guard !files.isEmpty else { return MapEntry(date: date, file: nil, maxPixel: maxPixel) }
        return MapEntry(date: date, file: files[Int(date.timeIntervalSince1970 / step) % files.count], maxPixel: maxPixel, info: info)
    }
}

struct MapWidgetView: View {
    let entry: MapEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        content
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .mapBackground(Color(red: 230 / 255, green: 223 / 255, blue: 1))   // #e6dfff
    }

    @ViewBuilder private var content: some View {
        if let file = entry.file, let image = mapImage(file, entry.maxPixel) {
            ZStack(alignment: .bottomTrailing) {
                Image(uiImage: image).resizable().scaledToFit()
                if let info = entry.info { dayCard(info) }
            }
        } else {
            Text("함께할지도를 열면 우리 지도가 보여요")
                .font(.footnote)
                .multilineTextAlignment(.center)
                .foregroundColor(Color(red: 43 / 255, green: 35 / 255, blue: 64 / 255))
                .padding(16)
        }
    }
}

extension MapWidgetView {
    // 지도 오른쪽 아래의 알약: 모임 색 바탕에 아이콘과 숫자 한 줄
    fileprivate func dayCard(_ info: DayInfo) -> some View {
        let small = family == .systemSmall
        let text = dayText(info, entry.date)
        return HStack(spacing: small ? 3 : 5) {
            Image(systemName: info.symbol).font(.system(size: small ? 11 : 17, weight: .bold))
            Text(text.big).font(.system(size: small ? 14 : 21, weight: .bold, design: .rounded))
        }
        .foregroundColor(info.onAccent)
        .lineLimit(1)
        .minimumScaleFactor(0.6)
        .padding(.horizontal, small ? 9 : 15)
        .padding(.vertical, small ? 5 : 8)
        .background(info.accent)
        .clipShape(Capsule())
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(Text(text.caption + " " + text.big))
        .padding(small ? 8 : 14)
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
        .description("사진으로 채운 우리 지도와 함께한 날을 봐요.")
        .supportedFamilies([.systemSmall, .systemLarge])
        .withoutMargins()
    }
}
