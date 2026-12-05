// 실제 폰 화면을 보고 받은 의견: ① 코스 조건 칸이 겹쳐 보임(아이폰 날짜 칸) ② 지도 시트는 없앰(지도 탭 시험에서 확인)
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

describe('폰 화면 의견 반영', () => {
  let app, page;
  before(async () => { app = await openApp({ viewport: { width: 320, height: 640 } }); page = app.page; await enterSample(page); await page.waitForTimeout(1200); });
  after(async () => { await app.close(); });

  test('코스 조건 칸이 서로 겹치지 않는다 (좁은 폰, 날짜 칸 포함)', async () => {
    await page.evaluate(() => { filterTrip = ''; tab = 'course'; crCondOpen = true; renderPanel(); });   // 조건 입력칸을 펼친 채로
    await page.waitForSelector('#crDate');
    const r = await page.evaluate(() => ['#crDate', '#crSido', '#crStart', '#crMode'].map(s => { const b = document.querySelector(s).getBoundingClientRect(); return [b.left, b.right, b.top, b.bottom]; }));
    const [date, sido, start, mode] = r;
    assert.ok(date[1] <= sido[0] + 0.5, `언제(${date[1]})가 어디(${sido[0]})와 겹쳐요`);
    assert.ok(start[1] <= mode[0] + 0.5, `출발 시각(${start[1]})이 이동 수단(${mode[0]})과 겹쳐요`);
    assert.ok(sido[1] <= 320 && mode[1] <= 320, '화면 밖으로 나가요');
    const css = await page.$eval('#crDate', e => { const c = getComputedStyle(e); return [c.minWidth, c.maxWidth, c.width]; });
    assert.equal(css[0], '0px'); assert.notEqual(css[1], 'none');
  });

  test('지도 오른쪽 위 숫자는 눌러지지 않는 표시라서 화살표가 없다', async () => {
    const after = await page.evaluate(() => getComputedStyle(document.getElementById('mapStat'), '::after').content);
    assert.ok(after === 'none' || after === 'normal' || after === '""', after);
    assert.ok(!/›/.test(await page.locator('#mapStat').innerText()));
  });

  test('오류가 없다', async () => { assert.deepEqual(app.errors, []); });
});
