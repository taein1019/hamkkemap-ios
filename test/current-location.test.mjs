// 위치 없는 방금 찍은 사진(2026-12-06): "지금 있는 곳으로 저장"
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

const MINRAK = [35.1558, 129.1290];
describe('지금 있는 곳으로 저장 (375px)', () => {
  let app, page;
  before(async () => {
    app = await openApp({ viewport: { width: 375, height: 740 } }); page = app.page;
    await enterSample(page);
    await page.evaluate(() => {
      window.requireAccount = () => true; window.__saved = [];
      DB.put = async (k, v) => { if (k === 'photos') window.__saved.push([v.lat, v.lon]); };
      window.reload = async () => {}; window.placeName = async () => '';
      window.__asked = []; navigator.geolocation.getCurrentPosition = (ok, no, opt) => window.__asked.push({ ok, no, opt });
      mode = 'paint';
    });
  });
  after(async () => { await app.close(); });
  const begin = (ageMin = 1, extra = {}) => page.evaluate(([ageMin, extra]) => {
    if (placing) cancelPlacing(true);
    window.__saved = []; window.__asked = []; drill = { sido: null, gu: null, view: drill.view }; renderMap(); fitDrill(false);
    startPlacing([{ ...photos[0], id: 'lost' + Math.random(), lat: null, lon: null, place: '', takenAt: Date.now() - ageMin * 60000, ...extra }]);
  }, [ageMin, extra]);
  const here = () => page.locator('#placeHere');
  const answer = (acc, ll = MINRAK) => page.evaluate(([acc, ll]) => window.__asked[0].ok({ coords: { latitude: ll[0], longitude: ll[1], accuracy: acc } }), [acc, ll]);
  const saved = () => page.evaluate(() => window.__saved);

  test('방금 찍은 위치 없는 사진에만 버튼이 보이고, 누르기 전에는 위치를 묻지 않는다', async () => {
    await begin(1);
    assert.equal(await here().isVisible(), true);
    assert.equal(await here().innerText(), '지금 있는 곳으로 저장');
    assert.ok((await here().boundingBox()).height >= 44);
    assert.equal(await page.evaluate(() => window.__asked.length), 0);
    const bar = await page.locator('#placeBar').boundingBox(), tool = await page.locator('.zlbtn').boundingBox();
    assert.ok(tool.y >= bar.y + bar.height, '안내 줄이 지도 버튼을 가리지 않아요');
    await begin(30);
    assert.equal(await here().count(), 0);
    await begin(1, { lat: 35.1, lon: 129.1 });
    assert.equal(await here().count(), 0);
  });

  test('누르면 현재 위치로 저장하고 동까지 알려 준다', async () => {
    await page.evaluate(() => loadEmd());
    await begin(1);
    await here().click();
    assert.equal(await here().innerText(), '위치를 확인하는 중…');
    assert.equal(await page.evaluate(() => window.__asked[0].opt.enableHighAccuracy), true);
    await answer(30);
    await page.waitForFunction(() => window.__saved.length === 1);
    assert.deepEqual(await saved(), [MINRAK]);
    assert.match(await page.locator('#placeToast').textContent(), /수영구 민락동에 놓았어요/);
    assert.equal(await page.locator('#placeBar').count(), 0);
  });

  test('위치가 부정확하거나 권한을 거절하면 저장하지 않고 직접 고르게 한다', async () => {
    await begin(1);
    await here().click(); await answer(1200);
    assert.deepEqual(await saved(), []);
    assert.match(await page.locator('#toast').textContent(), /정확하지 않아요.*직접 골라/);
    assert.equal(await here().isEnabled(), true);
    await page.evaluate(() => { window.__asked = []; });
    await here().click();
    await page.evaluate(() => window.__asked[0].no({ code: 1 }));
    assert.deepEqual(await saved(), []);
    assert.match(await page.locator('#toast').textContent(), /위치 권한이 꺼져 있어요/);
    assert.equal(await here().innerText(), '지금 있는 곳으로 저장');
  });

  test('답이 오기 전에 건너뛰면 늦게 온 위치는 저장하지 않는다', async () => {
    await begin(1);
    await here().click();
    await page.click('#placeSkip');
    await answer(30);
    await page.waitForTimeout(200);
    assert.deepEqual(await saved(), []);
    assert.deepEqual(app.errors, []);
  });
});

