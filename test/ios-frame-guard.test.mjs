// 액자(iframe) 속 바깥 코드가 아이폰 기능을 부르지 못하게 막았는지 (Swift 는 PC 에서 컴파일할 수 없어 소스를 확인해요)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = p => readFile(new URL('../' + p, import.meta.url), 'utf8');

test('앱 화면이 아닌 액자의 네이티브 호출은 버린다', async () => {
  const s = await read('ios/App/App/SceneDelegate.swift');
  assert.match(s, /final class MapViewController: CAPBridgeViewController/);
  assert.match(s, /removeScriptMessageHandler\(forName: "bridge"\)/);
  assert.match(s, /guard message\.frameInfo\.isMainFrame/);
  assert.match(s, /rootViewController = MapViewController\(\)/);
  assert.doesNotMatch(s, /= CAPBridgeViewController\(\)/);
});

test('설치된 Capacitor 가 여전히 "bridge" 이름을 쓴다 (바뀌면 위 차단도 고쳐야 해요)', async () => {
  const s = await read('node_modules/@capacitor/ios/Capacitor/Capacitor/WebViewDelegationHandler.swift');
  assert.match(s, /handlerName = "bridge"/);
  assert.match(s, /open class WebViewDelegationHandler/);
});
