// 개편 2단계: 지도 첫 화면의 시트(진행률·코스 받기·최근 기록)와, 지역을 눌렀을 때의 지역 시트
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

const state = page => page.evaluate(() => document.getElementById('mapSheet').dataset.state);
const tapRegion = (page, code) => page.evaluate(code => { let ok = false; regionLayer.eachLayer(l => { if (l.feature.properties.c === code) { l.fire('click'); ok = true; } }); return ok; }, code);

describe('개편 2단계: 폰 화면', () => {
  let app, page;
  before(async () => { app = await openApp({}); page = app.page; await enterSample(page); await page.waitForTimeout(1200); });
  after(async () => { await app.close(); });

  test('지도 시트에 진행률·코스 받기 카드·최근 기록이 있다', async () => {
    assert.equal(await page.locator('#mapSheet').isVisible(), true);
    await page.click('#msHandle');   // 접힌 시트를 펼친다
    const t = await page.locator('#mapSheet').innerText();
    assert.match(t, /\/ 167개 시·군/);
    assert.match(t, /17개 시·도 중 4곳/);
    assert.match(t, /안 가 본 곳으로 코스 받기/);
    assert.match(t, /최근 기록/);
    assert.ok(await page.locator('#mapSheet .msR').count() >= 1 && await page.locator('#mapSheet .msR').count() <= 4);
    assert.equal(await page.locator('#mapSheet [role="progressbar"]').count(), 1);
  });

  test('시트는 접힘 → 반 → 펼침 순으로 바뀌고 처음에는 접혀 있다', async () => {
    await page.evaluate(() => { tab = 'trips'; renderPanel(); tab = 'home'; renderPanel(); });
    assert.equal(await state(page), 'peek');
    const h = [];
    for (let i = 0; i < 3; i++) { await page.waitForTimeout(350); h.push(await page.evaluate(() => document.getElementById('mapSheet').offsetHeight)); await page.click('#msHandle'); }
    assert.ok(h[0] < h[1] && h[1] < h[2], h.join());
    assert.equal(await state(page), 'peek');
  });

  test('＋ 사진 버튼이 시트에 가려지지 않는다', async () => {
    await page.click('#msHandle'); await page.waitForTimeout(350);
    const sh = await page.locator('#mapSheet').boundingBox(), fab = await page.locator('#fab').boundingBox();
    assert.ok(fab.y + fab.height <= sh.y + 1, `사진 버튼(${fab.y + fab.height})이 시트(${sh.y}) 위에 있어야 해요`);
    await page.click('#msHandle'); await page.click('#msHandle');
  });

  test('코스 받기 카드와 전체 버튼이 코스·기록 탭으로 간다', async () => {
    await page.evaluate(() => { tab = 'home'; renderPanel(); });
    await page.click('#msHandle');
    await page.click('#mapSheet .msGo');
    assert.equal(await page.evaluate(() => tab), 'course');
    await page.evaluate(() => { tab = 'home'; renderPanel(); });
    await page.click('#msHandle');
    await page.click('#mapSheet .msAll');
    assert.equal(await page.evaluate(() => tab), 'trips');
    await page.evaluate(() => { tab = 'home'; renderPanel(); });
  });

  test('지역을 누르면 시·도로 들어가지 않고 지역 시트가 열린다', async () => {
    assert.equal(await tapRegion(page, '21'), true);   // 부산
    assert.equal(await page.evaluate(() => drillLevel()), 0);
    const t = await page.locator('#mapSheet').innerText();
    assert.match(t, /부산/);
    assert.match(t, /개 시·군 중 \d+곳 · 사진 \d+장 · 기록 \d+개/);
    assert.ok(t.includes('시·군으로 보기'), t);
    assert.ok(t.includes('부산 코스 받기'), t);
    assert.notEqual(await state(page), 'peek');
  });

  test('지역 시트에는 이 지역 사진과 기록(D+ 표시)이 있다', async () => {
    assert.ok(await page.locator('#mapSheet .rsPh').count() >= 1);
    const trip = page.locator('#mapSheet .rsTrip').first();
    assert.ok(await trip.count() >= 1);
    assert.match(await trip.innerText(), /D[+-]\d+/);
  });

  test('아직 안 가 본 시·군 칩이 있고 누르면 코스 탭으로 간다', async () => {
    await page.evaluate(() => { mapSel = null; });
    const code = await page.evaluate(() => { const c = computeStats(), s = c.sido.find(x => x.visited < x.total && x.total > 2); return Object.keys(SIDO).find(k => SIDO[k] === s.name); });
    assert.equal(await tapRegion(page, code), true);
    const chips = page.locator('#mapSheet .rsChip');
    assert.ok(await chips.count() >= 1);
    const name = await page.evaluate(code => SIDO[code], code);
    await chips.first().click();
    assert.equal(await page.evaluate(() => tab), 'course');
    assert.equal(await page.evaluate(() => crSido), name);
    await page.evaluate(() => { tab = 'home'; renderPanel(); });
  });

  test('시·군으로 보기를 누르면 그 시·도 안으로 들어가고, 뒤로 가기는 첫 시트로 돌아온다', async () => {
    await page.evaluate(() => { mapSel = null; });
    assert.equal(await tapRegion(page, '21'), true);
    await page.locator('#mapSheet .rsBack').click();
    assert.match(await page.locator('#mapSheet').innerText(), /최근 기록/);
    assert.equal(await tapRegion(page, '21'), true);
    await page.locator('#mapSheet .rsDrill').click();
    await page.waitForFunction(() => drillLevel() >= 1);
    assert.match(await page.locator('#mapSheet').innerText(), /최근 기록/);
  });

  test('다른 탭으로 갔다 와도 오류가 없고 지도 탭은 첫 시트로 시작한다', async () => {
    await page.evaluate(() => { drill = { sido: null, gu: null, view: drill.view }; mapSel = null; renderMap(); });
    await page.locator('.tabs button[data-t]', { hasText: '기록' }).click();
    assert.equal(await page.locator('#mapSheet').isVisible(), false);
    await page.locator('.tabs button[data-t]', { hasText: '지도' }).click();
    assert.equal(await page.locator('#mapSheet').isVisible(), true);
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
