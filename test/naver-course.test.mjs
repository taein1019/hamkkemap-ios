// 코스 결과의 지도 칸: 키가 있으면 네이버 액자, 없거나 실패하면 지금 지도
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { openApp, enterSample, ROOT } from './ui-helpers.mjs';

const OK_SDK = `window.naver = { maps: { LatLng: function(){}, Point: function(){}, LatLngBounds: function(){ this.extend = () => {}; }, Map: function(){ this.fitBounds = this.setCenter = this.setZoom = () => {}; }, Marker: function(){ window.__n = (window.__n || 0) + 1; }, Polyline: function(){} } };`;

async function start({ key = '{"naverClientId":"abc123"}', status = 200, sdk = OK_SDK, ios = false } = {}) {
  const app = await openApp({ ios, viewport: { width: 375, height: 740 } }), page = app.page, seen = { sdk: 0, urls: [] };
  const WEB = 'https://hamkkehaljido.pages.dev';
  if (ios) await page.route(WEB + '/**', async r => { const u = r.request().url(); seen.urls.push(u.split('?')[0]); if (u.includes('map-key.json')) return r.fulfill({ contentType: 'application/json', body: key, headers: { 'access-control-allow-origin': '*' } }); if (u.includes('naver-map')) return r.fulfill({ contentType: 'text/html', body: await readFile(join(ROOT, 'naver-map.html'), 'utf8') }); return r.abort(); });
  else await page.route('**/map-key.json*', r => r.fulfill({ status, contentType: 'application/json', body: key }));
  await page.route('https://oapi.map.naver.com/**', r => { seen.sdk++; if (sdk === 'hang') return; return r.fulfill({ contentType: 'text/javascript', body: sdk }); });
  await enterSample(page);
  await page.evaluate(() => { tab = 'course'; renderHeader(); renderMap(); renderPanel(); });
  await page.waitForSelector('.crMap');
  await page.locator('.crMap').first().scrollIntoViewIfNeeded();
  return { app, page, seen };
}
const leaflet = page => page.waitForSelector('.crMap.leaflet-container', { timeout: 12000 });
const frames = page => page.locator('.crMap iframe').count();
const drawnPins = async page => { const f = await (await page.waitForSelector('.crMap iframe')).contentFrame(); await f.waitForFunction(() => window.__n > 0); return f.evaluate(() => window.__n); };

