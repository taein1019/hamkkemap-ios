import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample, BANNED } from './ui-helpers.mjs';

// 화면에 보이는 글자 + 보이는 요소의 설명 속성. 이용자가 쓴 커뮤니티 글은 뺀다.
async function visibleText(page) {
  return page.evaluate(() => {
    const skip = [...document.querySelectorAll('.cmBody,.cmtT,.cmBlurb,.dCmRow')];
    const old = skip.map(e => e.style.display); skip.forEach(e => { e.style.display = 'none'; });
    const attrs = [...document.querySelectorAll('[aria-label],[alt],[placeholder],[title]')]
      .filter(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')
      .map(e => ['aria-label', 'alt', 'placeholder', 'title'].map(a => e.getAttribute(a) || '').join(' ')).join('\n');
    const out = document.body.innerText + '\n' + attrs;
    skip.forEach((e, i) => { e.style.display = old[i]; });
    return out;
  });
}
async function clean(page, where) {
  const text = await visibleText(page), m = text.match(BANNED);
  assert.equal(m, null, m && `${where}: "${text.slice(Math.max(0, m.index - 60), m.index + 60).replace(/\s+/g, ' ')}"`);
}
const closeDialogs = page => page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
const goTab = (page, t) => page.evaluate(t => { document.querySelectorAll('dialog[open]').forEach(d => d.close()); tab = t; renderPanel(); }, t);
const TABS = ['dash', 'home', 'plan', 'trips', 'comm', 'stats', 'photos', 'timeline', 'chat', 'notes'];
// 로그인한 모임처럼 보이게 하고, 안드로이드에서 산 유효한 이용권까지 넣는다
const asPaidMember = page => page.evaluate(() => {
  DEMO = false; entitled = true;
  entitlement = { status: 'active', expires_at: new Date(Date.now() + 30 * 864e5).toISOString() };
});

describe('iOS 앱 화면', () => {
  let app, page;
  before(async () => { app = await openApp({ ios: true }); page = app.page; });
  after(async () => { await app.close(); });

  test('소개 화면은 2장이고 금지어가 없다', async () => {
    assert.equal(await page.locator('.onbDots i').count(), 2);
    await clean(page, '소개 1');
    await page.click('#onbNext'); await clean(page, '소개 2');
    assert.equal(await page.locator('#onbDemo').count(), 1);
  });

  test('로그인·가입·비밀번호 찾기에 금지어가 없다', async () => {
    await page.evaluate(() => showLogin()); await clean(page, '로그인');
    await page.evaluate(() => showForgot()); await clean(page, '비밀번호 찾기');
  });

  test('샘플의 모든 탭에 금지어가 없다', async () => {
    await enterSample(page);
    for (const t of TABS) { await goTab(page, t); await page.waitForTimeout(150); await clean(page, '탭 ' + t); }
    await goTab(page, 'plan'); await page.evaluate(() => { planView = 'check'; renderPanel(); }); await clean(page, '체크리스트');
  });

  test('샘플 가입 안내와 가입 뒤 이어하기에 금지어가 없다', async () => {
    for (const k of await page.evaluate(() => Object.keys(DEMO_COPY))) {
      await page.evaluate(k => demoGate(k), k); await clean(page, '가입 안내 ' + k); await closeDialogs(page);
    }
    const msgs = await page.evaluate(() => Object.values(RESUME).map(r => r.msg + ' ' + r.btn).join('\n'));
    assert.doesNotMatch(msgs, /맞춤|데이트 코스|이용권/);
  });

  test('커뮤니티의 남의 코스·글에 신고와 숨기기가 있고, 댓글에는 신고가 있다', async () => {
    await goTab(page, 'comm');
    await page.waitForSelector('#cmList .crCard');
    const others = await page.evaluate(() => cm.list.filter(c => !c.mine).length);
    assert.ok(others > 0);
    assert.equal(await page.locator('#cmList [data-a="rep"]').count(), others);
    assert.equal(await page.locator('#cmList [data-a="blk"]').count(), others);
    await page.locator('#cmList [data-a="cmt"]').first().click();
    await page.waitForSelector('.cmtRow');
    assert.ok(await page.locator('.cmtRow [data-rr]').count() > 0);
    await clean(page, '커뮤니티 댓글');
  });

  test('커뮤니티 코스를 지도에서 보는 화면에 금지어가 없다', async () => {
    await goTab(page, 'comm');
    await page.waitForSelector('#cmList [data-a="map"]');
    await page.locator('#cmList [data-a="map"]').first().click();
    await page.waitForFunction(() => !!courseOnMap);
    await clean(page, '지도의 코스');
    await page.click('#tbCourse');
    assert.equal(await page.evaluate(() => tab), 'comm');   // 커뮤니티에서 지도로 갔으니 "코스 목록"은 커뮤니티로 돌아와요
    await page.evaluate(() => { courseOnMap = null; renderMap(); });
  });

  test('아래 탭 이름은 "계획"이고, 코스·취향으로 가면 가고 싶은 곳이 보인다', async () => {
    assert.equal((await page.locator('.tabs button[data-t="plan"] span').innerText()).trim(), '계획');
    for (const t of ['course', 'taste']) {
      await goTab(page, t);
      assert.deepEqual(await page.evaluate(() => [tab, planView]), ['plan', 'wish']);
      assert.equal(await page.locator('#panel [data-seg="course"]').count(), 0);
      assert.equal(await page.locator('#panel [data-seg="wish"].on').count(), 1);
    }
  });

  test('계획 탭에서 커뮤니티로 갔다가 돌아올 수 있다', async () => {
    await goTab(page, 'plan');
    await page.click('#panel [data-go="comm"]');
    assert.equal(await page.evaluate(() => tab), 'comm');
    assert.match(await page.locator('#cmBack').innerText(), /계획/);
    await page.click('#cmBack');
    assert.deepEqual(await page.evaluate(() => [tab, planView]), ['plan', 'wish']);
  });

  test('유효한 이용권이 있어도 유료 화면이 어디에도 없다', async () => {
    await asPaidMember(page);
    for (const t of TABS) {
      await goTab(page, t); await page.waitForTimeout(150); await clean(page, '이용권 모임 ' + t);
      assert.equal(await page.locator('.passRow, .crown, [data-extend], .crSample').count(), 0);
    }
    await goTab(page, 'dash');
    assert.equal(await page.locator('#panel [data-go="course"]').count(), 0);
    assert.ok(await page.locator('#panel [data-start="photo"]').count() >= 1);
  });

  test('더보기·추가 시트·설정·공유·백업에 금지어가 없고 연락처가 보인다', async () => {
    await asPaidMember(page);
    await goTab(page, 'dash');
    await page.evaluate(() => openMore()); await clean(page, '더보기');
    assert.equal(await page.locator('#moreBody [data-k="pass"], #moreBody [data-k="taste"]').count(), 0);
    await closeDialogs(page);
    await page.evaluate(() => openAddSheet()); await clean(page, '추가 시트');
    assert.equal(await page.locator('#addSheet [data-add="course"]').count(), 0);
    await closeDialogs(page);
    await page.evaluate(() => openSettings());
    await page.evaluate(() => document.querySelectorAll('#settingsBody details').forEach(d => { d.open = true; }));
    await clean(page, '설정');
    assert.match(await page.locator('#settingsBody').innerText(), /taein\.biz@gmail\.com/);
    await closeDialogs(page);
    await page.evaluate(() => openShare({})); await page.waitForSelector('#share[open]'); await clean(page, '지도 이미지');
    await closeDialogs(page);
    await page.evaluate(() => openBackup()); await page.waitForTimeout(400); await clean(page, '백업');
    await closeDialogs(page);
  });

  test('사업자 정보에 결제 안내가 없다', async () => {
    await page.evaluate(() => { BIZ = BIZ || { name: '태인컴퍼니', ceo: '이인설', email: 'taein.biz@gmail.com' }; openBiz(); });
    await clean(page, '사업자 정보'); await closeDialogs(page);
  });

  test('유료 창을 직접 불러도 열리지 않는다', async () => {
    await asPaidMember(page);
    await page.evaluate(async () => { await openPaywall(); openPass(); buyStageReport(); });
    assert.deepEqual(await page.evaluate(() => ['#pay', '#badge', '#ask'].map(s => document.querySelector(s).open)), [false, false, false]);
  });

  test('loadPlans 는 이용권을 서버에 묻지 않는다', async () => {
    const asked = await page.evaluate(async () => {
      const seen = [], chain = { select() { return this; }, eq() { return this; }, order() { return this; }, then(r) { return r({ data: [{ status: 'active', expires_at: '2999-01-01' }], error: null }); } };
      Object.defineProperty(sb, 'from', { value: t => { seen.push(t); return chain; }, configurable: true });
      couple = couple || { id: 'x' };
      await loadPlans();
      return { seen, entitled, entitlement };
    });
    assert.deepEqual(asked, { seen: [], entitled: false, entitlement: null });
  });

  test('처리되지 않은 화면 오류가 없다', () => { assert.deepEqual(app.errors, []); });
});

describe('웹은 그대로', () => {
  let app, page;
  before(async () => { app = await openApp({ ios: false }); page = app.page; });
  after(async () => { await app.close(); });

  test('소개 3장, 코스 탭, 맞춤 코스, 이용권 메뉴, 이용권 창이 있다', async () => {
    assert.equal(await page.locator('.onbDots i').count(), 3);
    assert.equal((await page.locator('.tabs button[data-t="plan"] span').innerText()).trim(), '코스');
    await enterSample(page);
    await goTab(page, 'course');
    assert.equal(await page.evaluate(() => tab), 'course');
    assert.equal(await page.locator('#panel [data-seg="course"]').count(), 1);
    assert.equal(await page.locator('#crGo').count(), 1);
    await page.evaluate(() => openMore());
    assert.equal(await page.locator('#moreBody [data-k="pass"]').count(), 1);
    await closeDialogs(page);
    await page.evaluate(async () => { DEMO = false; await openPaywall(); });
    assert.equal(await page.evaluate(() => document.querySelector('#pay').open), true);
    assert.match(await page.locator('#payBody').innerText(), /이용권/);
  });
});
