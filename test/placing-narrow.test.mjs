// 위치 없는 사진(2026-12-05): 올리기 창 안내 + 위치 지정은 동까지 좁혀 간 뒤에만 저장
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

// 샘플에서도 위치를 지정할 수 있게: 계정 확인과 저장을 가짜로 바꿔요
const fake = page => page.evaluate(() => {
  window.requireAccount = () => true; window.__saved = [];
  DB.put = async (k, v) => { if (k === 'photos') window.__saved.push([v.lat, v.lon]); };
  window.reload = async () => {}; window.placeName = async () => '';
  window.toTop = () => { drill = { sido: drillRoot(), gu: null, view: drill.view }; renderMap(); fitDrill(false); };
});
const MINRAK = [35.1558, 129.1290];   // 부산 수영구 민락동
const tapAt = async (page, ll) => {
  await page.waitForTimeout(700);   // 지도 이동이 끝난 뒤에
  const p = await page.evaluate(ll => { const c = map.latLngToContainerPoint(ll), r = map.getContainer().getBoundingClientRect(); return [r.x + c.x, r.y + c.y]; }, ll);
  await page.mouse.click(p[0], p[1]);
};
const state = page => page.evaluate(() => ({ lv: drillLevel(), saved: window.__saved.length, bar: document.querySelector('#placeBar b')?.textContent || '', toast: document.querySelector('#placeToast')?.textContent || '' }));
const begin = page => page.evaluate(() => { window.__saved = []; const p = { ...photos[0], id: 'lost', lat: null, lon: null, place: '' }; startPlacing([p]); });

describe('위치 지정은 좁혀 간 뒤에 저장 (375px)', () => {
  let app, page;
  before(async () => {
    app = await openApp({ viewport: { width: 375, height: 740 } }); page = app.page;
    await enterSample(page); await fake(page);
    await page.evaluate(() => { mode = 'paint'; toTop(); });
  });
  after(async () => { await app.close(); });

  test('전국 → 구·군 → 동으로 들어가고, 동 화면에서 누른 곳이 저장된다', async () => {
    await begin(page);
    assert.match((await state(page)).bar, /^시·도를 눌러 주세요 · 1\/1$/);
    await tapAt(page, MINRAK);
    let s = await state(page);
    assert.deepEqual([s.lv, s.saved], [1, 0]);
    assert.match(s.bar, /^구·군을 눌러 주세요/);
    await tapAt(page, MINRAK);
    await page.waitForFunction(() => drillLevel() === 2);
    s = await state(page);
    assert.equal(s.saved, 0);
    assert.match(s.bar, /^수영구에서 찍은 곳을 눌러 주세요/);
    await tapAt(page, MINRAK);
    await page.waitForFunction(() => window.__saved.length === 1);
    const got = await page.evaluate(() => window.__saved[0]);
    assert.ok(Math.abs(got[0] - MINRAK[0]) < 0.004 && Math.abs(got[1] - MINRAK[1]) < 0.004, String(got));
    assert.match((await state(page)).toast, /수영구 민락동에 놓았어요/);
  });

  test('위치를 고르는 동안에는 사진 있는 곳도 이름이 보이고, 끝나면 다시 숨는다', async () => {
    await page.evaluate(() => toTop());
    const names = async () => { await page.waitForTimeout(500); return page.$$eval('.leaflet-tooltip.rlabel.has', es => es.map(e => e.textContent)); };
    assert.deepEqual(await names(), []);
    await begin(page);
    const on = await names(); assert.ok(on.includes('부산'), JSON.stringify(on));
    await page.evaluate(() => cancelPlacing(true));
    assert.deepEqual(await names(), []);
  });

  test('위쪽 ← 버튼으로 한 단계 위에 가도 저장되지 않고 안내가 바뀐다', async () => {
    await page.evaluate(async () => { toTop(); await loadEmd(); const s = SIDO_CODE['부산']; drill = { sido: s, gu: guOfSido(s).find(u => u.full.endsWith('수영구')).code, view: drill.view }; renderMap(); fitDrill(false); });
    await begin(page);
    await page.waitForTimeout(500);
    assert.match((await state(page)).bar, /^수영구에서/);
    await page.click('#crBack');
    const s = await state(page);
    assert.deepEqual([s.lv, s.saved], [1, 0]);
    assert.match(s.bar, /^구·군을 눌러 주세요/);
    await page.evaluate(() => cancelPlacing(true));
  });

  test('동 지도를 못 불러오면 한 번 더 눌러 그 자리에 저장할 수 있다', async () => {
    await page.evaluate(() => { toTop(); drill = { sido: SIDO_CODE['부산'], gu: null, view: drill.view }; renderMap(); fitDrill(false); window.__emd = EMD; window.__load = loadEmd; EMD = null; window.loadEmd = async () => false; });
    await begin(page);
    await tapAt(page, MINRAK);
    assert.equal((await state(page)).saved, 0);
    await tapAt(page, MINRAK);
    await page.waitForFunction(() => window.__saved.length === 1);
    await page.evaluate(() => { EMD = window.__emd; window.loadEmd = window.__load; });
  });

  test('실제 지도에서 넓게 보는 중이면 먼저 확대하고, 충분히 확대되면 저장한다', async () => {
    await page.evaluate(ll => { toTop(); mode = 'real'; renderMap(); map.setView(ll, 7, { animate: false }); }, MINRAK);
    await begin(page);
    assert.match((await state(page)).bar, /^지도를 눌러 확대해 주세요/);
    let taps = 0;
    while (await page.evaluate(() => window.__saved.length) === 0 && taps < 5) {
      const z = await page.evaluate(() => map.getZoom());
      await tapAt(page, MINRAK); taps++; await page.waitForTimeout(400);
      if (z < 14) assert.deepEqual([await page.evaluate(() => window.__saved.length), await page.evaluate(() => map.getZoom()) > z], [0, true], '넓게 보는 중에는 확대만');
    }
    assert.ok(taps >= 3);
    assert.deepEqual([await page.evaluate(() => window.__saved.length), await page.evaluate(() => map.getZoom())], [1, 14]);
    await page.evaluate(() => { mode = 'paint'; toTop(); });
    assert.deepEqual(app.errors, []);
  });

  test('올리기 창: 위치 없는 사진이 있을 때만 안내가 보인다', async () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    await page.evaluate(() => { window.exifr = { gps: async f => f.name === 'gps.png' ? { latitude: 35.1, longitude: 129.1 } : null, parse: async () => null }; });
    const pick = async name => {
      await page.setInputFiles('#file', [{ name, mimeType: 'image/png', buffer: png }]);
      await page.waitForFunction(() => /위치 (확인|없음)/.test(document.querySelector('#uStat')?.textContent || ''));
      const n = page.locator('#uNoGps'), out = { seen: await n.isVisible(), text: await n.textContent() };
      await page.click('#uCancel');
      return out;
    };
    const none = await pick('nogps.png');
    assert.equal(none.seen, true);
    assert.match(none.text, /바로 찍으면 위치가 빠질 수 있어요/);
    assert.match(none.text, /카메라 앱.*사진첩/);
    assert.equal((await pick('gps.png')).seen, false);
  });
});
