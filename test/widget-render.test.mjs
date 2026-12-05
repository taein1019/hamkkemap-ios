// 홈 화면 위젯에 넣을 지도 그림 (설계 docs/superpowers/specs/2026-12-06-home-widget-design.md)
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

const SEOUL = [37.5665, 126.978], BUSAN = [35.1796, 129.0756];

describe('위젯 지도 그림', () => {
  let app, page;
  before(async () => {
    app = await openApp({ ios: true }); page = app.page; await enterSample(page);
    await page.evaluate(() => {
      let n = 0;
      // 한 가지 색 사진을 그 자리에 둬요 (얼굴 자리는 정해 둬서 자동 인식을 기다리지 않게)
      window.__set = list => {
        photos = list.map(([lat, lon, color, bad], i) => {
          const c = document.createElement('canvas'); c.width = 200; c.height = 150; const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, 200, 150);
          const url = bad ? 'http://127.0.0.1:1/none.jpg' : c.toDataURL('image/png'), id = 'wg' + (++n);
          focusStore().d[id] = [0.5, 0.5, 0.2, 0.2];
          return { id, lat, lon, takenAt: 1000 + i, author: 0, tripId: '', urls: { thumb: url, blob: url } };
        });
        layouts = []; filterTrip = ''; drill.view = 'sido';
      };
      window.__read = async blob => {
        const img = await decodeImage(blob), c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        const g = c.getContext('2d'); g.drawImage(img, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height).data; let red = 0, blue = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i] > 200 && d[i + 1] < 60 && d[i + 2] < 60) red++; if (d[i] < 60 && d[i + 1] < 60 && d[i + 2] > 200) blue++; }
        return { w: img.width, h: img.height, red, blue, corner: [...d.slice(0, 3)] };
      };
    });
  });
  after(async () => { await app.close(); });
  beforeEach(async () => { await page.evaluate(() => { if (SCOPE !== 'nation') buildRegions('nation'); }); });

  test('fitRect: 가로로 긴 사진은 얼굴을 가운데 두고 칸을 덮는다', async () => {
    assert.deepEqual(await page.evaluate(() => fitRect({ x0: 0, y0: 0, x1: 1, y1: 1, ax: .5, ay: .5 }, 1, 2, [.5, .5])), { left: -0.5, top: 0, w: 2, h: 1 });
  });

  test('JPEG 이고 긴 변은 1200, 바탕은 밝은 보라, 사진 있는 칸에 사진이 들어간다', async () => {
    const r = await page.evaluate(async ([s]) => { __set([[...s, '#ff0000']]); const out = await buildWidgetImages(); return { count: out.length, type: out[0].type, ...(await __read(out[0])) }; }, [SEOUL]);
    assert.equal(r.count, 1);
    assert.equal(r.type, 'image/jpeg');
    assert.equal(Math.max(r.w, r.h), 1200);
    r.corner.forEach((v, i) => assert.ok(Math.abs(v - [0xe6, 0xdf, 0xff][i]) <= 4, String(r.corner)));
    assert.ok(r.red > 100, '빨간 사진이 서울 칸에 보여요: ' + r.red);
  });

  test('여러 장인 칸이 있으면 장마다 다음 사진이고 최대 6장', async () => {
    const r = await page.evaluate(async ([s, b]) => {
      __set([[...s, '#ff0000'], [...s, '#0000ff'], [...b, '#00aa00']]);
      layouts = [{ region_key: layoutKeyOf(sidoUnits().get('11')), photo_ids: photos.slice(0, 2).map(p => p.id) }];   // 순서를 정해 둬요
      const two = await buildWidgetImages(), a = await __read(two[0]), c = await __read(two[1]);
      __set([0, 1, 2, 3, 4, 5, 6, 7].map(i => [...s, `hsl(${i * 45},90%,50%)`]));
      layouts = [{ region_key: layoutKeyOf(sidoUnits().get('11')), photo_ids: photos.map(p => p.id) }];
      return { two: two.length, a, c, many: (await buildWidgetImages()).length };
    }, [SEOUL, BUSAN]);
    assert.equal(r.two, 2);
    assert.ok(r.a.red > 100 && r.a.blue === 0, JSON.stringify(r.a));
    assert.ok(r.c.blue > 100 && r.c.red === 0, JSON.stringify(r.c));
    assert.equal(r.many, 6);
  });

  test('여행 거르기를 켜도 위젯 계획은 같고, 전국 보기(시·도/시·군)는 따라간다', async () => {
    const r = await page.evaluate(([s, b]) => {
      __set([[...s, 'red'], [...b, 'blue']]);
      const key = () => JSON.stringify(widgetPlan().map(x => [x.u.code, x.list.map(p => p.id)]));
      const all = key(); filterTrip = 'nope'; const filtered = key(); filterTrip = '';
      drill.view = 'sigun'; const sigun = widgetPlan().map(x => x.u.code); drill.view = 'sido';
      return { all, filtered, sigun };
    }, [SEOUL, BUSAN]);
    assert.equal(r.filtered, r.all);
    assert.equal(r.sigun.length, 2);
    assert.ok(r.sigun.every(c => /^r\d+$/.test(c)), String(r.sigun));
  });

  test('범위가 부산이면 구·군 칸을 쓰고, 부산 밖 사진만 있으면 그림이 없다', async () => {
    const r = await page.evaluate(async ([s, b]) => {
      buildRegions('부산'); __set([[...b, 'red']]); const inside = widgetPlan().map(x => x.u.code);
      __set([[...s, 'red']]); return { inside, outside: await buildWidgetImages() };
    }, [SEOUL, BUSAN]);
    assert.equal(r.inside.length, 1);
    assert.ok(r.inside[0].startsWith('21'), r.inside[0]);
    assert.deepEqual(r.outside, []);
  });

  test('사진 하나를 못 받으면 실패로 알리고, 그만두라고 하면 null', async () => {
    const r = await page.evaluate(async ([s, b]) => {
      __set([[...s, 'red'], [...b, 'blue', true]]);
      let failed = false; try { await buildWidgetImages(); } catch (e) { failed = true; }
      __set([[...s, 'red']]);
      return { failed, stale: await buildWidgetImages(widgetPlan(), () => true) };
    }, [SEOUL, BUSAN]);
    assert.equal(r.failed, true);
    assert.equal(r.stale, null);
    assert.deepEqual(app.errors, []);
  });
});
