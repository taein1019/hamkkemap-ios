// naver-map.html: 네이버 SDK 는 가짜로 바꿔서, 무엇을 그리라고 부르는지 확인해요
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './ui-helpers.mjs';

const FAKE_SDK = `window.__rec = { map: null, markers: [], lines: [], fit: null, center: null, zoom: null };
window.naver = { maps: {
  LatLng: function (a, b) { this.lat = a; this.lon = b; },
  Point: function (x, y) { this.x = x; this.y = y; },
  LatLngBounds: function () { this.pts = []; this.extend = p => this.pts.push(p); },
  Map: function (el, o) { __rec.map = o; this.fitBounds = (b, p) => { __rec.fit = [b.pts.length, p]; }; this.setCenter = c => { __rec.center = [c.lat, c.lon]; }; this.setZoom = z => { __rec.zoom = z; }; },
  Marker: function (o) { __rec.markers.push([o.icon.content.replace(/<[^>]+>/g, ''), o.position.lat, o.position.lon]); },
  Polyline: function (o) { __rec.lines.push([o.path.length, o.strokeStyle, o.strokeColor]); }
} };`;

describe('네이버 지도 페이지', () => {
  let app, page;
  before(async () => { app = await openApp({}); page = app.page; });
  after(async () => { await app.close(); });

  async function open({ key = '{"naverClientId":"abc123"}', sdk = FAKE_SDK } = {}) {
    await page.unrouteAll();
    const sdkUrls = [];
    await page.route('**/map-key.json*', r => r.fulfill({ contentType: 'application/json', body: key }));
    await page.route('https://oapi.map.naver.com/**', r => { sdkUrls.push(r.request().url()); return sdk === null ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: sdk }); });
    await page.addInitScript(() => { if (!window.__msgs) { window.__msgs = []; addEventListener('message', e => { if (e.data && e.data.src === 'naver-map') window.__msgs.push(e.data.type); }); } });
    await page.goto(app.origin + '/naver-map.html');
    return sdkUrls;
  }
  const waitMsg = t => page.waitForFunction(t => window.__msgs.includes(t), t, { timeout: 5000 });
  const draw = pts => page.evaluate(pts => window.postMessage({ type: 'draw', pts, color: '#7357cf' }, location.origin), pts);

  test('그리기: 번호 마커와 점선, drawn 응답, 끌기·확대 꺼짐', async () => {
    const urls = await open();
    await waitMsg('ready');
    await draw([[35.1, 129.0], [35.2, 129.1]]);
    await waitMsg('drawn');
    assert.deepEqual(urls, ['https://oapi.map.naver.com/openapi/v3/maps.js?ncpKeyId=abc123']);
    const r = await page.evaluate(() => __rec);
    assert.deepEqual(r.markers, [['1', 35.1, 129.0], ['2', 35.2, 129.1]]);
    assert.deepEqual(r.lines, [[2, 'shortdash', '#7357cf']]);
    assert.equal(r.fit[0], 2); assert.equal(r.fit[1].maxZoom, 15);
    assert.deepEqual([r.map.draggable, r.map.pinchZoom, r.map.scrollWheel, r.map.disableDoubleClickZoom, r.map.keyboardShortcuts], [false, false, false, true, false]);
  });

  test('한 곳이면 zoom 15', async () => {
    await open(); await waitMsg('ready');
    await draw([[35.1, 129.0]]); await waitMsg('drawn');
    const r = await page.evaluate(() => __rec);
    assert.deepEqual([r.center, r.zoom, r.fit, r.lines.length], [[35.1, 129.0], 15, null, 0]);
  });

  test('키가 없거나 이상하면 SDK 를 부르지 않고 fail', async () => {
    for (const key of ['{"naverClientId":""}', '{"naverClientId":"a&b=1"}', '{"naverClientId":12}', 'not json']) {
      const urls = await open({ key });
      await waitMsg('fail');
      assert.deepEqual(urls, [], key);
    }
  });

  test('SDK 를 못 받거나 인증이 실패하면 fail (그린 뒤에도)', async () => {
    await open({ sdk: null }); await waitMsg('fail');
    await open(); await waitMsg('ready');
    await draw([[35.1, 129.0]]); await waitMsg('drawn');
    await page.evaluate(() => navermap_authFailure());
    await waitMsg('fail');
  });

  test('모르는 출처의 draw 와 이상한 좌표는 무시', async () => {
    await open(); await waitMsg('ready');
    await page.evaluate(() => dispatchEvent(new MessageEvent('message', { data: { type: 'draw', pts: [[1, 2]] }, origin: 'https://evil.example', source: window })));
    await draw('x'); await draw([['a', 1]]);
    await page.waitForTimeout(300);
    assert.equal(await page.evaluate(() => __rec.map), null);
  });
});
