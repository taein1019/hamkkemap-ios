// 코스 추천 결과에 그 장소들이 지도에 번호로 뜬다 (코스 카드마다 작은 지도)
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { openApp, enterSample, ROOT } from './ui-helpers.mjs';
import { makeIosLegal } from '../scripts/make-ios-legal.mjs';

const LEAFLET = 'C:/Users/HOME/OneDrive/바탕 화면/함께일지도/ios-app/www/vendor/leaflet.css';

describe('코스 결과 지도', () => {
  let app, page;
  before(async () => {
    app = await openApp({}); page = app.page;
    await page.context().route(new RegExp('leaflet[^/]*\\.css'), r => r.fulfill({ path: LEAFLET, contentType: 'text/css' }));
    await page.reload(); await page.waitForFunction(() => { const g = document.getElementById('gate'); return g && !g.hidden && g.textContent.trim().length > 0; });
    await enterSample(page); await page.waitForTimeout(800);
    await page.evaluate(() => { tab = 'course'; renderPanel(); });
    await page.waitForSelector('#panel .crCard .crMap .crPin', { timeout: 30000 });
  });
  after(async () => { await app.close(); });

  test('코스 카드마다 지도가 있고 핀 번호가 목록의 장소와 같다', async () => {
    const cards = await page.$$eval('#panel .crCard', cs => cs.map(c => ({
      maps: c.querySelectorAll('.crMap').length,
      pins: [...c.querySelectorAll('.crMap .crPin')].map(p => p.textContent.trim()).sort((a, b) => a - b),
      stops: [...c.querySelectorAll('.crStop .crI')].map(e => e.textContent.trim()),
      label: c.querySelector('.crMap').getAttribute('aria-label'),
      first: c.querySelector('.crStop b').textContent
    })));
    assert.ok(cards.length >= 1);
    for (const c of cards) {
      assert.equal(c.maps, 1);
      assert.deepEqual(c.pins, c.stops);
      assert.ok(c.label.includes(c.first), c.label);
    }
  });

  test('장소를 잇는 선이 있고 지도 높이가 보기 좋은 크기다', async () => {
    assert.ok(await page.locator('#panel .crMap path.leaflet-interactive, #panel .crMap .leaflet-overlay-pane path').count() >= 1);
    const box = await page.locator('#panel .crMap').first().boundingBox();
    assert.ok(box.height >= 150 && box.height <= 260, String(box.height));
  });

  test('다시 그려도 지도가 겹쳐 쌓이지 않는다', async () => {
    await page.evaluate(() => { renderPanel(); renderPanel(); });
    await page.waitForTimeout(300);
    const [maps, cards] = await page.evaluate(() => [document.querySelectorAll('#panel .crMap.leaflet-container').length, document.querySelectorAll('#panel .crCard').length]);
    assert.equal(maps, cards);
  });

  test('작은 지도를 누르면 큰 지도에 코스가 표시된다', async () => {
    await page.locator('#panel .crMap').first().click({ position: { x: 20, y: 20 } });
    await page.waitForFunction(() => tab === 'home' && !!courseOnMap);
    assert.deepEqual(app.errors, []);
  });
});

test('방침의 지도 그림 업체 설명에 코스 지도가 들어 있다', async () => {
  const src = await readFile(join(ROOT, 'privacy.html'), 'utf8');
  for (const h of [src.replace(/<!--[\s\S]*?-->/g, ''), makeIosLegal(src)]) {
    const row = h.match(/<tr><td>OpenStreetMap 타일[\s\S]*?<\/tr>/)[0];
    assert.match(row, /실제 지도/); assert.match(row, /코스 지도/);
  }
});
