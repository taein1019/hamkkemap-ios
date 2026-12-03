// 다듬기: 새 계정 안내, 폰 지도 버튼 줄이기, 안내 문구, 코스 장소 표시(알록달록 아이콘 → 방문 순서), 소개 화면 설명
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

const css = new RegExp('leaflet[^/]*\\.css');
const LEAFLET = 'C:/Users/HOME/OneDrive/바탕 화면/함께일지도/ios-app/www/vendor/leaflet.css';
async function open(opts) {
  const app = await openApp(opts);
  await app.page.context().route(css, r => r.fulfill({ path: LEAFLET, contentType: 'text/css' }));
  await app.page.reload();
  await app.page.waitForFunction(() => { const g = document.getElementById('gate'); return g && !g.hidden && g.textContent.trim().length > 0; });
  return app;
}
const asNewMember = page => page.evaluate(() => {   // 방금 가입해 사진이 한 장도 없는 계정처럼
  DEMO = false; photos = []; trips = []; members = members.slice(0, 1);
  localStorage.clear(); sessionStorage.removeItem('startShown');
  document.getElementById('demoBar').hidden = true;
  filterTrip = ''; tab = 'home'; renderHeader(); renderMap(); renderPanel(); renderStart();
});

describe('다듬기: 폰', () => {
  let app, page;
  before(async () => { app = await open({}); page = app.page; await enterSample(page); await page.waitForTimeout(1500); });
  after(async () => { await app.close(); });

  test('지도의 + − 버튼은 폰에서 숨긴다 (두 손가락으로 확대)', async () => {
    assert.equal(await page.locator('.leaflet-control-zoom').isVisible(), false);
  });

  test('지도 안내 문구는 눌렀을 때 일어나는 일을 말한다', async () => {
    await page.evaluate(() => { localStorage.removeItem('drillHint'); renderCrumb(); });
    assert.equal((await page.locator('#crumb .crHint').innerText()).trim(), '지역을 누르면 사진과 코스를 볼 수 있어요');
  });

  test('코스의 장소는 그림 대신 방문 순서 번호로 보인다', async () => {
    await page.evaluate(() => { tab = 'course'; renderPanel(); });
    await page.waitForSelector('#panel .crActs', { timeout: 30000 });
    const marks = await page.$$eval('#panel .crCard .crStop .crI', es => es.map(e => e.textContent.trim()));
    assert.ok(marks.length >= 3, marks.join());
    assert.deepEqual(marks, marks.map((_, i) => String(i + 1)));
  });

  test('사진이 없는 새 계정에는 "첫 사진" 안내가 뜨고 사진 버튼과 겹치지 않는다', async () => {
    await asNewMember(page);
    const card = page.locator('#startCard');
    assert.equal(await card.isVisible(), true, '새 계정에 안내가 있어야 해요');
    assert.match(await card.innerText(), /첫 사진/);
    const c = await card.boundingBox(), f = await page.locator('#fab').boundingBox();
    assert.ok(c.y + c.height <= f.y + 1 || f.y + f.height <= c.y + 1, `안내(${c.y}~${c.y + c.height})와 사진 버튼(${f.y}~${f.y + f.height})이 겹쳐요`);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#scGo')]);
    assert.ok(chooser);
  });

  test('오류가 없다', async () => { assert.deepEqual(app.errors, []); });
});

describe('다듬기: 컴퓨터와 소개 화면', () => {
  let app, page;
  before(async () => { app = await open({ viewport: { width: 1280, height: 800 } }); page = app.page; });
  after(async () => { await app.close(); });

  test('소개 화면의 그림 설명은 지금 화면을 말한다 (홈 화면·맞춤 코스 아님)', async () => {
    const alts = await page.evaluate(() => ONB.map(s => (s.art.match(/alt="([^"]*)"/) || [])[1]));
    assert.equal(alts.length, 3);
    assert.doesNotMatch(alts.join(' '), /홈 화면|맞춤|다음 데이트/);
    assert.match(alts[2], /기록/);
  });

  test('컴퓨터에서는 + − 버튼이 그대로 있다', async () => {
    await enterSample(page); await page.waitForTimeout(1200);
    assert.equal(await page.locator('.leaflet-control-zoom').isVisible(), true);
    assert.deepEqual(app.errors, []);
  });
});
