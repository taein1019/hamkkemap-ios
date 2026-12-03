// 개편 1단계: 하단 탭 3개(지도·기록·코스), 헤더(모임 이름·D-day 칩·설정), 떠 있는 "＋ 사진" 버튼, 끄는 기능의 진입점 제거(FEATURES 플래그)
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

const tabLabels = page => page.$$eval('.tabs button[data-t]', bs => bs.filter(b => b.offsetParent).map(b => b.innerText.trim()));
const openMore = async page => { await page.evaluate(() => openMore()); await page.waitForSelector('#more[open]'); return page.locator('#moreBody').innerText(); };
const closeMore = page => page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));

describe('개편 1단계: 폰 화면', () => {
  let app, page;
  before(async () => { app = await openApp({}); page = app.page; await enterSample(page); await page.waitForTimeout(500); });
  after(async () => { await app.close(); });

  test('하단 탭은 지도·기록·코스 3개이고 가운데 + 버튼은 없다', async () => {
    assert.deepEqual(await tabLabels(page), ['지도', '기록', '코스']);
    assert.equal(await page.locator('#tabAdd').count(), 0);
  });

  test('시작하면 지도 탭이 열려 있고 현재 탭에 aria-current 가 붙는다', async () => {
    assert.equal(await page.evaluate(() => tab), 'home');
    assert.equal(await page.$$eval('.tabs button[aria-current="page"]', bs => bs.map(b => b.innerText.trim()).join()), '지도');
  });

  test('헤더에는 모임 이름·D-day 칩·설정만 있다', async () => {
    for (const id of ['#grpBtn', '#dday', '#setBtn']) assert.ok(await page.locator(id).isVisible(), id + ' 가 보여야 해요');
    for (const id of ['#addBtn', '#tripFilter', '#legend', '#modeBtn', '#stat']) assert.equal(await page.evaluate(id => !!document.querySelector('header ' + id), id), false, id + ' 는 헤더에 없어야 해요');
    assert.equal(await page.locator('h1').count(), 1);
  });

  test('끄는 기능은 FEATURES 플래그로 꺼져 있고 커뮤니티는 켜져 있다', async () => {
    const f = await page.evaluate(() => ({ ...FEATURES }));
    for (const k of ['checklist', 'wish', 'notes', 'taste', 'stats', 'shareMap', 'photoBrowse', 'chat']) assert.equal(f[k], false, k);
    assert.equal(f.community, true);
  });

  test('더보기에는 끈 기능이 없고 초대·기념일·설정은 있다', async () => {
    const t = await openMore(page);
    for (const w of ['우리 이야기', '커플 메모', '우리의 취향', '지도 이미지 만들기', '사진 모아 보기', '통계']) assert.ok(!t.includes(w), w + ' 가 남아 있어요');
    for (const w of ['초대하기', '기념일 달력', '설정']) assert.ok(t.includes(w), w + ' 가 없어요');
    await closeMore(page);
  });

  test('플래그를 켜면 끈 기능이 더보기에 다시 보인다', async () => {
    await page.evaluate(() => { FEATURES.stats = true; FEATURES.chat = true; FEATURES.shareMap = true; });
    const t = await openMore(page);
    for (const w of ['통계', '우리 이야기', '지도 이미지 만들기']) assert.ok(t.includes(w), w + ' 가 다시 보여야 해요');
    await closeMore(page);
    await page.evaluate(() => { FEATURES.stats = false; FEATURES.chat = false; FEATURES.shareMap = false; });
  });

  test('지도의 ♡ 표시와 가고 싶은 곳 범례는 꺼져 있고, 켜면 나온다', async () => {
    await page.evaluate(() => { tab = 'home'; renderPanel(); renderMap(); });
    assert.equal(await page.locator('#wishChip').isVisible(), false);
    await page.evaluate(() => { FEATURES.wish = true; renderMap(); });
    assert.equal(await page.locator('#wishChip').isVisible(), true);
    await page.evaluate(() => { FEATURES.wish = false; renderMap(); });
  });

  test('＋ 사진 버튼은 지도·기록에서 오른쪽 아래에 보이고 코스에서는 숨는다', async () => {
    for (const [t, want] of [['지도', true], ['기록', true], ['코스', false]]) {
      await page.locator('.tabs button[data-t]', { hasText: t }).click(); await page.waitForTimeout(200);
      assert.equal(await page.locator('#fab').isVisible(), want, t);
    }
    await page.locator('.tabs button[data-t]', { hasText: '지도' }).click();
    const box = await page.locator('#fab').boundingBox(), vw = page.viewportSize().width;
    assert.ok(box.x + box.width / 2 > vw / 2, '오른쪽에 있어야 해요');
    assert.ok(box.x + box.width <= vw, '화면 밖으로 나가면 안 돼요');
    assert.ok(box.width >= 44 && box.height >= 44, '터치 영역 44px');
    await page.click('#fab');   // 샘플 모드에서는 가입 안내가 떠요
    assert.equal(await page.evaluate(() => !!document.querySelector('#demoGate[open]')), true);
    await closeMore(page);
    await page.evaluate(() => { DEMO = false; });   // 로그인한 상태처럼: 사진 고르기 창이 열려요
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.click('#fab')]);
    assert.ok(chooser);
    await page.evaluate(() => { DEMO = true; });
  });

  test('코스 탭에는 가고 싶은 곳·체크리스트 칸이 없다', async () => {
    await page.locator('.tabs button[data-t]', { hasText: '코스' }).click(); await page.waitForTimeout(300);
    const t = await page.locator('#panel').innerText();
    assert.ok(!/가고 싶은 곳|체크리스트/.test(t), t.slice(0, 200));
    assert.equal(await page.locator('#filterRow').isVisible(), false, '여행 거르기는 코스 탭에 필요 없어요');
    assert.equal(await page.$$eval('.tabs button[aria-current="page"]', bs => bs.map(b => b.innerText.trim()).join()), '코스');
  });

  test('끈 기능으로 이어지는 버튼이 코스 결과와 여행 메뉴에 남아 있지 않다', async () => {
    await page.evaluate(() => { tab = 'course'; renderPanel(); });
    await page.waitForSelector('.crActs', { timeout: 30000 });
    let t = await page.locator('#panel').textContent();   // 접힌 공유 메뉴 안까지 본다
    assert.ok(!/이야기로 보내기/.test(t), t.slice(0, 300));
    await page.evaluate(() => { FEATURES.chat = true; renderPanel(); });
    t = await page.locator('#panel').textContent();
    assert.ok(/이야기로 보내기/.test(t), '플래그를 켜면 다시 보여야 해요');
    await page.evaluate(() => { FEATURES.chat = false; });
    await page.evaluate(() => { tab = 'trips'; renderPanel(); selectTrip(trips[0].id); });
    await page.waitForSelector('#tripMenu'); await page.click('#tripMenu');
    t = await page.evaluate(() => [...document.querySelectorAll('dialog[open]')].map(d => d.innerText).join('\n'));
    assert.ok(t.includes('이름 바꾸기') && !t.includes('지도 이미지 만들기'), t.slice(0, 200));
    await closeMore(page);
  });

  test('세 탭을 돌아다녀도 오류가 없다', async () => {
    for (const t of ['지도', '기록', '코스', '지도']) { await page.locator('.tabs button[data-t]', { hasText: t }).click(); await page.waitForTimeout(200); }
    assert.deepEqual(app.errors, []);
  });
});

describe('개편 1단계: 컴퓨터 화면', () => {
  let app, page;
  before(async () => { app = await openApp({}); page = app.page; await page.setViewportSize({ width: 1280, height: 800 }); await enterSample(page); await page.waitForTimeout(500); });
  after(async () => { await app.close(); });

  test('컴퓨터에서도 탭 3개와 헤더 칩이 같다', async () => {
    assert.deepEqual(await tabLabels(page), ['지도', '기록', '코스']);
    for (const id of ['#grpBtn', '#dday', '#setBtn']) assert.ok(await page.locator(id).isVisible(), id);
    assert.equal(await page.evaluate(() => !!document.querySelector('header #addBtn')), false);
    assert.ok(!(await page.locator('#panel').innerText()).includes('다음에 가고 싶은 곳'), '지도 패널에 가고 싶은 곳 칸이 남아 있어요');
    const fab = await page.locator('#fab').boundingBox();
    assert.ok(fab.height <= 60, '＋ 사진 버튼 글자가 줄바꿈되면 안 돼요');
    assert.deepEqual(app.errors, []);
  });
});