describe('코스 지도 칸의 네이버 지도', () => {
  test('키가 비었거나 못 읽으면 지금 지도, 액자 없음', async () => {
    for (const o of [{ key: '{"naverClientId":""}' }, { status: 404, key: 'x' }, { key: '{broken' }, { key: '{"naverClientId":7}' }]) {
      const { app, page, seen } = await start(o);
      try { await leaflet(page); assert.equal(await frames(page), 0, o.key); assert.equal(seen.sdk, 0); assert.deepEqual(app.errors, []); } finally { await app.close(); }
    }
  });

  test('키가 있으면 액자에 코스 장소 수만큼 그리고, 누르면 큰 지도, 펼치기는 다시 불러오지 않는다', async () => {
    const { app, page, seen } = await start();
    try {
      const n = await page.evaluate(() => coursePoints(crRes.list[0]).filter(p => p.lat != null).length);
      assert.equal(await drawnPins(page), n);
      const a = await page.$eval('.crMap iframe', f => [f.getAttribute('src'), f.getAttribute('sandbox'), f.getAttribute('tabindex'), f.title, getComputedStyle(f).pointerEvents]);
      assert.deepEqual(a, ['naver-map.html', 'allow-scripts allow-same-origin', '-1', '네이버 지도', 'none']);
      const before = seen.sdk;
      await page.locator('.crStHd').nth(1).click(); await page.waitForTimeout(500);
      await page.locator('#crCondBtn').click(); await page.waitForTimeout(500);
      assert.equal(seen.sdk, before, '펼치기·접기로 지도를 다시 불러왔어요');
      await page.waitForTimeout(8500);
      assert.equal(await frames(page) >= 1, true, '그려진 지도는 8초 뒤에도 남아요');
      await page.evaluate(() => postMessage({ src: 'naver-map', type: 'fail' }, '*')); await page.waitForTimeout(300);
      assert.ok(await frames(page) >= 1, '다른 곳의 fail 은 무시');
      await page.locator('.crMap').first().click();
      await page.waitForFunction(() => !!courseOnMap);
      assert.deepEqual(app.errors, []);
    } finally { await app.close(); }
  });

  test('분위기·이동 수단을 바꾸거나 화면이 새로 그려져도 지도를 다시 불러오지 않고, 코스가 바뀌면 다시 그린다', async () => {
    const { app, page, seen } = await start();
    try {
      await drawnPins(page);
      await page.$eval('.crMap iframe', f => { window.__f = f; });
      const same = () => page.evaluate(() => window.__f.isConnected && document.querySelector('.crMap iframe') === window.__f);
      const before = seen.sdk;
      await page.locator('.crStHd').nth(1).click();
      await page.locator('#crCondBtn').click();
      await page.locator('.crMood').nth(3).click();
      await page.selectOption('#crMode', 'transit');
      await page.evaluate(() => renderPanel());
      await page.waitForTimeout(800);
      assert.equal(await same(), true, '지도 칸이 새로 만들어졌어요');
      assert.equal(seen.sdk, before);
      assert.equal(await page.locator('.crSt.open').count(), 2, '펼친 상태 유지');
      assert.equal(await page.locator('#crMode').inputValue(), 'transit');
      await page.locator('.crMood').nth(3).click();
      assert.equal(await page.locator('.crMood').nth(3).getAttribute('aria-pressed'), 'false', '다시 그린 뒤의 버튼도 동작');
      await page.evaluate(() => { crRes.list[0].r = { ...crRes.list[0].r, name: '다른 곳' }; renderPanel(); });
      assert.equal(await page.evaluate(() => window.__f.isConnected), false, '코스가 바뀌면 옛 지도는 버려요');
      await page.locator('.crMap').first().scrollIntoViewIfNeeded();
      await page.waitForSelector('.crMap iframe');
      await page.evaluate(() => { tab = 'trips'; renderHeader(); renderPanel(); });
      await page.evaluate(() => { tab = 'course'; renderHeader(); renderPanel(); });
      assert.equal(await page.locator('.crCard').count(), 1, '탭을 오가도 코스가 한 번만 보여요');
      assert.deepEqual(app.errors, []);
    } finally { await app.close(); }
  });

  test('그린 뒤 인증 실패가 와도 지금 지도로 바뀐다', async () => {
    const { app, page } = await start();
    try {
      await drawnPins(page);
      const f = await (await page.$('.crMap iframe')).contentFrame();
      await f.evaluate(() => navermap_authFailure());
      await leaflet(page);
      assert.equal(await page.locator('.crMap').first().locator('iframe').count(), 0);
    } finally { await app.close(); }
  });

  test('8초 안에 못 그리면 지금 지도', async () => {
    const { app, page } = await start({ sdk: 'hang' });
    try { await page.waitForSelector('.crMap iframe'); await leaflet(page); assert.equal(await page.locator('.crMap').first().locator('iframe').count(), 0); } finally { await app.close(); }
  });

  test('아이폰 모드는 키와 지도 페이지를 웹 주소에서 가져온다', async () => {
    const { app, page, seen } = await start({ ios: true });
    try {
      await page.waitForSelector('.crMap iframe');
      assert.equal(await page.$eval('.crMap iframe', f => f.getAttribute('src')), 'https://hamkkehaljido.pages.dev/naver-map.html');
      assert.ok(seen.urls.includes('https://hamkkehaljido.pages.dev/map-key.json'), seen.urls.join());
    } finally { await app.close(); }
  });
});
