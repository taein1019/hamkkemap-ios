// 화면 전체 코스 지도: 키가 있으면 네이버 액자가 위에 덮이고, 없거나 실패하면 지금 지도 그대로
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

const SDK = `window.__rec = { markers: [], lines: [], fit: 0, opened: [] };
window.naver = { maps: {
  LatLng: function (a, b) { this.lat = a; this.lon = b; },
  Point: function (x, y) { this.x = x; this.y = y; },
  LatLngBounds: function () { this.extend = () => {}; },
  Map: function () { this.fitBounds = () => { __rec.fit++; }; this.setCenter = this.setZoom = () => {}; },
  Marker: function (o) { const t = o.icon.content; __rec.markers.push([t.querySelector('.n').textContent, t.querySelector('.t').textContent]); this.setMap = () => {}; t.addEventListener('click', () => {}); __rec.els = (__rec.els || []).concat([t]); },
  Polyline: function (o) { __rec.lines.push(o.path.length); this.setMap = () => {}; }
} };`;

async function start({ key = '{"naverClientId":"abc123"}', sdk = SDK } = {}) {
  const app = await openApp({ viewport: { width: 375, height: 740 } }), page = app.page;
  await page.route('**/map-key.json*', r => r.fulfill({ contentType: 'application/json', body: key }));
  await page.route('https://oapi.map.naver.com/**', r => sdk === null ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: sdk }));
  await enterSample(page);
  await page.evaluate(() => { tab = 'course'; renderHeader(); renderMap(); renderPanel(); });
  await page.waitForSelector('.crMap');
  return { app, page };
}
const openCourse = page => page.evaluate(async () => { await loadMapKey(); await showCourseOnMap(crRes.list[0]); });
const frame = page => page.locator('#map iframe[title="네이버 지도 코스"]');

describe('화면 전체 코스 지도의 네이버 지도', () => {
  test('키가 있으면 번호·이름표·점선을 그리고 액자가 보인다', async () => {
    const { app, page } = await start();
    try {
      await openCourse(page);
      const f = await (await page.waitForSelector('#map iframe[title="네이버 지도 코스"]')).contentFrame();
      await f.waitForFunction(() => __rec.markers.length > 0);
      const n = await page.evaluate(() => courseOnMap.pts.length);
      const r = await f.evaluate(() => __rec);
      assert.equal(r.markers.length, n);
      assert.deepEqual(r.markers.map(m => m[0]), Array.from({ length: n }, (_, i) => String(i + 1)));
      assert.ok(r.markers.every(m => m[1].length > 0), '이름표');
      assert.ok(r.lines[0] >= 2);
      await page.waitForFunction(() => getComputedStyle(document.querySelector('#map iframe[title="네이버 지도 코스"]')).opacity === '1');
      assert.equal(await frame(page).getAttribute('sandbox'), 'allow-scripts allow-same-origin');
      assert.deepEqual(app.errors, []);
    } finally { await app.close(); }
  });

  test('번호를 누르면 네이버 지도 링크가 담긴 창이 뜨고, 링크는 부모에게만 알린다', async () => {
    const { app, page } = await start();
    try {
      await openCourse(page);
      const f = await (await page.waitForSelector('#map iframe[title="네이버 지도 코스"]')).contentFrame();
      await f.waitForFunction(() => __rec.markers.length > 0);
      await page.evaluate(() => { window.__opened = []; window.open = u => { __opened.push(u); }; });
      await f.evaluate(() => __rec.els[0].click());
      await f.waitForSelector('#pop.on');
      await f.locator('#pop .l.h').click();
      await page.waitForFunction(() => __opened.length === 1);
      assert.match(await page.evaluate(() => __opened[0]), /^https:\/\/map\.naver\.com\/p\/search\//);
      // 네이버 주소가 아닌 링크는 부모가 열지 않아요
      await page.evaluate(() => { const fr = document.querySelector('#map iframe[title="네이버 지도 코스"]'); window.postMessage({ src: 'naver-course', type: 'open', url: 'https://evil.example' }, '*'); });
      await page.waitForTimeout(200);
      assert.equal(await page.evaluate(() => __opened.length), 1);
    } finally { await app.close(); }
  });

  test('코스를 닫으면 액자가 사라진다', async () => {
    const { app, page } = await start();
    try {
      await openCourse(page);
      await page.waitForSelector('#map iframe[title="네이버 지도 코스"]');
      await page.evaluate(() => { courseOnMap = null; renderMap(); });
      assert.equal(await frame(page).count(), 0);
    } finally { await app.close(); }
  });

  test('키가 비었거나 SDK 를 못 받으면 액자 없이 지금 지도', async () => {
    for (const o of [{ key: '{"naverClientId":""}' }, { sdk: null }]) {
      const { app, page } = await start(o);
      try {
        await openCourse(page);
        await page.waitForTimeout(1500);
        assert.equal(await frame(page).count(), 0, JSON.stringify(o));
        assert.ok(await page.locator('#map .leaflet-container, #map.leaflet-container').count() >= 1);
        assert.ok(await page.locator('.cpMark').count() >= 1, '지금 지도 번호는 남아요');
      } finally { await app.close(); }
    }
  });
});
