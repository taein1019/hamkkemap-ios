// 개편 4단계: 코스 탭 — 조건 카드·분위기 칩·무료·결과 버튼(저장/지도로 보기/다시 받기)·저장한 코스·커뮤니티 전환
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

const goCourse = page => page.evaluate(() => { filterTrip = ''; tab = 'course'; renderPanel(); });
const waitResult = page => page.waitForSelector('#panel .crActs', { timeout: 30000 });

describe('개편 4단계: 코스 탭', () => {
  let app, page;
  before(async () => { app = await openApp({}); page = app.page; await enterSample(page); await page.waitForTimeout(800); });
  after(async () => { await app.close(); });

  test('위쪽에 코스 받기 / 커뮤니티 전환이 있다', async () => {
    await goCourse(page);
    assert.deepEqual(await page.$$eval('#panel [data-cseg]', bs => bs.map(b => b.innerText.trim())), ['코스 받기', '커뮤니티']);
    assert.equal(await page.$eval('#panel [data-cseg="course"]', b => b.getAttribute('aria-selected')), 'true');
  });

  test('조건 카드: 언제·어디·출발 시각·이동 수단이 이름표와 이어져 있다', async () => {
    const f = await page.$$eval('#panel .crCond label', ls => ls.map(l => [l.innerText.trim(), l.htmlFor, !!document.getElementById(l.htmlFor)]));
    assert.deepEqual(f.map(x => x[0]), ['언제', '어디', '출발 시각', '이동 수단']);
    assert.ok(f.every(x => x[2]), JSON.stringify(f));
    assert.equal(await page.$eval('#crSido option', o => o.innerText.trim()), '안 가 본 곳 우선');
    assert.equal(await page.$eval('#crSido', s => s.value), '');   // 기본은 안 가 본 곳 우선
  });

  test('분위기 칩 6개가 눌림 상태(aria-pressed)로 바뀐다', async () => {
    const names = await page.$$eval('#panel .crMood', bs => bs.map(b => b.innerText.trim()));
    assert.deepEqual(names, ['산책', '사진', '맛집', '카페', '야경', '실내']);
    const b = page.locator('#panel .crMood', { hasText: '사진' });
    const before = await b.getAttribute('aria-pressed');
    await b.click();
    assert.notEqual(await page.locator('#panel .crMood', { hasText: '사진' }).getAttribute('aria-pressed'), before);
    await page.locator('#panel .crMood', { hasText: '사진' }).click();
    assert.equal(await page.locator('#panel .crMood', { hasText: '사진' }).getAttribute('aria-pressed'), before);
  });

  test('이미 정해 둔 취향이 있으면 칩의 처음 선택값이 된다', async () => {
    await page.evaluate(() => { tastes = [{ author: 0, answers: { what: ['walk', 'food'], mood: ['photo'], time: ['night'], weather: ['rain'] } }]; crMood = null; renderPanel(); });
    const on = await page.$$eval('#panel .crMood[aria-pressed="true"]', bs => bs.map(b => b.innerText.trim()));
    assert.deepEqual(on.sort(), ['사진', '산책', '실내', '야경', '맛집'].sort());
    await page.evaluate(() => { tastes = []; crMood = null; renderPanel(); });
    assert.equal(await page.locator('#panel .crMood[aria-pressed="true"]').count(), 0);
  });

  test('이용권 안내·왕관·이용권 메뉴가 어디에도 없다 (전부 무료)', async () => {
    await goCourse(page);
    const t = await page.locator('#panel').innerText();
    assert.ok(!/이용권|30일|₩/.test(t), t.slice(0, 300));
    assert.equal(await page.locator('#panel .crown, #panel .passRow, #panel .crPassInfo').count(), 0);
    await page.click('#setBtn'); await page.waitForSelector('#more[open]');
    assert.ok(!(await page.locator('#moreBody').innerText()).includes('이용권'));
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
  });

  test('코스 받기: 안 가 본 시·도가 골라지고 분위기 칩이 반영된다', async () => {
    await page.evaluate(() => { DEMO = false; window.__build = null; crRes = crRes || null; const keep = crRes && crRes.list; window.buildCourses = async (s, o) => { window.__build = [s, o, { ...crOpt }, [...crMood]]; return keep || []; }; crMood = new Set(['night']); crOpt.startSet = false; renderPanel(); });
    await page.click('#crGo');
    await page.waitForFunction(() => !!window.__build);
    const [s, o, opt, mood] = await page.evaluate(() => window.__build);
    const want = await page.evaluate(() => computeStats().sido.slice().sort((a, b) => a.visited / a.total - b.visited / b.total || b.total - a.total)[0].name);
    assert.equal(s, want);
    assert.equal(o.indoor, false);
    assert.equal(opt.start, '18:00');   // 야경 칩 → 저녁 출발
    assert.deepEqual(mood, ['night']);
    await page.evaluate(() => { DEMO = true; });
  });

  test('실내 칩을 켜면 실내 코스로 요청한다', async () => {
    await page.evaluate(() => { DEMO = false; window.__build = null; crMood = new Set(['indoor']); renderPanel(); });
    await page.click('#crGo');
    await page.waitForFunction(() => !!window.__build);
    assert.equal(await page.evaluate(() => window.__build[1].indoor), true);
    await page.evaluate(() => { DEMO = true; crMood = new Set(); });
  });

  test('결과에는 저장 · 지도로 보기 · 다시 받기가 있다', async () => {
    await page.evaluate(() => { window.__demoCrTried = false; crRes = null; });
    await goCourse(page); await waitResult(page);
    const acts = await page.$$eval('#panel .crActs button[data-a]', bs => bs.map(b => [b.dataset.a, b.innerText.trim()]));
    assert.deepEqual(acts.slice(0, 3), [['save', '저장'], ['map', '지도로 보기'], ['again', '다시 받기']]);
  });

  test('저장: 모임에 코스가 담기고 "저장한 코스 N개"가 늘어난다', async () => {
    await page.evaluate(() => { DEMO = false; savedCourses = []; window.__row = null; window.insertSaved = async row => { window.__row = row; return { ...row, id: 'sv1', created_at: new Date().toISOString() }; }; renderPanel(); });
    assert.match(await page.locator('#crSavedBtn').innerText(), /저장한 코스 0개/);
    await page.click('#panel .crActs [data-a="save"]');
    await page.waitForFunction(() => !!window.__row);
    const row = await page.evaluate(() => window.__row);
    assert.match(row.name, /\d+\/\d+/);
    assert.ok(row.sido);
    assert.ok(row.course.stops.length >= 3);
    for (const s of row.course.stops) { assert.ok(s.name && typeof s.lat === 'number' && typeof s.lon === 'number'); }
    await page.waitForFunction(() => /저장한 코스 1개/.test(document.getElementById('crSavedBtn').innerText));
    await page.evaluate(() => { DEMO = true; });
  });

  test('저장한 코스 화면: 목록·지도로 보기·삭제', async () => {
    await page.click('#crSavedBtn');
    await page.waitForSelector('#panel .svRow');
    assert.equal(await page.locator('#panel .svRow').count(), 1);
    assert.match(await page.locator('#panel .svRow').first().innerText(), /장소 \d+곳/);
    await page.evaluate(() => { DEMO = false; window.__del = null; window.deleteSaved = async id => { window.__del = id; }; });
    await page.click('#panel .svDel');
    await page.evaluate(() => {});
    const ask = page.locator('#askYes'); if (await ask.isVisible().catch(() => false)) await ask.click();
    await page.waitForFunction(() => window.__del === 'sv1');
    assert.equal(await page.locator('#panel .svRow').count(), 0);
    await page.click('#svBack');
    assert.deepEqual(await page.$$eval('#panel [data-cseg]', bs => bs.length), 2);
    await page.evaluate(() => { DEMO = true; });
  });

  test('커뮤니티로 바꿨다가 코스 받기로 돌아올 수 있다', async () => {
    await goCourse(page);
    await page.click('#panel [data-cseg="comm"]');
    assert.equal(await page.evaluate(() => tab), 'comm');
    assert.equal(await page.$eval('#panel [data-cseg="comm"]', b => b.getAttribute('aria-selected')), 'true');
    assert.equal(await page.locator('#cmBack').count(), 0);
    await page.click('#panel [data-cseg="course"]');
    assert.equal(await page.evaluate(() => tab), 'course');
  });

  test('지도 시트의 코스 카드는 안 가 본 곳 우선, 지역 시트는 그 시·도를 고른다', async () => {
    await page.evaluate(() => { filterTrip = ''; tab = 'home'; mapSel = null; renderPanel(); });
    await page.click('#msHandle'); await page.click('#mapSheet .msGo');
    assert.equal(await page.$eval('#crSido', s => s.value), '');
    await page.evaluate(() => { tab = 'home'; renderPanel(); });
    await page.evaluate(() => regionLayer.eachLayer(l => l.feature.properties.c === '21' && l.fire('click')));
    await page.click('#mapSheet .rsCourse');
    assert.equal(await page.$eval('#crSido', s => s.value), '부산');
  });

  test('오류가 없다', async () => { assert.deepEqual(app.errors, []); });
});
