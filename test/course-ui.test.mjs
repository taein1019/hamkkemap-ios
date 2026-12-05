// 코스 결과 "한눈 요약형"(2026-12-05): 조건 한 줄, 장소 접기, 버튼 정리
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

describe('코스 결과 한눈 요약형 (375px)', () => {
  let app, page;
  before(async () => {
    app = await openApp({ viewport: { width: 375, height: 740 } }); page = app.page;
    await enterSample(page);
    await page.evaluate(() => { tab = 'course'; renderHeader(); renderPanel(); });
    await page.waitForSelector('#panel .crActs', { timeout: 30000 });
  });
  after(async () => { await app.close(); });
  const redraw = () => page.evaluate(() => renderPanel());
  const shown = sel => page.$$eval(sel, es => es.map(e => !!e.getClientRects().length));

  test('코스가 보이면 입력칸은 접히고 조건 한 줄만 남는다. 누르면 펼쳐지고 지도 칸은 그대로', async () => {
    assert.equal(await page.locator('#crForm').isVisible(), false);
    const sum = page.locator('#crCondBtn');
    assert.match((await sum.innerText()).replace(/\s+/g, ' '), /^\d+월 \d+일 \([일월화수목금토]\) · 부산 · \d\d:\d\d · 자동차 조건 바꾸기$/);
    assert.equal(await sum.getAttribute('aria-expanded'), 'false');
    assert.ok((await sum.boundingBox()).height >= 44);
    await page.evaluate(() => { window.__map = document.querySelector('.crMap'); });
    await sum.click();
    assert.equal(await page.locator('#crForm').isVisible(), true);
    assert.equal(await sum.getAttribute('aria-expanded'), 'true');
    assert.match(await sum.innerText(), /접기/);
    const before = await sum.innerText();
    await page.selectOption('#crMode', 'transit');
    assert.equal(await page.locator('#crForm').isVisible(), true, '다시 그려도 펼친 채');
    assert.equal(await page.locator('#crCondBtn').innerText(), before, '받기 전에는 지금 코스의 조건');
    assert.equal(await page.evaluate(() => window.__map.isConnected), true);
    await page.selectOption('#crMode', 'car');
    await page.click('#crCondBtn');
    assert.equal(await page.locator('#crForm').isVisible(), false);
  });

  test('머리는 시작~끝 · 곳 수 · 이동, 장소는 첫 곳만 열려 있다', async () => {
    assert.match(await page.locator('#panel .crHd small').innerText(), /^\d\d:\d\d~\d\d:\d\d · 4곳 · 이동 \d+분$/);
    const open = () => page.$$eval('#panel .crSt', es => es.map(e => e.classList.contains('open')));
    assert.deepEqual(await open(), [true, false, false, false]);
    assert.deepEqual(await shown('#panel .crBody'), [true, false, false, false]);
    const heads = await page.$$eval('#panel .crStHd', es => es.map(e => [e.tagName, e.getAttribute('aria-expanded'), e.getBoundingClientRect().height >= 44]));
    assert.deepEqual(heads, [['BUTTON', 'true', true], ['BUTTON', 'false', true], ['BUTTON', 'false', true], ['BUTTON', 'false', true]]);
    const tags = await page.$$eval('#panel .crTag', es => es.map(e => e.textContent));
    assert.deepEqual(tags, ['점심', '카페']);
    await page.locator('#panel .crStHd').nth(1).click();
    assert.deepEqual(await open(), [true, true, false, false]);
    await redraw();
    assert.deepEqual(await open(), [true, true, false, false], '다시 그려도 유지');
    await page.locator('#panel .crStHd').nth(1).click();
    assert.deepEqual(await open(), [true, false, false, false]);
  });

  test('확인 사항은 접혀 있고 누르면 목록', async () => {
    const b = page.locator('#panel .crNoteBtn');
    assert.match(await b.innerText(), /^가기 전에 확인하세요/);
    assert.deepEqual(await shown('#panel .crNoteBox'), [false]);
    await b.click();
    assert.deepEqual(await shown('#panel .crNoteBox'), [true]);
    assert.match(await page.locator('#panel .crNoteBox').innerText(), /영업시간/);
    await b.click();
  });

  test('아래 버튼은 저장·다시 받기·⋯, 나머지는 ⋯ 안', async () => {
    assert.deepEqual(await page.$$eval('#panel .crActs button', bs => bs.map(b => b.innerText.trim())), ['저장', '다시 받기', '⋯']);
    assert.deepEqual(await shown('#panel .crMenu'), [false]);
    const m = page.locator('#panel [data-mn]');
    assert.equal(await m.getAttribute('aria-label'), '코스 더보기');
    await m.click();
    assert.equal(await m.getAttribute('aria-expanded'), 'true');
    assert.deepEqual(await page.$$eval('#panel .crMenu > *', es => es.map(e => e.textContent.trim())), ['지도로 보기', '커뮤니티에 올리기', '구글지도로 열기']);
    assert.ok((await page.$$eval('#panel .crMenu > *', es => es.map(e => e.getBoundingClientRect().height))).every(h => h >= 44));
    await m.click();
    assert.deepEqual(await shown('#panel .crMenu'), [false]);
  });

  test('경고가 더 있으면 접혀 있어도 개수가 보인다', async () => {
    await page.evaluate(() => { window.__start = crRes.list[0].o.start; crRes.list[0].wx = [{ date: crRes.list[0].days[0].date, wx: 'rain', pop: 80, icon: '🌧' }]; renderPanel(); });
    assert.match(await page.locator('#panel .crNoteBtn').innerText(), /가기 전에 확인하세요 \(\d+\)/);
    await page.evaluate(() => { crRes.list[0].wx = []; renderPanel(); });
  });

  test('이동시간을 못 구한 코스도 장소와 식당이 보이고, 코스가 없으면 입력칸이 보인다', async () => {
    await page.evaluate(() => { window.__plan = crRes.list[0].days[0].plan; crRes.list[0].days[0].plan = null; renderPanel(); });
    assert.equal(await page.locator('#panel .crSt').count(), 4);
    assert.equal(await page.locator('#panel .crSt .crChip').count() > 0, true);
    await page.evaluate(() => { crRes.list[0].days[0].plan = window.__plan; window.__list = crRes.list; crRes.list = []; renderPanel(); });
    assert.equal(await page.locator('#crForm').isVisible(), true);
    assert.equal(await page.locator('#crCondBtn').count(), 0);
    await page.evaluate(() => { crRes.list = window.__list; renderPanel(); });
    assert.deepEqual(app.errors, []);
  });

  test('첫 장소보다 먼저인 점심·자유 시간은 첫 장소 위에 보인다', async () => {
    const r = await page.evaluate(() => {
      const d = crRes.list[0].days[0], keep = d.plan.days[0].events;
      d.plan.days[0].events = [{ type: 'lunch', start: 720, end: 780 }, ...keep.filter(e => e.type !== 'lunch')]; renderPanel();
      const lead = document.querySelector('#panel .crLead'), first = document.querySelector('#panel .crSt');
      const out = { text: lead ? lead.innerText : '', above: !!lead && !!(lead.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING), seen: !!lead && !!lead.getClientRects().length, inside: first.querySelector('.crBody').innerText.includes('점심 12:00') };
      d.plan.days[0].events = keep; renderPanel(); return out;
    });
    assert.match(r.text, /점심 12:00~13:00/);
    assert.deepEqual([r.above, r.seen, r.inside], [true, true, false]);
  });

  test('장소를 바꾸면 순서가 달라져도 바꾼 장소가 열려 있다', async () => {
    const r = await page.evaluate(async () => {
      crStopOpen.clear(); const keepList = crRes.list, c = structuredClone(crRes.list[0]); crRes.list = [c];
      c.pool = [{ ...c.days[0].stops[0], name: '시험 대안 장소', lat: c.days[0].stops[0].lat + 0.003 }]; renderPanel();   // 샘플 코스에는 대안 후보가 없을 수 있어요
      const first = document.querySelector('#panel .crStHd').dataset.st, si = +first.split(':')[2], alt = crAlts[first][0];
      const plan = c.days[0].plan, real = window.planDay;
      window.planDay = async () => { const p = structuredClone(plan), v = p.days[0].events.filter(e => e.type === 'visit'); [v[0].point, v[1].point] = [v[1].point, v[0].point]; return p; };
      await swapStop(first + ':0'); window.planDay = real;
      const row = document.querySelector(`#panel .crStHd[data-st="0:0:${si}"]`);
      const out = { name: alt.name, row: row.querySelector('b').textContent, open: row.parentElement.classList.contains('open') };
      crRes.list = keepList; crStopOpen.clear(); renderPanel(); return out;
    });
    assert.equal(r.row, r.name);
    assert.equal(r.open, true);
  });

  test('확인 사항 개수는 늘 붙는 안내를 빼고 실제 경고만 센다', async () => {
    const label = () => page.locator('#panel .crNoteBtn').innerText();
    await page.evaluate(() => { crRes.list[0].o.mode = 'transit'; renderPanel(); });
    assert.match(await label(), /^가기 전에 확인하세요 · 영업시간·휴무/);
    await page.evaluate(() => { crRes.list[0].o.mode = 'car'; crRes.list[0].wx = [{ date: crRes.list[0].days[0].date, wx: 'rain', pop: 80, icon: '🌧' }]; renderPanel(); });
    assert.match(await label(), /^가기 전에 확인하세요 \(1\)/);
    await page.evaluate(() => { crRes.list[0].wx = []; renderPanel(); });
  });
});
