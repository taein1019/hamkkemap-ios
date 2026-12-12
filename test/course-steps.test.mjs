// 코스 조건은 차례로 열려요(언제 → 어디 → 출발 시각 → 이동 수단·분위기·코스 받기). 코스 안내 카드의 번호는 칩 모양이에요.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

describe('코스 조건 차례로 열기 (375px)', () => {
  let app, page;
  before(async () => {
    app = await openApp({ viewport: { width: 375, height: 740 } }); page = app.page;
    await enterSample(page);
    await page.evaluate(() => { window.__demoCrTried = true; crRes = null; crBusy = false; crStep = 1; tab = 'course'; renderHeader(); renderPanel(); });
    await page.waitForSelector('#crDate');
  });
  after(async () => { await app.close(); });
  const vis = sel => page.locator(sel).isVisible();
  const state = () => page.evaluate(() => ['#crDate', '#crSido', '#crStart', '#crMode', '.crMoods', '#crGo', '#crNext'].map(s => { const e = document.querySelector(s); return !!(e && e.getClientRects().length); }));

  test('처음에는 언제 칸과 분위기 버튼, 다음 버튼만 보인다', async () => {
    assert.deepEqual(await state(), [true, false, false, false, true, false, true]);
  });

  test('날짜를 고르면 어디가, 지역을 고르면 출발 시각이, 시각을 고르면 이동 수단·코스 받기가 열린다', async () => {
    const d = await page.$eval('#crDate', e => { const t = new Date(); t.setDate(t.getDate() + 3); return t.toISOString().slice(0, 10); });
    await page.$eval('#crDate', (e, v) => { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); }, d);
    await page.waitForSelector('#crSido', { state: 'visible' });
    assert.deepEqual(await state(), [true, true, false, false, true, false, true]);
    await page.selectOption('#crSido', '부산');
    await page.waitForSelector('#crStart', { state: 'visible' });
    assert.deepEqual(await state(), [true, true, true, false, true, false, true]);
    assert.equal(await page.locator('#crDate').evaluate(e => e.value), d, '고른 날짜는 그대로');
    await page.selectOption('#crStart', '11:00');
    await page.waitForSelector('#crGo', { state: 'visible' });
    assert.deepEqual(await state(), [true, true, true, true, true, true, false]);
    assert.equal(await page.locator('#crSido').inputValue(), '부산');
    assert.equal(await page.locator('#crStart').inputValue(), '11:00');
  });

  test('분위기는 처음 단계에서 골라도 입력 단계는 그대로이고 고른 것이 남는다', async () => {
    await page.evaluate(() => { crStep = 1; crMood.clear(); renderPanel(); });
    await page.locator('.crMood[data-mood="food"]').click();
    assert.equal(await page.locator('.crMood[data-mood="food"]').getAttribute('aria-pressed'), 'true');
    assert.deepEqual(await state(), [true, false, false, false, true, false, true]);
    await page.evaluate(() => { crMood.clear(); renderPanel(); });
  });

  test('같은 값을 그대로 쓰려면 다음 버튼으로 넘어간다', async () => {
    await page.evaluate(() => { crStep = 1; renderPanel(); });
    await page.waitForSelector('#crNext');
    for (const want of [[true, true, false], [true, true, true]]) {
      await page.locator('#crNext').click();
      await page.waitForFunction(w => !!document.querySelector('#crStart') && document.querySelector('#crStart').getClientRects().length === +w, want[2] ? 1 : 0);
    }
    await page.locator('#crNext').click();
    await page.waitForSelector('#crGo', { state: 'visible' });
    assert.equal(await vis('#crNext'), false);
  });

  test('코스가 보이는 상태에서 조건을 펼치면 처음부터 다 보인다', async () => {
    await page.evaluate(() => { crStep = 1; crRes = null; window.__demoCrTried = false; renderPanel(); });
    await page.waitForSelector('#panel .crActs', { timeout: 30000 });
    await page.locator('#crCondBtn').click();
    assert.deepEqual((await state()).slice(0, 6), [true, true, true, true, true, true]);
  });
});

describe('코스 안내 카드의 번호 칩', () => {
  let app, page;
  before(async () => {
    app = await openApp({ viewport: { width: 375, height: 740 } }); page = app.page;
    await enterSample(page);
    await page.evaluate(async () => { tab = 'course'; renderPanel(); await new Promise(r => { const t = setInterval(() => { if (crRes && crRes.list && crRes.list.length) { clearInterval(t); r(); } }, 300); }); showCourseOnMap(crRes.list[0]); });
    await page.waitForSelector('#tripBar .tbStops span');
  });
  after(async () => { await app.close(); });

  test('장소마다 테두리 있는 알약에 번호 동그라미와 이름이 들어 있다', async () => {
    const r = await page.$$eval('#tripBar .tbStops span', els => els.map(e => { const c = getComputedStyle(e), b = getComputedStyle(e.querySelector('b')); return { text: e.textContent.replace(/\s+/g, ' ').trim(), border: c.borderTopWidth, radius: c.borderTopLeftRadius, badge: b.borderTopLeftRadius, bg: b.backgroundColor, w: e.querySelector('b').getBoundingClientRect().width }; }));
    assert.ok(r.length >= 3);
    r.forEach((x, i) => { assert.match(x.text, new RegExp('^' + (i + 1) + ' \\S')); assert.equal(x.border, '1px'); assert.equal(x.w, 20); assert.equal(x.bg, 'rgb(184, 151, 250)'); });
    assert.ok(parseFloat(r[0].radius) >= 20);
  });
});