describe('올리기 창에서 바로 고르기', () => {
  let app, page;
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  before(async () => {
    app = await openApp({ viewport: { width: 375, height: 740 } }); page = app.page;
    await enterSample(page);
    await page.evaluate(() => {
      window.requireAccount = () => true; window.__saved = [];
      DB.put = async (k, v) => { if (k === 'photos') window.__saved.push([v.lat, v.lon]); };
      DB.setPlace = async () => {}; window.reload = async () => {}; window.placeName = async () => ''; window.celebrateUpload = () => {};
      window.__asked = []; navigator.geolocation.getCurrentPosition = (ok, no) => window.__asked.push({ ok, no });
      window.exifr = { gps: async f => f.name === 'gps.png' ? { latitude: 35.1, longitude: 129.1 } : null, parse: async f => f.name === 'old.png' ? { DateTimeOriginal: new Date(Date.now() - 3600e3) } : null };
      mode = 'paint';
    });
  });
  after(async () => { await app.close(); });
  const pick = async (...names) => {
    await page.evaluate(() => { if (placing) cancelPlacing(true); window.__saved = []; window.__asked = []; });
    await page.setInputFiles('#file', names.map(name => ({ name, mimeType: 'image/png', buffer: png })));
    await page.waitForFunction(() => /위치 (확인|없음)/.test(document.querySelector('#uStat')?.textContent || ''));
  };
  const row = () => page.locator('#uHereRow'), box = () => page.locator('#uHere');
  const answer = acc => page.evaluate(acc => window.__asked[0].ok({ coords: { latitude: 35.1558, longitude: 129.129, accuracy: acc } }), acc);
  const upload = async () => { await page.click('#uGo'); await page.waitForFunction(() => !document.querySelector('#upload').open); await page.waitForTimeout(200); };

  test('방금 찍은 위치 없는 사진이 있을 때만 보이고, 처음에는 꺼져 있다', async () => {
    await pick('now.png', 'gps.png');
    assert.equal(await row().isVisible(), true);
    assert.match((await row().innerText()).replace(/\s+/g, ' '), /지금 있는 곳으로 저장.*방금 찍은 위치 없는 사진 1장/);
    assert.equal(await box().isChecked(), false);
    assert.equal(await page.evaluate(() => window.__asked.length), 0);
    await page.click('#uCancel');
    for (const n of ['old.png', 'gps.png']) { await pick(n); assert.equal(await row().isVisible(), false, n); await page.click('#uCancel'); }
  });

  test('체크하면 위치를 읽어 동네를 보여 주고, 올리면 그 위치로 들어가며 위치 지정은 묻지 않는다', async () => {
    await pick('now.png', 'gps.png');
    await box().check();
    assert.equal(await page.locator('#uGo').isDisabled(), true, '읽는 동안에는 올리지 않아요');
    await answer(20);
    await page.waitForFunction(() => /수영구 민락동에 저장돼요/.test(document.querySelector('#uHereMsg').textContent));
    assert.equal(await page.locator('#uNoGps').isVisible(), false);
    assert.equal(await page.locator('#uGo').isDisabled(), false);
    await upload();
    assert.deepEqual((await page.evaluate(() => window.__saved)).sort(), [[35.1, 129.1], [35.1558, 129.129]]);
    assert.equal(await page.locator('#placeBar').count(), 0);
  });

  test('체크를 풀거나 위치가 부정확하면 위치를 넣지 않고, 올린 뒤 직접 고르게 한다', async () => {
    await pick('now.png');
    await box().check(); await answer(20); await box().uncheck();
    await upload();
    assert.deepEqual(await page.evaluate(() => window.__saved), [[null, null]]);
    await pick('now.png');
    await box().check(); await answer(900);
    assert.equal(await box().isChecked(), false);
    assert.match(await page.locator('#uHereMsg').textContent(), /정확하지 않아요/);
    await upload();
    assert.deepEqual(await page.evaluate(() => window.__saved), [[null, null]]);
    assert.equal(await page.locator('#placeBar').count(), 1);
    assert.deepEqual(app.errors, []);
  });
});
