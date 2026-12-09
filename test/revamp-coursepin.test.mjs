// 코스를 큰 지도에서 볼 때: 번호를 누르면 장소 이름과 그 근처 추천 식당·카페가 뜨고, 누르면 네이버 지도로 간다
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { openApp, enterSample, ROOT } from './ui-helpers.mjs';
import { makeIosLegal } from '../scripts/make-ios-legal.mjs';

const LEAFLET = 'C:/Users/HOME/OneDrive/바탕 화면/함께일지도/ios-app/www/vendor/leaflet.css';

describe('코스 지도의 번호 누르기', () => {
  let app, page, info;
  before(async () => {
    app = await openApp({}); page = app.page;
    await page.context().route(new RegExp('leaflet[^/]*\\.css'), r => r.fulfill({ path: LEAFLET, contentType: 'text/css' }));
    await page.reload(); await page.waitForFunction(() => { const g = document.getElementById('gate'); return g && !g.hidden && g.textContent.trim().length > 0; });
    await enterSample(page); await page.waitForTimeout(800);
    await page.evaluate(() => { tab = 'course'; renderPanel(); });
    await page.waitForSelector('#panel .crCard .crMap .crPin', { timeout: 30000 });
    info = await page.evaluate(() => {
      const c = crRes.list[0], d = c.days[0], pts = coursePoints(c);
      return { n: pts.length, names: pts.map(p => p.name), cafes: d.cafe.slice(0, 3).map(x => x.n), cafeAt: pts.findIndex(p => p.name === d.cafeAt.name) + 1, lunch: d.lunch.slice(0, 3).map(x => x.n), lunchAt: pts.findIndex(p => p.name === d.lunchAt.name) + 1 };
    });
    await page.click('#panel [data-mn]'); await page.click('#panel .crMenu [data-a="map"]');
    await page.waitForFunction(() => tab === 'home' && !!courseOnMap);
    await page.waitForTimeout(800);
  });
  after(async () => { await app.close(); });

  const openPin = async n => {
    await page.evaluate(() => map.closePopup()); await page.waitForTimeout(400);
    await page.evaluate(n => { const m = []; routeLayer.eachLayer(l => { if (l.getPopup && l.getPopup()) m.push(l); }); m[n - 1].openPopup(); }, n);
    await page.waitForSelector('.leaflet-popup .cpPop');
    return page.$$eval('.leaflet-popup .cpPop a', as => as.map(a => ({ text: a.innerText.replace(/\s+/g, ' ').trim(), href: a.href, target: a.target, rel: a.rel, h: Math.round(a.getBoundingClientRect().height) })));
  };

  test('마지막 번호(카페를 추천한 곳)를 누르면 장소 이름과 추천 카페가 뜬다', async () => {
    const links = await openPin(info.cafeAt);
    assert.ok(links[0].text.startsWith(info.names[info.cafeAt - 1]), links[0].text);
    for (const cafe of info.cafes) assert.ok(links.some(l => l.text.startsWith(cafe)), cafe + ' 가 없어요: ' + links.map(l => l.text).join(' | '));
    assert.match(await page.locator('.leaflet-popup .cpPop').last().innerText(), /추천 카페/);
  });

  test('이름을 누르면 네이버 지도로 새 창에서 열리고 누르기 편한 크기다', async () => {
    const links = await openPin(info.cafeAt);
    for (const l of links) {
      assert.match(l.href, /^https:\/\/map\.naver\.com\/p\/search\//, l.href);
      assert.equal(l.target, '_blank'); assert.match(l.rel, /noopener/);
      assert.ok(l.h >= 40, `${l.text} 높이 ${l.h}`);
    }
    assert.ok(decodeURIComponent(links.find(l => l.text.startsWith(info.cafes[0])).href).includes(info.cafes[0]));
  });

  test('점심 식당을 추천한 번호에는 추천 식당이 뜬다', async () => {
    const links = await openPin(info.lunchAt);
    assert.match(await page.locator('.leaflet-popup .cpPop').last().innerText(), /추천 식당/);
    assert.ok(links.some(l => l.text.startsWith(info.lunch[0])));
  });

  test('번호 옆에 장소 이름표가 있고, 이름표를 눌러도 같은 목록이 열린다', async () => {
    await page.evaluate(() => map.closePopup()); await page.waitForTimeout(300);
    const tags = await page.locator('.cpMark .cpTag').allInnerTexts();
    assert.deepEqual(tags, info.names);
    await page.locator('.cpMark .cpTag').first().click();
    await page.waitForSelector('.leaflet-popup .cpPop');
    assert.ok((await page.locator('.leaflet-popup .cpPop').last().innerText()).includes(info.names[0]));
  });

  test('번호는 손가락으로 누르면 열리고 눌리는 크기가 44px 이다', async () => {
    await page.evaluate(() => map.closePopup()); await page.waitForTimeout(500);
    const pins = page.locator('.leaflet-marker-icon.cpMark');
    assert.equal(await pins.count(), info.n);
    const box = await pins.first().boundingBox();
    assert.ok(box.width >= 44 && box.height >= 44, `${box.width}x${box.height}`);
    await pins.last().click();
    await page.waitForSelector('.leaflet-popup .cpPop');
    assert.deepEqual(app.errors, []);
  });

  test('번호는 사진 핀에 가려지지 않고, 사진 버튼은 코스 안내 칸의 버튼을 덮지 않는다', async () => {
    await page.evaluate(() => { map.closePopup(); drawCourse(true); const p = courseOnMap.pts[1]; /* 앞 시험에서 움직인 지도를 코스에 다시 맞춘다 */ L.marker([p.lat, p.lon], { icon: L.divIcon({ className: 'fakePhoto', html: '<div style="width:44px;height:44px;border-radius:50%;background:#fff"></div>', iconSize: [44, 44], iconAnchor: [22, 22] }) }).addTo(layer); });
    await page.waitForTimeout(500);
    const hit = await page.evaluate(() => [...document.querySelectorAll('.cpMark .stopnum')].map(s => { const r = s.getBoundingClientRect(), e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!(e && e.closest('.cpMark')); }));
    assert.ok(hit.every(Boolean), hit.join());
    assert.equal(await page.locator('#tripBar').isVisible(), true);
    assert.equal(await page.locator('#fab').isVisible(), false);
    await page.click('#tbX');
    assert.equal(await page.locator('#fab').isVisible(), true);
    await page.evaluate(() => { tab = 'course'; renderPanel(); });
    await page.waitForSelector('#panel .crActs'); await page.click('#panel [data-mn]'); await page.click('#panel .crMenu [data-a="map"]'); await page.waitForTimeout(600);
  });

  test('저장했거나 남이 올린 코스처럼 추천이 없으면 장소 이름만 뜬다', async () => {
    await page.evaluate(() => { map.closePopup(); showCourseOnMap({ r: { name: '시험' }, stops: [{ name: '가' }, { name: '나' }], places: [{ name: '가', lat: 35.1, lon: 129.0 }, { name: '나', lat: 35.12, lon: 129.02 }], plan: null }); });
    await page.waitForTimeout(600);
    const links = await openPin(2);
    assert.equal(links.length, 1); assert.ok(links[0].text.startsWith('나'));
  });
});

test('방침의 네이버 지도 설명에 코스 지도가 들어 있다', async () => {
  const src = await readFile(join(ROOT, 'privacy.html'), 'utf8');
  for (const h of [src.replace(/<!--[\s\S]*?-->/g, ''), makeIosLegal(src)]) assert.match(h.match(/<tr><td>네이버 지도·검색[\s\S]*?<\/tr>/)[0], /코스 지도/);
});
