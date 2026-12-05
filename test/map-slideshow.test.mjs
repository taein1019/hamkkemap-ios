// 지도 지역 사진 슬라이드쇼(2026-12-06): 5초, 한 번에 한 칸
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

// 샘플 사진 몇 장을 서로 다른 두 지역에 3장씩 모아요 (시간을 벌려 '비슷한 사진'으로 묶이지 않게)
const gather = page => page.evaluate(() => {
  const spots = [[35.1558, 129.1290], [37.5665, 126.9780]];
  photos.splice(6);
  photos.forEach((p, i) => { const s = spots[i < 3 ? 0 : 1]; p.lat = s[0]; p.lon = s[1]; p.takenAt = Date.UTC(2026, 0, 1 + i * 3); p.tripId = ''; });
  mode = 'paint'; drill = { sido: null, gu: null, view: 'sido' }; layouts = []; renderMap(); fitDrill(false);
});
// 사진이 채워진 칸마다: 지금 겹쳐 있는 사진 조각 수와 맨 위 사진 주소
const tiles = page => page.$$eval('#map defs pattern[id^="pat"]', ps => ps.filter(p => p.id !== 'patHover').map(p => ({ id: p.id, n: p.querySelectorAll(':scope > g > svg').length, href: [...p.querySelectorAll('image')].pop().getAttribute('href') })).sort((a, b) => a.id.localeCompare(b.id)));

describe('지도 사진 슬라이드쇼 (375px)', () => {
  let app, page;
  before(async () => {
    app = await openApp({ viewport: { width: 375, height: 740 } }); page = app.page;
    await enterSample(page); await gather(page);
  });
  after(async () => { await app.close(); });

  test('사진이 여러 장인 칸은 한 장만 가득 보인다', async () => {
    const t = await tiles(page);
    assert.equal(t.length, 2);
    assert.deepEqual(t.map(x => x.n), [1, 1]);
  });

  test('시간이 지나면 한 번에 한 칸만 다음 사진으로 바뀌고, 겹친 사진은 정리된다', async () => {
    await gather(page);
    const a = await tiles(page);
    await page.waitForFunction(h => [...document.querySelectorAll('#map defs pattern[id^="pat"] image')].map(i => i.getAttribute('href')).some(x => !h.includes(x)), a.map(x => x.href), { timeout: 9000 });
    await page.waitForTimeout(1400);   // 겹치며 바뀌는 시간이 끝난 뒤
    const b = await tiles(page);
    assert.equal(b.filter((x, i) => x.href !== a[i].href).length, 1);
    assert.deepEqual(b.map(x => x.n), [1, 1]);
  });

  test('간격: 칸이 적으면 5초를 나눠 쓰고, 많아도 1.65초보다 빨라지지 않는다', async () => {
    assert.deepEqual(await page.evaluate(() => [slideDelay(1), slideDelay(2), slideDelay(3), slideDelay(20)]), [5000, 2500, 1667, 1650]);
  });

  test('위치를 고르는 중이거나 창이 열려 있으면 쉰다', async () => {
    const r = await page.evaluate(() => {
      const a = slideCanRun(); const d = document.createElement('dialog'); document.body.append(d); d.showModal(); const b = slideCanRun(); d.close(); d.remove();
      placing = { queue: [], onClick: null }; const c = slideCanRun(); placing = null; return [a, b, c];
    });
    assert.deepEqual(r, [true, false, false]);
  });

  test('연하기를 올린 채로 넘겨도 연한 상태가 유지된다', async () => {
    await gather(page);
    await page.evaluate(() => { setPhotoFade(40); slideStep(); });
    await page.waitForTimeout(1700);
    assert.deepEqual(await page.$$eval('#map defs pattern[id^="pat"] > g', gs => gs.map(g => g.getAttribute('opacity'))), ['0.6', '0.6']);
    await page.evaluate(() => setPhotoFade(0));
  });

  test('표시 메뉴에서 끄면 여러 장이 한 번에 보이고, 기억한다', async () => {
    await gather(page);
    await page.click('.zlbtn');
    const row = page.locator('.zlmenu [data-l="slide"]');
    assert.match(await row.innerText(), /사진 넘겨 보기/);
    assert.equal(await row.getAttribute('aria-checked'), 'true');
    await row.click();
    assert.ok((await tiles(page)).every(x => x.n > 1));
    assert.equal(await page.evaluate(() => localStorage.getItem('slideshow')), '0');
    await page.click('.zlbtn'); await page.click('.zlmenu [data-l="slide"]');
    assert.deepEqual((await tiles(page)).map(x => x.n), [1, 1]);
  });

  test('동작 줄이기를 켠 기기에서는 지금처럼 모자이크', async () => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await gather(page);
    assert.ok((await tiles(page)).every(x => x.n > 1));
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    assert.deepEqual(app.errors, []);
  });
});
