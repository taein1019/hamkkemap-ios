// 개편 6단계: 접근성(로그인 화면 inert·label·대비·오류 안내, role, 지도 설명, 클릭 전용 요소, 터치 44px, h1 1개)과 업로드 미리보기
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

const lum = rgb => { const [r, g, b] = rgb.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const headings = page => page.evaluate(() => [...document.querySelectorAll('h1')].filter(h => !h.closest('[inert]') && !h.closest('[hidden]')).length);
const css = '/leaflet[^/]*\\.css/';

describe('개편 6단계: 로그인 화면', () => {
  let app, page;
  before(async () => { app = await openApp({}); page = app.page; await page.evaluate(() => showLogin()); await page.waitForSelector('#gLogin'); });
  after(async () => { await app.close(); });

  test('로그인 화면이 떠 있는 동안 뒤쪽 헤더·본문·탭은 inert 이다', async () => {
    for (const sel of ['header', 'main', '.tabs']) assert.equal(await page.evaluate(s => !!document.querySelector(s).closest('[inert]'), sel), true, sel);
  });

  test('화면에는 제목(h1)이 하나뿐이다', async () => { assert.equal(await headings(page), 1); });

  test('이메일·비밀번호 칸에 이름표가 있다', async () => {
    for (const id of ['gEmail', 'gPw']) {
      const name = await page.evaluate(id => { const l = document.querySelector(`label[for="${id}"]`); return l ? l.textContent.trim() : (document.getElementById(id).getAttribute('aria-label') || ''); }, id);
      assert.ok(name.length >= 2, id + ' 이름표가 없어요');
    }
  });

  test('입력칸 테두리는 배경과 3:1 이상 대비된다', async () => {
    for (const id of ['gEmail', 'gPw']) {
      const [border, bg] = await page.evaluate(id => { const c = getComputedStyle(document.getElementById(id)); return [c.borderTopColor, c.backgroundColor]; }, id);
      assert.ok(contrast(border, bg) >= 3, `${id}: ${border} / ${bg} = ${contrast(border, bg).toFixed(2)}`);
    }
  });

  test('로그인에 실패하면 한국어 안내가 role=alert 로 나오고 칸에 aria-invalid 가 붙는다', async () => {
    await page.evaluate(() => { sb.auth.signInWithPassword = async () => ({ data: null, error: { message: 'Invalid login credentials' } }); });
    await page.fill('#gEmail', 'a@b.co'); await page.fill('#gPw', 'x123456');
    await page.click('#gLogin');
    await page.waitForFunction(() => document.getElementById('gMsg').textContent.trim().length > 0);
    assert.match(await page.locator('#gMsg').innerText(), /[가-힣]/);
    assert.equal(await page.$eval('#gMsg', e => e.getAttribute('role')), 'alert');
    for (const id of ['#gEmail', '#gPw']) assert.equal(await page.$eval(id, e => e.getAttribute('aria-invalid')), 'true', id);
  });

  test('모르는 오류도 한국어로 바꿔 보여 준다', async () => {
    await page.evaluate(() => { sb.auth.signInWithPassword = async () => ({ data: null, error: { message: 'Something odd happened' } }); });
    await page.click('#gLogin');
    await page.waitForFunction(() => !/Invalid|odd/.test(document.getElementById('gMsg').textContent) && document.getElementById('gMsg').textContent.trim().length > 0);
    const t = await page.locator('#gMsg').innerText();
    assert.match(t, /[가-힣]/); assert.doesNotMatch(t, /odd|happened/);
  });

  test('비밀번호 찾기의 이메일 칸에도 이름표가 있다', async () => {
    await page.evaluate(() => showForgot());
    assert.ok(await page.evaluate(() => { const l = document.querySelector('label[for="fEmail"]'); return !!(l && l.textContent.trim()) || !!document.getElementById('fEmail').getAttribute('aria-label'); }));
    await page.evaluate(() => showLogin());
  });

  test('알림 창(#toast)은 role=status 이다', async () => {
    assert.equal(await page.$eval('#toast', e => e.getAttribute('role')), 'status');
  });

  test('앱으로 들어가면 inert 가 풀린다', async () => {
    await enterSample(page);
    for (const sel of ['header', 'main', '.tabs']) assert.equal(await page.evaluate(s => !!document.querySelector(s).closest('[inert]'), sel), false, sel);
    assert.equal(await headings(page), 1);
  });
});

describe('개편 6단계: 앱 화면', () => {
  let app, page;
  before(async () => {
    app = await openApp({}); page = app.page;
    await page.context().route(new RegExp('leaflet[^/]*\\.css'), r => r.fulfill({ path: 'C:/Users/HOME/OneDrive/바탕 화면/함께일지도/ios-app/www/vendor/leaflet.css', contentType: 'text/css' }));
    await page.reload(); await page.waitForFunction(() => { const g = document.getElementById('gate'); return g && !g.hidden && g.textContent.trim().length > 0; });
    await enterSample(page); await page.waitForTimeout(1500);
  });
  after(async () => { await app.close(); });

  test('지도에 설명이 있고, 채운 지역 목록 버튼으로 지역 시트를 열 수 있다', async () => {
    assert.match(await page.$eval('#map', e => e.getAttribute('aria-label') || ''), /^우리 지도, \d+개 시·도 중 \d+곳 채움$/);
    const n = await page.locator('#mapRegionList button').count();
    assert.ok(n >= 1, '채운 지역 버튼이 있어야 해요');
    const name = await page.locator('#mapRegionList button').first().innerText();
    await page.locator('#mapRegionList button').first().focus();
    await page.locator('#mapRegionList button').first().press('Enter');
    assert.ok(await page.evaluate(() => !!mapSel));
    assert.match(await page.locator('#mapSheet').innerText(), new RegExp(name.trim()));
    await page.evaluate(() => { mapSel = null; refreshMapSheet(); });
  });

  const states = [
    ['지도', p => p.evaluate(() => { tab = 'home'; mapSel = null; renderPanel(); })],
    ['지역 시트', p => p.evaluate(() => regionLayer.eachLayer(l => l.feature.properties.c === '21' && l.fire('click')))],
    ['기록 목록', p => p.evaluate(() => { mapSel = null; filterTrip = ''; recView = 'trips'; tab = 'trips'; renderPanel(); })],
    ['기록 상세', p => p.locator('.trCard').first().click()],
    ['코스', async p => { await p.evaluate(() => { filterTrip = ''; tab = 'course'; renderPanel(); }); await p.waitForSelector('#panel .crActs', { timeout: 30000 }); }],
    ['커뮤니티', p => p.evaluate(() => { tab = 'comm'; renderPanel(); })],
    ['D-day', p => p.evaluate(() => { tab = 'dday'; renderPanel(); })],
    ['설정', p => p.evaluate(() => { DEMO = false; openSettings(); DEMO = true; })]
  ];

  test('눌러지는데 키보드로 못 가는 요소(onclick 만 있는 div·img)가 없다', async () => {
    for (const [name, go] of states) {
      await go(page); await page.waitForTimeout(400);
      const bad = await page.evaluate(() => [...document.querySelectorAll('*')].filter(e => e.onclick && !e.closest('[inert]') && !e.matches('a[href],button,input,select,textarea,summary,[tabindex]:not([tabindex="-1"])') && e.getClientRects().length).map(e => e.tagName + '.' + e.className));
      assert.deepEqual(bad, [], name);
    }
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  });

  test('버튼·입력칸·지도 조작 버튼의 눌리는 영역이 44px 이상이다', async () => {
    for (const [name, go] of states) {
      await go(page); await page.waitForTimeout(400);
      const small = await page.evaluate(() => {
        const vis = e => { const r = e.getBoundingClientRect(), cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && !e.closest('[hidden]') && !e.closest('[inert]') && !e.closest('#mapRegionList'); };
        return [...document.querySelectorAll('button,select,input:not([type=hidden]):not([type=file]):not([type=checkbox]):not([type=radio]),textarea,[role=tab],.leaflet-bar a')].filter(vis).map(e => { const r = (e.closest('label') || e).getBoundingClientRect(); return { n: e.tagName + '.' + (e.className || e.id), w: Math.round(r.width), h: Math.round(r.height) }; }).filter(x => x.w < 44 || x.h < 44);
      });
      assert.deepEqual(small, [], name);
    }
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  });

  test('화면마다 제목(h1)은 하나다', async () => {
    for (const [name, go] of states.slice(0, 7)) { await go(page); assert.equal(await headings(page), 1, name); }
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  });

  test('오류가 없다', async () => { assert.deepEqual(app.errors, []); });
});

describe('개편 6단계: 사진 올리기 미리보기', () => {
  let app, page;
  const mk = (page, spec) => page.evaluate(async spec => {
    const one = async (name, ts, lat, lon) => { const c = document.createElement('canvas'); c.width = c.height = 40; c.getContext('2d').fillRect(0, 0, 40, 40); const b = await new Promise(r => c.toBlob(r, 'image/jpeg')); const f = new File([b], name, { type: 'image/jpeg', lastModified: ts }); f.__lat = lat; f.__lon = lon; return f; };
    window.exifr = { gps: async f => ({ latitude: f.__lat, longitude: f.__lon }), parse: async f => ({ DateTimeOriginal: new Date(f.lastModified) }) };
    const files = []; for (const [n, ts, la, lo] of spec) files.push(await one(n, ts, la, lo));
    window.__up = handleFiles(files);
  }, spec);
  before(async () => { app = await openApp({}); page = app.page; await enterSample(page); await page.waitForTimeout(800); });
  after(async () => { await app.close(); });
  const day = (m, d, h) => new Date(2026, m - 1, d, h).getTime();

  test('여행이 여러 개로 나뉘면 새 기록 / 있는 기록에 더하기가 날짜·D+·장수와 함께 보인다', async () => {
    // 샘플 여행 날짜는 오늘 기준이라, 가장 최근 샘플 여행의 첫날(더하기)과 그 열흘 뒤(새 기록)를 써요
    const base = await page.evaluate(() => { const t = new Date(Math.max(...trips.map(t => tripPhotos(t.id)[0].takenAt))); t.setHours(12, 0, 0, 0); return t.getTime(); });
    const H = 36e5, later = base + 10 * 24 * H;
    await mk(page, [['a1.jpg', base, 36.35, 127.38], ['a2.jpg', base + H, 36.351, 127.381], ['b1.jpg', later, 35.16, 126.85], ['b2.jpg', later + H, 35.161, 126.851]]);
    await page.waitForSelector('#uGo:not([disabled])', { timeout: 30000 });
    await page.waitForSelector('#uGrpInfo .uPrevRow');
    assert.equal(await page.locator('#uGrpInfo').isVisible(), true);
    const rows = await page.$$eval('#uGrpInfo .uPrevRow', rs => rs.map(r => r.innerText.replace(/\s+/g, ' ').trim()));
    assert.equal(rows.length, 2, rows.join(' | '));
    assert.ok(rows.some(r => /있는 기록에 더하기/.test(r)) && rows.some(r => /새 기록/.test(r)), rows.join(' | '));
    for (const r of rows) { assert.match(r, /\d+월 \d+일/); assert.match(r, /D[+-]\d+/); assert.match(r, /사진 2장/); }
    assert.match(await page.locator('#uGrpInfo').innerText(), /이렇게 기록할게요/);
    assert.ok(await page.locator('#uPrevChange').isVisible());
    await page.click('#uCancel');
  });

  test('여행 하나로만 올릴 때도 어떻게 기록되는지 항상 보인다', async () => {
    await mk(page, [['c1.jpg', day(11, 28, 12), 36.35, 127.38], ['c2.jpg', day(11, 28, 14), 36.352, 127.382]]);
    await page.waitForSelector('#uGo:not([disabled])', { timeout: 30000 });
    await page.waitForSelector('#uGrpInfo .uPrevRow');
    assert.equal(await page.locator('#uGrpInfo').isVisible(), true);
    assert.match(await page.locator('#uGrpInfo .uPrevRow').first().innerText(), /사진 2장/);
    // 있는 기록을 고르면 "있는 기록에 더하기"로 바뀐다
    const id = await page.evaluate(() => trips[0].id);
    await page.selectOption('#uTrip', id);
    const t = await page.locator('#uGrpInfo .uPrevRow').first().innerText();
    assert.match(t, /있는 기록에 더하기/);
    // 새 여행을 고르고 이름을 쓰면 "새 기록"
    await page.selectOption('#uTrip', '__new'); await page.fill('#uNew', '대전 하루');
    assert.match(await page.locator('#uGrpInfo .uPrevRow').first().innerText(), /새 기록.*대전 하루/s);
    await page.click('#uCancel');
  });

  test('오류가 없다', async () => { assert.deepEqual(app.errors, []); });
});
