// 개편 5단계: D-day 전체 화면 (헤더의 D-day 칩을 누르면 열려요)
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

const openDday = async page => { await page.evaluate(() => { filterTrip = ''; tab = 'home'; renderPanel(); }); await page.click('#dday'); await page.waitForSelector('#panel .ddHero'); };
const setAnnivForMilestone = (page, tripName, offsetDays, n = 100) => page.evaluate(([name, off, n]) => {   // n일 기념일이 (여행 첫날 + off일)이 되도록 사귄 날을 옮긴다
  const t = trips.find(x => x.name.includes(name)), ps = tripPhotos(t.id), d = new Date(ps[0].takenAt); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + off - (n - 1));
  cfg.anniv = ymd(d); couple.anniv = cfg.anniv; renderHeader(); renderPanel();
}, [tripName, offsetDays, n]);

describe('개편 5단계: D-day', () => {
  let app, page;
  before(async () => { app = await openApp({}); page = app.page; await enterSample(page); await page.waitForTimeout(800); });
  after(async () => { await app.close(); });

  test('D-day 칩을 누르면 큰 숫자와 시작한 날이 있는 전체 화면이 열린다', async () => {
    await openDday(page);
    assert.equal(await page.evaluate(() => tab), 'dday');
    const chip = (await page.locator('#dday').innerText()).match(/D[+-]\d+/)[0];
    assert.equal((await page.locator('#panel .ddBig').innerText()).trim(), chip);
    assert.match(await page.locator('#panel .ddSince').innerText(), /\d{4}년 \d{1,2}월 \d{1,2}일부터/);
    assert.ok(await page.locator('#ddChange').isVisible());
  });

  test('다가오는 날: 날짜·요일·남은 날이 있고 100일 단위가 들어 있다', async () => {
    const rows = await page.$$eval('#panel .ddUp', rs => rs.map(r => r.innerText.replace(/\s+/g, ' ').trim()));
    assert.ok(rows.length >= 2 && rows.length <= 5, rows.join(' | '));
    for (const r of rows) { assert.match(r, /\d{4}\.\d{2}\.\d{2} \([일월화수목금토]\)/, r); assert.match(r, /D-\d+|오늘/, r); }
    assert.ok(rows.some(r => /\d+00일/.test(r)), rows.join(' | '));
  });

  test('지난 기념일에 그날(±7일)의 여행이 연결된다', async () => {
    await setAnnivForMilestone(page, '부산', 3);   // 100일 기념일 = 부산 여행 3일 뒤
    await page.evaluate(() => { tab = 'dday'; renderPanel(); });
    const row = page.locator('#panel .ddPast', { hasText: '100일' });
    assert.equal(await row.count(), 1);
    assert.match(await row.innerText(), /부산 1박 2일/);
    await row.locator('.ddTrip').first().click();
    assert.equal(await page.evaluate(() => tab), 'trips');
    assert.ok(await page.evaluate(() => !!filterTrip));
    await page.evaluate(() => { filterTrip = ''; tab = 'dday'; renderPanel(); });
  });

  test('연결할 여행이 없는 지난 기념일에는 여행 줄이 없다', async () => {
    await setAnnivForMilestone(page, '부산', 60);   // 기념일이 여행에서 60일 떨어져 있다
    await page.evaluate(() => { tab = 'dday'; renderPanel(); });
    const t = await page.locator('#panel').innerText();
    assert.equal(await page.locator('#panel .ddTrip').count(), 0, t);
  });

  test('지난 기념일이 하나도 없으면 그 칸 자체가 없다', async () => {
    await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - 2); cfg.anniv = ymd(d); couple.anniv = cfg.anniv; renderHeader(); tab = 'dday'; renderPanel(); });
    assert.equal(await page.locator('#panel .ddPast').count(), 0);
    assert.equal(await page.locator('#panel .ddPastHd').count(), 0);
  });

  test('알림 토글은 켜져 있고 끄면 이 기기에 기억된다', async () => {
    assert.equal(await page.$eval('#ddRemind', c => c.checked), true);
    assert.equal(await page.$eval('#ddRemind', c => c.getAttribute('role')), 'switch');
    assert.match(await page.locator('#panel').innerText(), /앱을 열면/);
    await page.click('#ddRemind');
    assert.equal(await page.evaluate(() => localStorage.getItem('annivRemind:' + couple.id)), '0');
    await page.click('#ddRemind');
    assert.notEqual(await page.evaluate(() => localStorage.getItem('annivRemind:' + couple.id)), '0');
  });

  test('하루 전에는 지도 시트에 "내일은 100일이에요" 알림이 뜨고, 끄거나 닫으면 안 뜬다', async () => {
    await setAnnivForMilestone(page, '부산', 1 - 0);   // 아래에서 내일로 맞춘다
    await page.evaluate(() => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + 1 - 99); cfg.anniv = ymd(d); couple.anniv = cfg.anniv; localStorage.removeItem('annivRemind:' + couple.id); Object.keys(localStorage).filter(k => k.startsWith('annivSeen:')).forEach(k => localStorage.removeItem(k)); tab = 'home'; mapSel = null; renderPanel(); });
    await page.click('#msHandle');
    assert.match(await page.locator('#mapSheet .msRemind').innerText(), /내일은 .*100일/);
    await page.click('#mapSheet .msRemindX');
    assert.equal(await page.locator('#mapSheet .msRemind').count(), 0);
    await page.evaluate(() => { Object.keys(localStorage).filter(k => k.startsWith('annivSeen:')).forEach(k => localStorage.removeItem(k)); localStorage.setItem('annivRemind:' + couple.id, '0'); tab = 'home'; renderPanel(); });
    assert.equal(await page.locator('#mapSheet .msRemind').count(), 0);
    await page.evaluate(() => { localStorage.removeItem('annivRemind:' + couple.id); });
  });

  test('시작한 날 바꾸기: 날짜를 고르면 저장되고 숫자가 바뀐다', async () => {
    await page.evaluate(() => { const d = new Date(); d.setDate(d.getDate() - 49); cfg.anniv = ymd(d); couple.anniv = cfg.anniv; renderHeader(); tab = 'dday'; renderPanel(); });
    assert.equal((await page.locator('#panel .ddBig').innerText()).trim(), 'D+50');
    await page.evaluate(() => { DEMO = false; window.__upd = null; Object.defineProperty(sb, 'from', { value: t => ({ update: p => ({ eq: async () => { window.__upd = [t, p]; return { error: null }; } }) }), configurable: true }); });
    await page.click('#ddChange');
    await page.waitForSelector('#grp[open] #ddDate');
    const d = await page.evaluate(() => { const x = new Date(); x.setDate(x.getDate() - 9); return ymd(x); });
    await page.fill('#ddDate', d);
    await page.click('#ddSave');
    await page.waitForFunction(() => !!window.__upd);
    assert.deepEqual(await page.evaluate(() => window.__upd), ['couples', { anniv: d }]);
    await page.waitForFunction(() => document.querySelector('#panel .ddBig').innerText.trim() === 'D+10');
    await page.evaluate(() => { DEMO = true; });
  });

  test('상대가 연결 전이면 한 사람 이름만 보인다', async () => {
    const who = await page.evaluate(() => { const keep = members; members = members.slice(0, 1); tab = 'dday'; renderPanel(); const t = document.querySelector('#panel .ddWho').innerText; members = keep; return t; });
    assert.match(who, /님/);
    assert.ok(!who.includes('·'), who);
  });

  test('기념일을 아직 안 정했으면 정하기 안내가 나온다', async () => {
    await page.evaluate(() => { cfg.anniv = ''; couple.anniv = ''; renderHeader(); tab = 'dday'; renderPanel(); });
    assert.match(await page.locator('#panel').innerText(), /시작한 날을 정해/);
    assert.equal(await page.locator('#panel .ddBig').count(), 0);
    assert.ok(await page.locator('#ddChange').isVisible());
  });

  test('달력 보기와 돌아가기가 된다', async () => {
    await page.click('#ddCal'); await page.waitForSelector('#cal[open]');
    await page.evaluate(() => document.querySelector('#cal').close());
    await page.click('#ddBack');
    assert.equal(await page.evaluate(() => tab), 'home');
  });

  test('오류가 없다', async () => { assert.deepEqual(app.errors, []); });
});
