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
