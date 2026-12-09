// Mac 없이 확인할 수 있는 Xcode 프로젝트 설정
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = p => readFile(new URL('../' + p, import.meta.url));
const text = async p => (await read(p)).toString('utf8');
const plistValue = (s, key) => { const m = s.match(new RegExp(`<key>${key}</key>\\s*(?:<string>([^<]*)</string>|<(true|false)\\s*/>)`)); return m && (m[1] ?? m[2]); };
const png = b => ({ w: b.readUInt32BE(16), h: b.readUInt32BE(20), colorType: b[25] });

test('권한 설명 문구는 설계와 같고, 기기 위치는 쓰는 동안만 묻는다', async () => {
  const s = await text('ios/App/App/Info.plist');
  assert.equal(plistValue(s, 'NSPhotoLibraryUsageDescription'), '고른 사진을 지도에 올리고, 사진에 담긴 촬영 위치와 시각으로 자리를 정하기 위해 필요해요.');
  assert.equal(plistValue(s, 'NSPhotoLibraryAddUsageDescription'), '만든 지도 이미지를 사진 앱에 저장하기 위해 필요해요.');
  assert.equal(plistValue(s, 'NSCameraUsageDescription'), '찍은 사진을 지도에 올리기 위해 필요해요.');
  assert.equal(plistValue(s, 'NSLocationWhenInUseUsageDescription'), '방금 찍은 위치 없는 사진에서 "지금 있는 곳으로 저장"을 누를 때 자리를 정하기 위해 필요해요.');
  assert.doesNotMatch(s, /NSLocationAlways\w*UsageDescription/);
  assert.equal(plistValue(s, 'ITSAppUsesNonExemptEncryption'), 'false');
  assert.equal(plistValue(s, 'CFBundleDevelopmentRegion'), 'ko');
  assert.equal(plistValue(s, 'CFBundleDisplayName'), '함께할지도');
});

test('아이폰 전용이고 번들 ID 는 앱과 위젯 둘이다', async () => {
  const s = await text('ios/App/App.xcodeproj/project.pbxproj');
  assert.deepEqual([...new Set([...s.matchAll(/TARGETED_DEVICE_FAMILY = ([^;]+);/g)].map(m => m[1]))], ['1']);
  assert.deepEqual([...new Set([...s.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g)].map(m => m[1]))].sort(), ['com.taeincompany.hamkkemap', 'com.taeincompany.hamkkemap.widget']);
});

test('개인정보 매니페스트가 프로젝트에 들어 있고 추적하지 않는다', async () => {
  const proj = await text('ios/App/App.xcodeproj/project.pbxproj');
  assert.equal([...proj.matchAll(/PrivacyInfo\.xcprivacy/g)].length >= 4, true, '파일 참조·빌드 파일·그룹·리소스 단계');
  const s = await text('ios/App/App/PrivacyInfo.xcprivacy');
  assert.equal(plistValue(s, 'NSPrivacyTracking'), 'false');
  assert.match(s, /NSPrivacyAccessedAPICategoryFileTimestamp[\s\S]*C617\.1/);
  for (const t of ['EmailAddress', 'Name', 'PhotosorVideos', 'PreciseLocation', 'OtherUserContent', 'UserID']) assert.match(s, new RegExp('NSPrivacyCollectedDataType' + t + '<'), t);
});

test('아이콘은 1024×1024 이고 투명 영역(알파)이 없다', async () => {
  const icon = await read('ios/App/App/Assets.xcassets/AppIcon.appiconset/AppIcon-512@2x.png');
  assert.deepEqual(png(icon), { w: 1024, h: 1024, colorType: 2 });
  assert.equal(Buffer.compare(icon, await read('resources/icon.png')), 0, 'Capacitor 기본 아이콘이 아니라 우리 아이콘');
});

test('시작 화면이 Capacitor 기본 그림이 아니라 우리 아이콘이다', async () => {
  const src = await read('resources/splash.png');
  assert.deepEqual([png(src).w, png(src).h], [2732, 2732]);
  for (const f of ['splash-2732x2732.png', 'splash-2732x2732-1.png', 'splash-2732x2732-2.png']) assert.equal(Buffer.compare(await read('ios/App/App/Assets.xcassets/Splash.imageset/' + f), src), 0, f);
});

test('출시 빌드는 저장소의 www 를 쓰고 진단 화면을 만들지 않는다', async () => {
  const s = await text('codemagic.yaml');
  const release = s.slice(s.indexOf('ios-release:'));
  assert.ok(release.length > 20);
  assert.doesNotMatch(release, /build:probe/);
  assert.match(release, /npx cap sync ios/);
  assert.doesNotMatch(await text('www/index.html'), /실기기 진단/);
});

