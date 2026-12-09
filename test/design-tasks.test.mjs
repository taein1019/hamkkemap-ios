// 디자인 개편 작업 목록(2026-12-04) 1~9의 "완료 확인"
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { openApp, enterSample, ROOT } from './ui-helpers.mjs';

const source = () => readFile(join(ROOT, 'index.html'), 'utf8');
const go = (page, t) => page.evaluate(t => { filterTrip = ''; recView = 'trips'; crSaved = false; mapSel = null; tab = t; renderHeader(); renderMap(); renderPanel(); }, t);

test('1·2·3·9 원본: 옛 색 이름·살구색·보라 막·3px/8px 모서리·웹 글꼴이 없다', async () => {
  const h = await source();
  assert.doesNotMatch(h, /--pink|--acc\b/);
  for (const v of ['--brand:#b897fa', '--brand-soft:#f1edfd', '--brand-tint:#d9ccff', '--line-strong:#878793', '--region-empty:#ffffff', '--region-line:#cfcbe3', '--map-water:#e9ecf2', '--danger:#c62f3a']) assert.ok(h.includes(v), v);
  assert.doesNotMatch(h, /f3e6dc/i);
  assert.doesNotMatch(h, /tint: true|o\.tint|BG_FADE/);
  assert.doesNotMatch(h, /border-radius:[^;}"']*(?<![\d.])[38]px/);
  assert.doesNotMatch(h, /fonts\.googleapis|fonts\.gstatic|Gowun|\bJua\b/);
});

describe('디자인 개편 (375px)', () => {
  let app, page;
  before(async () => { app = await openApp({ viewport: { width: 375, height: 740 } }); page = app.page; await enterSample(page); await page.waitForTimeout(1200); });
  after(async () => { await app.close(); });
  const css = (sel, props) => page.$eval(sel, (e, props) => { const c = getComputedStyle(e); return Object.fromEntries(props.map(p => [p, c[p]])); }, props);
  const BRAND = 'rgb(184, 151, 250)', INK = 'rgb(91, 63, 208)', DARK = 'rgb(43, 35, 64)', WHITE = 'rgb(255, 255, 255)', NONE = 'rgba(0, 0, 0, 0)';

  test('2·3 지도: 안 가 본 지역은 흰 땅 + 연보라 경계, 사진은 흐리거나 덧칠하지 않는다', async () => {
    const r = await page.evaluate(() => {
      const empty = [], all = []; regionLayer.eachLayer(l => { all.push(l.options.fillColor); if (l.options.fillColor === '#ffffff') empty.push([l.options.color, l.options.weight]); });
      return { empty, dim: document.querySelectorAll('pattern g[opacity]').length, over: document.querySelectorAll('pattern rect[opacity="0.16"]').length };
    });
    assert.ok(r.empty.length > 3, '안 가 본 지역');
    assert.ok(r.empty.every(([c, w]) => c === '#cfcbe3' && w === 1), JSON.stringify(r.empty[0]));
    assert.equal(r.dim, 0); assert.equal(r.over, 0);
    await page.evaluate(() => { setPhotoFade(50); });
    const lab = await page.$$eval('.rlabel.sub.has', es => es.map(e => { const c = getComputedStyle(e); return [c.backgroundColor, c.color, c.textShadow !== 'none']; }));
    assert.ok(lab.length > 0);
    assert.deepEqual(lab[0], ['rgba(0, 0, 0, 0)', 'rgb(52, 37, 42)', true]);   // 대표님 결정(2026-12-05): 흰 알약 없이 예전 글자 모양
    await page.evaluate(() => { setPhotoFade(0); });
  });

  test('작은 지역의 둥근 사진 배지가 없고, 사진 있는 곳 이름은 연하기 50%부터 보인다', async () => {
    await go(page, 'home'); await page.waitForTimeout(400);
    const names = async () => (await page.waitForTimeout(400), page.evaluate(() => {   // 지도 이름표는 사라질 때 잠깐 남아 있어요
      const shown = [...document.querySelectorAll('.rlabel.sub')].map(e => e.textContent);
      const visited = drillView.units.filter(u => drillView.by.has(u.code)).map(u => u.name);
      return { visited: visited.filter(n => shown.includes(n)).length, total: visited.length, others: shown.length - visited.filter(n => shown.includes(n)).length, badges: document.querySelectorAll('.rgBadge').length, white: document.querySelectorAll('.rlabel.onphoto').length };
    }));
    const a = await names();
    assert.ok(a.total >= 3 && a.others > 3, JSON.stringify(a));
    assert.deepEqual([a.visited, a.badges], [0, 0], '처음(0%)에는 사진 있는 곳 이름이 없어요');
    await page.click('.zlbtn');
    const r = page.locator('.zlmenu #zlFade');
    await r.fill('40'); assert.equal((await names()).visited, 0);
    await r.fill('50'); const b = await names(); assert.equal(b.visited, b.total, JSON.stringify(b)); assert.equal(b.white, 0, '연한 사진 위에는 진한 글자');
    await r.fill('0'); assert.equal((await names()).visited, 0);
    await page.click('.zlbtn');
    await page.evaluate(() => setPins(false)); const c = await names(); assert.equal(c.visited, c.total, '사진을 끄면 이름이 보여요');
    await page.evaluate(() => setPins(true)); assert.equal((await names()).visited, 0);
  });

  test('표시 메뉴의 "사진 연하기" 막대: 바로 바뀌고, 기억하고, 처음엔 원색', async () => {
    const dim = () => page.evaluate(() => [...document.querySelectorAll('pattern > g')].map(g => g.getAttribute('opacity')));
    await go(page, 'home'); await page.waitForTimeout(400);
    await page.click('.zlbtn');
    const r = page.locator('.zlmenu #zlFade');
    assert.deepEqual([await r.inputValue(), await r.getAttribute('max'), await r.getAttribute('aria-label')], ['0', '80', '사진 연하기']);
    await r.fill('50');
    assert.ok((await dim()).length > 0 && (await dim()).every(o => o === '0.5'), JSON.stringify(await dim()));
    assert.equal(await page.locator('.zlmenu').isVisible(), true);
    assert.equal(await page.locator('.zlmenu output').innerText(), '50%');
    assert.equal(await page.evaluate(() => localStorage.getItem('photoFade')), '50');
    await page.evaluate(() => renderMap());
    assert.ok((await dim()).every(o => o === '0.5'), '다시 그려도 유지');
    await r.fill('0');
    assert.ok((await dim()).every(o => o === null));
    await page.click('.zlbtn');
  });

  test('4 지도 위에는 시·도/시·군 토글과 "N / M곳"만, 색칠·실제는 표시 메뉴 안에서 바꾼다', async () => {
    assert.equal(await page.locator('.leaflet-control.zmode').count(), 0);
    assert.equal(await page.locator('#modeBtn').isVisible(), false);
    assert.match((await page.locator('#mapStat [aria-hidden]').innerText()).trim(), /^\d+ \/ 17곳$/);
    assert.equal((await css('#mapStat b', ['color'])).color, INK);
    await page.click('.zlbtn');
    const g = page.locator('.zlmenu .zmode');
    assert.deepEqual(await g.locator('button').allInnerTexts(), ['색칠 지도', '실제 지도']);
    assert.equal(await g.evaluate(e => getComputedStyle(e).flexDirection), 'row');
    await g.locator('button[data-mode="real"]').click();
    assert.equal(await page.evaluate(() => mode), 'real');
    await page.click('.zlbtn');
    await page.locator('.zlmenu .zmode button[data-mode="paint"]').click();
    assert.equal(await page.evaluate(() => mode), 'paint');
  });

  test('4·8 모든 토글과 칩이 같은 색 규칙: 흰 알약, 선택은 연보라 바탕 + 진한 글자', async () => {
    const check = async (box, on, off) => {
      assert.deepEqual(await css(box, ['backgroundColor', 'paddingTop']), { backgroundColor: WHITE, paddingTop: '4px' }, box);
      assert.deepEqual(await css(on, ['backgroundColor', 'color']), { backgroundColor: BRAND, color: DARK }, on);
      assert.deepEqual(await css(off, ['backgroundColor', 'color']), { backgroundColor: NONE, color: 'rgb(95, 95, 107)' }, off);
    };
    await go(page, 'home');
    await check('#crumb .seg2', '#crumb .seg2 button.on', '#crumb .seg2 button:not(.on)');
    await go(page, 'trips');
    await check('#panel .seg3', '#panel .seg3 button.on', '#panel .seg3 button:not(.on)');
  });

  test('5 헤더: 이름은 제목처럼, D+는 작은 배지, ⋯는 테두리 없는 더보기', async () => {
    assert.deepEqual(await css('#grpBtn', ['borderTopWidth', 'backgroundColor', 'fontSize', 'fontWeight']), { borderTopWidth: '0px', backgroundColor: NONE, fontSize: '20px', fontWeight: '800' });
    assert.deepEqual(await css('#dday', ['color', 'fontSize', 'fontWeight']), { color: INK, fontSize: '12px', fontWeight: '700' });
    assert.equal(await page.getAttribute('#setBtn', 'aria-label'), '더보기');
    const [a, b, c] = await Promise.all(['#grpBtn', '#dday', '#setBtn'].map(s => page.locator(s).boundingBox()));
    assert.ok(b.x - (a.x + a.width) >= 0 && b.x - (a.x + a.width) <= 12, '날짜는 이름 바로 옆 ' + (b.x - a.x - a.width));
    assert.ok(c.x + c.width >= 375 - 20, '⋯ 는 오른쪽 끝');
    assert.ok(Math.abs((a.y + a.height / 2) - (c.y + c.height / 2)) < 6, '한 줄');
    assert.ok(b.height >= 44 && c.height >= 44 && c.width >= 44, '눌리는 크기');
  });

  test('6 기록 카드: 정확히 두 줄, 날짜 덩어리는 끊기지 않는다', async () => {
    await go(page, 'trips');
    const cards = await page.$$eval('#panel .trCard', cs => cs.map(c => {
      const info = [...c.querySelectorAll('.trTx small')];
      return { lines: info.map(s => s.getClientRects().length && Math.round(s.getBoundingClientRect().height / parseFloat(getComputedStyle(s).lineHeight === 'normal' ? 19 : getComputedStyle(s).lineHeight))), text: info.map(s => s.innerText), size: info.map(s => getComputedStyle(s).fontSize), title: getComputedStyle(c.querySelector('.trTx b')).fontSize, nowrap: [...c.querySelectorAll('.trTx .nw')].every(e => getComputedStyle(e).whiteSpace === 'nowrap' && e.getClientRects().length === 1) };
    }));
    assert.ok(cards.length >= 3);
    for (const c of cards) {
      assert.deepEqual(c.lines, [1, 1], JSON.stringify(c));
      assert.match(c.text[0], /\d+월 \d+일 \([일월화수목금토]\)/);
      assert.match(c.text[1], /^사진 \d+장( · 장소 \d+곳)?( · .+)?$/);
      assert.deepEqual(c.size, ['13px', '13px']); assert.equal(c.title, '17px'); assert.ok(c.nowrap);
    }
  });

  test('6 문장·정보는 13px 이상 (12px은 하단 탭 이름과 배지만)', async () => {
    const small = [];
    for (const t of ['home', 'trips', 'course', 'dday']) {
      await go(page, t); await page.waitForTimeout(200);
      small.push(...await page.evaluate(() => {
        const out = [], ok = '.tabs, .trDd, .dday, .rlabel, .leaflet-control-attribution, .num, .pbadge, .srOnly, [aria-hidden="true"], .pin';
        const w = document.createTreeWalker(document.getElementById('app'), NodeFilter.SHOW_TEXT); let n;
        while ((n = w.nextNode())) { const e = n.parentElement; if (n.textContent.trim() && e.offsetParent && !e.closest(ok) && parseFloat(getComputedStyle(e).fontSize) < 13) out.push((e.className || e.tagName) + ': ' + n.textContent.trim().slice(0, 20)); }
        return out;
      }));
    }
    assert.deepEqual(small, []);
  });

  test('7 기록 목록 아래 여백 88px, 사진 버튼 그림자는 가볍게', async () => {
    await go(page, 'trips');
    assert.equal((await css('#panel', ['paddingBottom'])).paddingBottom, '88px');
    assert.equal((await css('#fab', ['boxShadow'])).boxShadow, 'rgba(184, 151, 250, 0.22) 0px 6px 20px 0px');
  });

  test('8 코스 탭 입력칸: 48px, 진한 테두리, 선택칸은 ▾ 모양', async () => {
    await go(page, 'course');
    for (const s of ['#crSido', '#crStart', '#crMode', '.crDateTx']) {
      const c = await css(s, ['height', 'borderTopColor', 'borderRadius', 'fontSize', 'letterSpacing']);
      assert.deepEqual([c.height, c.borderTopColor, c.borderRadius, c.fontSize], ['48px', 'rgb(135, 135, 147)', '10px', '15px'], s);
      assert.ok(['0px', 'normal'].includes(c.letterSpacing), s + ' ' + c.letterSpacing);
    }
    const a = await css('#crSido', ['appearance', 'backgroundImage']);
    assert.equal(a.appearance, 'none'); assert.match(a.backgroundImage, /svg/);
    assert.equal(await page.$eval('#crDate', e => e.type), 'date');
  });

  test('9 바깥 글꼴을 받지 않고, 오류가 없다', () => {
    assert.ok(!app.requests.some(u => /fonts\.(googleapis|gstatic)/.test(u)));
    assert.deepEqual(app.errors, []);
  });
});

for (const [w, h] of [[375, 740], [1280, 800]]) {
  test(`${w}px: 지도·기록·코스가 가로로 넘치지 않고 친구 모임 색도 따라간다`, async () => {
    const app = await openApp({ viewport: { width: w, height: h } }), page = app.page;
    try {
      await enterSample(page); await page.waitForTimeout(800);
      for (const t of ['home', 'trips', 'course']) { await go(page, t); await page.waitForTimeout(200); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, t); }
      const v = await page.evaluate(() => { applyTheme('friends'); const c = getComputedStyle(document.documentElement); const r = [c.getPropertyValue('--brand').trim(), c.getPropertyValue('--brand-soft').trim(), c.getPropertyValue('--brand-tint').trim()]; applyTheme('couple'); return r; });
      assert.deepEqual(v, ['#2f6fb0', '#edf3fa', '#c9def5']);
      assert.deepEqual(app.errors, []);
    } finally { await app.close(); }
  });
}
