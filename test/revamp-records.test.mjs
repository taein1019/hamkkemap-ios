// 개편 3단계: 기록 탭(칩·묶지 않은 사진 배너·월별 여행 카드)과 기록 상세(스와이프·D+·버튼 2개·한 줄 메모·코스로 올리기)
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

const goRecords = page => page.evaluate(() => { filterTrip = ''; recView = 'trips'; tab = 'trips'; renderHeader(); renderMap(); renderPanel(); });
const openTrip = async (page, name) => { await goRecords(page); await page.locator('.trCard', { hasText: name }).click(); await page.waitForSelector('#tripMenu'); };

describe('개편 3단계: 기록', () => {
  let app, page;
  before(async () => { app = await openApp({}); page = app.page; await enterSample(page); await page.waitForTimeout(800); });
  after(async () => { await app.close(); });

  test('기록 탭 칩은 여행별·사진 전체·장소별이고 별점은 없다', async () => {
    await goRecords(page);
    assert.deepEqual(await page.$$eval('#panel [data-rv2]', bs => bs.map(b => b.innerText.trim())), ['여행별', '사진 전체', '장소별']);
  });

  test('여행 카드는 버튼이고 월별로 묶이며 D+·사진 수·장소 수가 있고 별점은 없다', async () => {
    await goRecords(page);
    const cards = page.locator('#panel button.trCard');
    assert.ok(await cards.count() >= 3);
    const first = await cards.first().innerText();
    assert.match(first, /D[+-]\d+/);
    assert.match(first, /사진 \d+장/);
    assert.match(first, /장소 \d+곳/);
    assert.ok(!/★|후기/.test(await page.locator('#panel').innerText()));
    const n = await page.$$eval('#panel button.trCard', bs => bs.map(b => b.querySelectorAll('img').length));
    assert.ok(n.every(c => c >= 1 && c <= 3), n.join());
    const months = await page.$$eval('#panel .trMonth', hs => hs.map(h => h.innerText.trim()));
    assert.ok(months.length >= 2 && months.every(m => /^\d{4}년 \d{1,2}월$|^날짜 없음$/.test(m)), months.join());
    const nums = months.filter(m => m !== '날짜 없음').map(m => { const [y, mo] = m.match(/\d+/g).map(Number); return y * 12 + mo; });
    assert.deepEqual(nums, [...nums].sort((a, b) => b - a), '최근 달이 위로');
  });

  test('묶지 않은 사진이 있을 때만 배너와 자동 묶기 버튼이 나온다', async () => {
    await goRecords(page);
    assert.equal(await page.locator('#panel .trLoose').count(), 0);
    const id = await page.evaluate(() => { const p = photos.find(x => x.tripId && x.takenAt); p.__t = p.tripId; p.tripId = null; renderPanel(); return p.id; });
    const t = await page.locator('#panel .trLoose').innerText();
    assert.match(t, /기록으로 묶지 않은 사진 \d+장/);
    assert.ok(await page.locator('#panel .trLoose #autoTrip').isVisible());
    await page.evaluate(id => { const p = photos.find(x => x.id === id); p.tripId = p.__t; renderPanel(); }, id);
    assert.equal(await page.locator('#panel .trLoose').count(), 0);
  });

  test('기록 상세는 사진 → 제목·D+ → 날짜 → 버튼 2개 → 한 줄 메모 → 일정 순서다', async () => {
    await openTrip(page, '부산');
    const order = await page.evaluate(() => ['.tdGal', '.tripHead h3', '.tripHead .tdDd', '.tdActs #tripMapBtn', '.tdActs #tripCourseBtn', '.tdMemo', '.dayhead'].map(s => { const e = document.querySelector('#panel ' + s); return e ? e.getBoundingClientRect().top + scrollY + document.querySelector('#panel').scrollTop : null; }));
    assert.ok(order.every(v => v != null), JSON.stringify(order));
    assert.deepEqual(order, [...order].sort((a, b) => a - b), JSON.stringify(order));
    assert.match(await page.locator('#panel .tdDd').innerText(), /^D[+-]\d+$/);
    assert.match(await page.locator('#tripMapBtn').innerText(), /지도에서 보기/);
    assert.match(await page.locator('#tripCourseBtn').innerText(), /근처 새 코스 받기/);
  });

  test('근처 새 코스 받기는 그 여행의 시·도가 골라진 코스 탭으로 간다', async () => {
    await page.click('#tripCourseBtn');
    assert.equal(await page.evaluate(() => tab), 'course');
    assert.equal(await page.evaluate(() => crSido), '부산');
  });

  test('한 줄 메모: 두 사람의 줄이 있고 별점은 보이지 않는다', async () => {
    await openTrip(page, '부산');
    const rows = await page.$$eval('#panel .tdMemo .mmRow', rs => rs.map(r => r.innerText.replace(/\s+/g, ' ').trim()));
    assert.equal(rows.length, 2, rows.join(' | '));
    const t = await page.locator('#panel').innerText();
    assert.ok(!/별점|★|☆/.test(t), '별점이 보이면 안 돼요');
    assert.ok(rows.some(r => /아직 안 썼어요|후기|좋았|맛있|바다|부산|예뻤/.test(r) || r.length > 6), rows.join(' | '));
    assert.ok(await page.locator('#panel .tdMemo .mmEdit').count() === 1, '내 줄에만 쓰기 버튼');
  });

  test('메모 쓰기: 한 줄 입력칸만 있고 별은 없으며 저장하면 내 줄이 바뀐다', async () => {
    await page.evaluate(() => { DEMO = false; window.__saved = null; window.saveReview = async (t, idx, r) => { window.__saved = [idx, r]; t.reviews = { ...(t.reviews || {}), [idx]: r }; }; });
    await page.click('#panel .mmEdit');
    await page.waitForSelector('#grp[open]');
    assert.equal(await page.locator('#grp #mmText').evaluate(e => e.tagName), 'INPUT');
    assert.equal(await page.locator('#grp #rvStars, #grp .stars').count(), 0);
    await page.fill('#mmText', '조개구이가 최고였어요');
    await page.click('#mmSave');
    await page.waitForFunction(() => !!window.__saved);
    const saved = await page.evaluate(() => window.__saved);
    assert.equal(saved[1].t, '조개구이가 최고였어요');
    assert.ok(saved[1].s >= 0);
    assert.match(await page.locator('#panel .tdMemo').innerText(), /조개구이가 최고였어요/);
    await page.evaluate(() => { DEMO = true; });
  });

  test('코스로 올리기: 날짜와 장소를 고르고, 대략적인 위치로 올라간다', async () => {
    await page.evaluate(() => {   // 같은 날 서로 먼 장소 4곳이 있는 여행을 만든다
      trips.push({ id: 'tshare', name: '당일 코스 시험', reviews: {} });
      [[35.1587, 129.1604, '해운대'], [35.0975, 129.0106, '감천문화마을'], [35.1796, 129.0756, '서면'], [35.0532, 129.0873, '이기대']].forEach(([la, lo, nm], i) =>
        photos.push({ id: 'ps' + i, tripId: 'tshare', lat: la, lon: lo, takenAt: new Date(2026, 9, 3, 10 + i * 2).getTime(), place: nm, author: 0, urls: { thumb: photos[0].urls.thumb, blob: photos[0].urls.blob } }));
    });
    await openTrip(page, '당일 코스 시험');
    await page.evaluate(() => { DEMO = false; });   // 로그인한 상태처럼 (샘플에서는 가입 안내가 떠요)
    await page.click('#tripShareBtn');
    await page.waitForSelector('#grp[open] #shList');
    const t = await page.locator('#grp').innerText();
    assert.match(t, /대략/);
    assert.match(t, /숙소/);
    assert.equal(await page.locator('#shList input[type=checkbox]').count(), 4);
    assert.match(await page.locator('#shCount').innerText(), /4곳/);
    await page.locator('#shList input[type=checkbox]').nth(3).uncheck();
    assert.match(await page.locator('#shCount').innerText(), /3곳/);
    await page.locator('#shList input[type=checkbox]').nth(2).uncheck();   // 2곳이면 올릴 수 없다
    assert.equal(await page.locator('#shGo').isDisabled(), true);
    await page.locator('#shList input[type=checkbox]').nth(2).check();
    await page.fill('#shBlurb', '부산 하루 코스예요');
    await page.evaluate(() => { window.__rpc = null; Object.defineProperty(sb, 'rpc', { value: async (n, a) => { window.__rpc = [n, a]; return { data: 'x', error: null }; }, configurable: true }); });   // 샘플 모드는 rpc 를 읽기 전용으로 막아 두어서 다시 정의해요
    await page.click('#shGo');
    await page.waitForFunction(() => !!window.__rpc);
    const [name, args] = await page.evaluate(() => window.__rpc);
    assert.equal(name, 'share_course');
    assert.equal(args.p_sido, '부산');
    assert.equal(args.p_blurb, '부산 하루 코스예요');
    assert.equal(args.p_stops.length, 3);
    for (const s of args.p_stops) { assert.ok(s.name.length >= 1 && s.name.length <= 60); assert.equal(String(s.lat).split('.')[1].length <= 3, true, String(s.lat)); assert.equal(String(s.lon).split('.')[1].length <= 3, true); }
    assert.ok(args.p_total >= 0 && args.p_total <= 1440);
    await page.evaluate(() => { DEMO = true; });
  });

  test('세 곳이 안 되는 여행에는 코스로 올리기가 없다', async () => {
    await openTrip(page, '전주');
    assert.equal(await page.locator('#tripShareBtn').count(), 0);
  });

  test('오류가 없다', async () => { assert.deepEqual(app.errors, []); });
});
