// 개편 후속 수정(2026-12-04): 가고 싶은 곳 흔적 · 샘플 코스 안내 · 필터 초기화 · 기록 카드 · 지역 강조 · D-day 칩 · 코스 첫 화면
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

const tapRegion = (page, code) => page.evaluate(code => { regionLayer.eachLayer(l => { if (l.feature.properties.c === code) l.fire('click'); }); }, code);
const go = (page, t) => page.evaluate(t => { filterTrip = ''; recView = 'trips'; crSaved = false; tab = t; renderHeader(); renderMap(); renderPanel(); }, t);

describe('후속 수정 (폰 375px)', () => {
  let app, page;
  before(async () => { app = await openApp({ viewport: { width: 375, height: 740 } }); page = app.page; await enterSample(page); await page.waitForTimeout(1200); });
  after(async () => { await app.close(); });

  test('끈 기능(가고 싶은 곳)은 지도 색칠과 표시 메뉴 범례에도 없다', async () => {
    const r = await page.evaluate(() => {
      const free = regions.find(x => x.sido !== '부산' && !computeStats().by.has(x.i));
      wishOn = true; wishes = [{ id: 'w1', author: 0, region_codes: free.codes, spots: [] }];
      renderMap();
      const fills = []; regionLayer.eachLayer(l => fills.push(l.options.fillColor));
      document.querySelector('.zlbtn').click();
      const menu = document.querySelector('.zlmenu').innerText;
      document.querySelector('.zlbtn').click(); wishes = []; renderMap();
      return { fills, menu };
    });
    assert.ok(!r.fills.includes('#ffe9c7'));
    assert.ok(!r.menu.includes('가고 싶은'), r.menu);
  });

  test('샘플의 코스 탭은 부산 코스만 보인다고 알려 준다', async () => {
    await go(page, 'course');
    assert.match(await page.locator('#panel').innerText(), /샘플은 부산 코스만 보여요/);
  });

  test('기록: 제목은 "기록", 새 여행은 작은 글자 버튼', async () => {
    await go(page, 'trips');
    assert.equal((await page.locator('#panel .pgT').innerText()).trim(), '기록');
    const b = page.locator('#panel #newTrip');
    assert.ok(await b.evaluate(e => e.classList.contains('lnk') && !e.classList.contains('btn')));
    const box = await b.boundingBox();
    assert.ok(box.height >= 44 && box.width < 220, JSON.stringify(box));
  });

  test('기록 카드: D+ 배지는 사진 위 오른쪽, 정보는 두 줄', async () => {
    await go(page, 'trips');
    const cards = await page.$$eval('#panel .trCard', cs => cs.map(c => {
      const col = c.querySelector('.trCol').getBoundingClientRect(), dd = c.querySelector('.trDd').getBoundingClientRect(), info = c.querySelectorAll('.trTx small'), s = info[0];
      return { n: info.length, text: s.innerText, lines: Math.round(s.getBoundingClientRect().height / parseFloat(getComputedStyle(s).lineHeight || 20)), inside: dd.left >= col.left - 1 && dd.right <= col.right + 1 && dd.top >= col.top - 1 && dd.bottom <= col.bottom, right: col.right - dd.right, top: dd.top - col.top, clipped: s.scrollWidth > s.clientWidth + 1 };
    }));
    assert.ok(cards.length >= 3);
    for (const c of cards) {
      assert.equal(c.n, 2);
      assert.match(c.text, /^\d{1,2}월 \d{1,2}일 \([일월화수목금토]\)/);   // 둘째 줄 형식은 design-tasks.test.mjs 에서 확인
      assert.ok(c.inside && c.right <= 8 && c.top <= 8 && !c.clipped, JSON.stringify(c));
    }
  });

  test('떠 있는 사진 버튼이 기록 목록·상세의 마지막 내용을 가리지 않는다', async () => {
    for (const view of ['list', 'detail']) {
      await go(page, 'trips');
      if (view === 'detail') { await page.locator('#panel .trCard').first().click(); await page.waitForSelector('#tripMenu'); }
      const r = await page.evaluate(async () => {
        const p = document.querySelector('#panel'); let sc = p;
        while (sc && !(sc.scrollHeight > sc.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
        (sc || document.scrollingElement).scrollTop = 1e6;
        await new Promise(f => setTimeout(f, 100));
        const last = [...p.children].filter(e => e.offsetHeight).pop().getBoundingClientRect(), fab = document.querySelector('#fab').getBoundingClientRect();
        return { last: last.bottom, fab: fab.top };
      });
      assert.ok(r.last <= r.fab - 8, view + ' ' + JSON.stringify(r));
    }
  });

  test('한 줄 메모에는 신고 버튼이 없다', async () => {
    await go(page, 'trips');
    const id = await page.evaluate(() => { const t = trips[0]; t.reviews = { 0: { t: '좋았어' }, 1: { t: '또 가자' } }; return t.id; });
    await page.locator(`#panel .trCard[data-trip="${id}"]`).click(); await page.waitForSelector('#tripMenu');
    assert.match(await page.locator('#panel .tdMemo').innerText(), /좋았어|또 가자/);
    assert.equal(await page.locator('#panel .tdMemo .rp, #panel [data-rv]').count(), 0);
  });

  test('지역을 고르면 테두리가 강조되고 카드에 가리지 않으며, 닫으면 사라진다', async () => {
    await go(page, 'home');
    await page.evaluate(() => { drill = { sido: drillRoot(), gu: null, view: 'sido' }; renderMap(); fitAll(); });
    await page.waitForTimeout(800);
    for (const code of ['39', '38', '21']) {   // 남쪽 지역(제주·경남·부산)
      await tapRegion(page, code);
      await page.waitForTimeout(300);
      const r = await page.evaluate(() => {
        const o = document.querySelector('path.selOutline'), sh = document.querySelector('#mapSheet').getBoundingClientRect(), m = map.getContainer().getBoundingClientRect();
        const ring = mapSel.u.coords.map(p => p[0]).sort((a, b) => L.latLngBounds(b.map(([x, y]) => [y, x])).getNorthEast().distanceTo(L.latLngBounds(b.map(([x, y]) => [y, x])).getSouthWest()) - L.latLngBounds(a.map(([x, y]) => [y, x])).getNorthEast().distanceTo(L.latLngBounds(a.map(([x, y]) => [y, x])).getSouthWest()))[0];
        const ys = ring.map(([lo, la]) => map.latLngToContainerPoint([la, lo]).y + m.top);
        const xs = ring.map(([lo, la]) => map.latLngToContainerPoint([la, lo]).x + m.left), f = document.querySelector('#fab').getBoundingClientRect();
        const underFab = Math.max(...xs) > f.left && Math.min(...xs) < f.right && Math.max(...ys) > f.top + 1;
        return { outline: !!o, bottom: Math.max(...ys), card: sh.top, underFab };
      });
      assert.ok(r.outline, code + ' 테두리');
      assert.ok(r.bottom <= r.card && !r.underFab, code + ' ' + JSON.stringify(r));
      await page.click('#mapSheet .rsBack');
      assert.equal(await page.locator('path.selOutline').count(), 0);
    }
  });

  test('D-day 칩: 기념일 30일 전부터는 다가오는 기념일, 그 밖에는 D+', async () => {
    const chip = days => page.evaluate(days => { const d = new Date(); d.setDate(d.getDate() - days); cfg.anniv = ymd(d); couple.anniv = cfg.anniv; renderHeader(); return document.querySelector('#dday').innerText.trim(); }, days);
    assert.equal(await chip(580), '600일 D-19');   // 오늘이 581일째
    assert.equal(await chip(599), '600일 오늘');
    assert.match(await chip(568), /600일 D-31|D\+569/);
    assert.match(await chip(568), /D\+569$/);
    assert.match(await chip(523), /D\+524$/);
  });

  test('코스 첫 화면: 저장한 코스 카드(제목·지역·날짜)와 안 가 본 시·군 3곳', async () => {
    await page.evaluate(() => { DEMO = false; window.__demoCrTried = true; crRes = null; crBusy = false; crSidoAuto = true; savedCourses = [{ id: 's1', name: '경주 12/5 코스', sido: '경상북도', course: { date: '2026-12-05', stops: [{ name: '첨성대', lat: 35.8, lon: 129.2 }] } }]; });
    await go(page, 'course');
    const card = await page.locator('#panel .svCard').innerText();
    assert.match(card, /경주 12\/5 코스/); assert.match(card, /경상북도/); assert.match(card, /12월 5일 \(토\)/);
    const recs = page.locator('#panel .crRec');
    assert.equal(await recs.count(), 3);
    const bad = await page.evaluate(() => [...document.querySelectorAll('#panel .crRec')].filter(b => computeStats().by.has(+b.dataset.r)).length);
    assert.equal(bad, 0, '다녀온 곳은 추천하지 않아요');
    const sido = await recs.first().getAttribute('data-s');
    await recs.first().click();
    assert.equal(await page.$eval('#crSido', s => s.value), sido);
    await page.locator('#panel .svCard').click();
    assert.equal(await page.locator('#panel .svRow').count(), 1);
    await page.evaluate(() => { DEMO = true; savedCourses = []; crSaved = false; });
  });

  test('"언제"는 "12월 5일 (토)" 형식으로 보이고 누르면 날짜를 고를 수 있다', async () => {
    await go(page, 'course');
    await page.evaluate(() => { crOpt.date = '2026-12-05'; renderPanel(); });
    assert.equal((await page.locator('#panel .crDateTx').innerText()).trim(), '12월 5일 (토)');
    const box = await page.locator('#crDate').boundingBox();
    assert.ok(box.height >= 44, '날짜 칸 전체가 눌려요');
    assert.equal(await page.evaluate(([x, y]) => document.elementFromPoint(x, y).id, [box.x + box.width / 2, box.y + box.height / 2]), 'crDate');
    await page.fill('#crDate', '2026-12-13');
    assert.equal((await page.locator('#panel .crDateTx').innerText()).trim(), '12월 13일 (일)');
    assert.equal(await page.evaluate(() => crOpt.date), '2026-12-13');
  });

  test('장식용 › 는 화면 낭독기가 읽지 않는다', async () => {
    const loud = [];
    for (const t of ['home', 'trips', 'course', 'dday']) {
      await go(page, t);
      loud.push(...await page.evaluate(() => { const out = [], w = document.createTreeWalker(document.getElementById('app'), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) { const e = n.parentElement; if (n.textContent.includes('›') && e.offsetParent && !e.closest('[aria-hidden="true"]')) out.push(e.outerHTML.slice(0, 120)); } return out; }));
    }
    assert.deepEqual(loud, []);
  });

  test('오류가 없다', () => { assert.deepEqual(app.errors, []); });
});

for (const [w, h] of [[375, 740], [768, 1024], [1280, 800]]) {
  test(`${w}px: 여행을 고른 뒤 지도 탭으로 들어오면 "전체 여행"이고 가로로 넘치지 않는다`, async () => {
    const app = await openApp({ viewport: { width: w, height: h } }), page = app.page;
    try {
      await enterSample(page); await page.waitForTimeout(800);
      const state = () => page.evaluate(() => ({ tab, filterTrip, sel: document.querySelector('#tripFilter').value, over: document.documentElement.scrollWidth > innerWidth }));
      // 1) 기록에서 여행을 고른 뒤 지도 탭
      await page.click('.tabs button[data-t="trips"]'); await page.locator('#panel .trCard').first().click(); await page.waitForSelector('#tripMenu');
      await page.click('.tabs button[data-t="home"]'); await page.waitForTimeout(300);
      assert.deepEqual(await state(), { tab: 'home', filterTrip: '', sel: '', over: false });
      // 2) 지도에서 여행을 고른 채로 지도 탭을 다시 누르기, 다른 탭을 거쳐 돌아오기
      for (const via of ['home', 'course', 'trips']) {
        await page.evaluate(() => { tab = 'home'; filterTrip = trips[0].id; renderHeader(); renderMap(); renderPanel(); });
        if (via !== 'home') await page.click(`.tabs button[data-t="${via}"]`);
        await page.click('.tabs button[data-t="home"]'); await page.waitForTimeout(300);
        assert.deepEqual(await state(), { tab: 'home', filterTrip: '', sel: '', over: false }, via);
      }
      // 3) "근처 새 코스 받기"를 거쳐 지도 탭으로
      await page.click('.tabs button[data-t="trips"]'); await page.evaluate(() => { filterTrip = ''; renderPanel(); }); await page.locator('#panel .trCard').first().click(); await page.waitForSelector('#tripCourseBtn');
      await page.evaluate(() => showTripOnMap(filterTrip)); await page.waitForTimeout(400);   // 지도에서 경로를 본 뒤
      await page.click('.tabs button[data-t="trips"]'); await page.click('#tripCourseBtn');
      await page.click('.tabs button[data-t="home"]'); await page.waitForTimeout(300);
      assert.deepEqual(await state(), { tab: 'home', filterTrip: '', sel: '', over: false }, 'course');
      assert.equal(await page.locator('#tripBar').isVisible(), false, '경로 안내가 남지 않아요');
      // 4) 경로를 보다가 D-day 화면에 갔다가 "돌아가기"
      await page.evaluate(() => showTripOnMap(trips[0].id)); await page.waitForTimeout(400);
      await page.click('#dday'); await page.click('#ddBack'); await page.waitForTimeout(300);
      assert.deepEqual(await state(), { tab: 'home', filterTrip: '', sel: '', over: false }, 'dday');
      assert.equal(await page.locator('#tripBar').isVisible(), false);
      for (const t of ['trips', 'course']) { await page.click(`.tabs button[data-t="${t}"]`); await page.waitForTimeout(200); assert.equal((await state()).over, false, t); }
      assert.deepEqual(app.errors, []);
    } finally { await app.close(); }
  });
}
