// 개편 2단계: 지도 첫 화면의 시트(진행률·코스 받기·최근 기록)와, 지역을 눌렀을 때의 지역 시트
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

const tapRegion = (page, code) => page.evaluate(code => { let ok = false; regionLayer.eachLayer(l => { if (l.feature.properties.c === code) { l.fire('click'); ok = true; } }); return ok; }, code);

describe('지도 탭(폰): 지도와 사진 버튼만, 지역을 누르면 작은 카드', () => {
  let app, page;
  before(async () => { app = await openApp({}); page = app.page; await enterSample(page); await page.waitForTimeout(1200); });
  after(async () => { await app.close(); });
  const card = () => page.locator('#mapSheet');

  test('처음에는 끌어올리는 시트나 코스·기록 버튼 없이 지도와 사진 버튼만 있다', async () => {
    assert.equal(await card().isVisible(), false);
    assert.equal(await page.locator('#msHandle, #mapSheet .msGo, #mapSheet .msR').count(), 0);
    assert.equal(await page.locator('#fab').isVisible(), true);
    assert.match(await page.locator('#mapStat').innerText(), /17개 시·도 중 \d+곳/);
  });

  test('지역을 누르면 시·도로 들어가지 않고 작은 카드가 뜬다', async () => {
    assert.equal(await tapRegion(page, '21'), true);   // 부산
    assert.equal(await page.evaluate(() => drillLevel()), 0);
    const t = await card().innerText();
    assert.match(t, /부산/);
    assert.match(t, /개 시·군 중 \d+곳 · 사진 \d+장 · 기록 \d+개/);
    for (const w of ['시·군 보기', '사진 보기', '코스 받기']) assert.ok(t.includes(w), w);
    assert.ok((await card().boundingBox()).height <= 180, '카드는 작아야 해요');
  });

  test('카드가 떠 있어도 사진 버튼은 가려지지 않는다', async () => {
    const sh = await card().boundingBox(), fab = await page.locator('#fab').boundingBox();
    assert.ok(fab.y + fab.height <= sh.y + 1, `사진 버튼(${fab.y + fab.height})이 카드(${sh.y}) 위에 있어야 해요`);
  });

  test('✕ 를 누르면 카드가 닫힌다', async () => {
    await page.click('#mapSheet .rsBack');
    assert.equal(await card().isVisible(), false);
  });

  test('사진 보기는 그 지역 사진을 열고, 코스 받기는 그 시·도가 골라진 코스 탭으로 간다', async () => {
    await tapRegion(page, '21');
    await page.click('#mapSheet .rsPhotos');
    await page.waitForSelector('#detail[open]');
    await page.evaluate(() => document.querySelector('#detail').close());
    await page.click('#mapSheet .rsCourse');
    assert.equal(await page.evaluate(() => tab), 'course');
    assert.equal(await page.evaluate(() => crSido), '부산');
    await page.evaluate(() => { tab = 'home'; renderPanel(); });
    assert.equal(await card().isVisible(), false);
  });

  test('시·군 보기를 누르면 그 시·도 안으로 들어가고 카드는 닫힌다', async () => {
    await tapRegion(page, '21');
    await page.click('#mapSheet .rsDrill');
    await page.waitForFunction(() => drillLevel() >= 1);
    assert.equal(await card().isVisible(), false);
  });

  test('다른 탭으로 갔다 와도 오류가 없고 카드 없이 시작한다', async () => {
    await page.evaluate(() => { drill = { sido: null, gu: null, view: drill.view }; mapSel = null; renderMap(); });
    await tapRegion(page, '21');
    await page.locator('.tabs button[data-t]', { hasText: '기록' }).click();
    assert.equal(await card().isVisible(), false);
    await page.locator('.tabs button[data-t]', { hasText: '지도' }).click();
    assert.equal(await card().isVisible(), false);
    assert.deepEqual(app.errors, []);
  });
});

describe('개편 2단계: 컴퓨터 화면', () => {
  let app, page;
  before(async () => { app = await openApp({}); page = app.page; await page.setViewportSize({ width: 1280, height: 800 }); await enterSample(page); await page.waitForTimeout(1200); });
  after(async () => { await app.close(); });

  test('컴퓨터에서는 같은 내용이 왼쪽 패널에 나오고 아래 시트는 없다', async () => {
    assert.equal(await page.locator('#mapSheet').isVisible(), false);
    const t = await page.locator('#panel').innerText();
    assert.match(t, /안 가 본 곳으로 코스 받기/);
    assert.match(t, /최근 기록/);
    assert.equal(await tapRegion(page, '21'), true);
    const r = await page.locator('#panel').innerText();
    assert.ok(r.includes('부산 코스 받기') && r.includes('시·군으로 보기'), r);
    assert.deepEqual(app.errors, []);
  });
});