test('앱에 App Group 권한과 위젯 저장 플러그인이 들어 있다', async () => {
  const group = 'group.com.taeincompany.hamkkemap';
  assert.ok((await text('ios/App/App/App.entitlements')).includes(`<string>${group}</string>`));
  const proj = await text('ios/App/App.xcodeproj/project.pbxproj');
  assert.equal([...proj.matchAll(/CODE_SIGN_ENTITLEMENTS = App\/App\.entitlements;/g)].length, 2, 'Debug·Release');
  assert.match(proj, /HomeWidgetPlugin\.swift in Sources \*\/,/);
  assert.match(await text('ios/App/App/SceneDelegate.swift'), /registerPluginInstance\(HomeWidgetPlugin\(\)\)/);
  const swift = await text('ios/App/App/HomeWidgetPlugin.swift');
  assert.ok(swift.includes(group));
  assert.match(swift, /jsName = "HomeWidget"/);
  assert.match(swift, /reloadAllTimelines/);
  assert.match(swift, /isExcludedFromBackup = true/);
  assert.match(await text('src/native.js'), /registerPlugin\('HomeWidget'\)/);
});

test('위젯 확장은 앱에 담기고 버전·그룹이 앱과 같다', async () => {
  const proj = await text('ios/App/App.xcodeproj/project.pbxproj');
  const only = re => [...new Set([...proj.matchAll(re)].map(m => m[1]))];
  assert.match(proj, /productType = "com\.apple\.product-type\.app-extension";/);
  assert.match(proj, /dstSubfolderSpec = 13;/);
  assert.match(proj, /isa = PBXTargetDependency;/);
  assert.deepEqual(only(/MARKETING_VERSION = ([^;]+);/g), ['1.4']);
  assert.equal([...proj.matchAll(/MARKETING_VERSION = /g)].length, 4, '앱·위젯의 Debug·Release');
  assert.deepEqual(only(/IPHONEOS_DEPLOYMENT_TARGET = ([^;]+);/g), ['15.0']);
  assert.equal([...proj.matchAll(/CODE_SIGN_ENTITLEMENTS = MapWidget\/MapWidget\.entitlements;/g)].length, 2);
  const group = s => (s.match(/<string>(group\.[^<]+)<\/string>/) || [])[1];
  assert.equal(group(await text('ios/App/MapWidget/MapWidget.entitlements')), group(await text('ios/App/App/App.entitlements')));
  // pbxproj 의 번호는 모두 정의가 하나씩 있어야 Xcode 가 열 수 있어요
  const defined = [...proj.matchAll(/^\t\t([0-9A-F]{24}) (?:\/\*.*?\*\/ )?= \{/gm)].map(m => m[1]);
  assert.equal(new Set(defined).size, defined.length, '번호 중복');
  for (const id of new Set(proj.match(/\b[0-9A-F]{24}\b/g))) assert.ok(defined.includes(id), '정의 없는 번호 ' + id);
  assert.equal([...proj.matchAll(/\{/g)].length, [...proj.matchAll(/\}/g)].length);
  const plist = await text('ios/App/MapWidget/Info.plist');
  assert.equal(plistValue(plist, 'NSExtensionPointIdentifier'), 'com.apple.widgetkit-extension');
  assert.equal(plistValue(plist, 'CFBundleShortVersionString'), '$(MARKETING_VERSION)');
  assert.equal(plistValue(plist, 'CFBundleVersion'), '$(CURRENT_PROJECT_VERSION)');
});

test('위젯은 작은 것과 큰 것 두 크기, 3시간 간격, 이름과 빈 문구는 설계와 같고 서버에 접속하지 않는다', async () => {
  const s = await text('ios/App/MapWidget/MapWidget.swift');
  assert.match(s, /supportedFamilies\(\[\.systemSmall, \.systemLarge\]\)/);
  assert.match(s, /10800/);
  assert.ok(s.includes('함께할지도를 열면 우리 지도가 보여요'));
  assert.match(s, /configurationDisplayName\("우리 지도"\)/);
  assert.ok(s.includes('group.com.taeincompany.hamkkemap'));
  assert.doesNotMatch(s, /URLSession|https?:/);
});

test('저장 플러그인은 그림 수를 알려 주고, 위젯은 화면 크기에 맞게 줄여서 보여 준다', async () => {
  const plugin = await text('ios/App/App/HomeWidgetPlugin.swift');
  assert.match(plugin, /CAPPluginMethod\(name: "count"/);
  const widget = await text('ios/App/MapWidget/MapWidget.swift');
  assert.match(widget, /CGImageSourceCreateThumbnailAtIndex/);
  assert.match(widget, /kCGImageSourceThumbnailMaxPixelSize/);
  assert.match(widget, /context\.displaySize/);
  assert.doesNotMatch(widget, /UIImage\(contentsOfFile/);
});

test('위젯 D-day: 앱은 날짜 파일을 쓰고 지우며, 위젯은 그 파일로 날마다 직접 세고 서버에는 접속하지 않는다', async () => {
  const plugin = await text('ios/App/App/HomeWidgetPlugin.swift');
  const widget = await text('ios/App/MapWidget/MapWidget.swift');
  assert.match(plugin, /CAPPluginMethod\(name: "setInfo"/);
  assert.ok(plugin.includes('widget-info.json') && widget.includes('widget-info.json'));
  assert.match(plugin, /func clear[\s\S]*widget-info\.json|func clear[\s\S]*infoURL/);   // 로그아웃 때 같이 지워요
  assert.match(widget, /widgetFamily/);
  assert.ok(widget.includes('부터'));
  assert.doesNotMatch(widget, /URLSession|https?:/);
});
