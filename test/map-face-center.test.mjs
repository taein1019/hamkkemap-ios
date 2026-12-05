// 지도 칸의 사진 한 장은 인물이 칸 한가운데에 (2026-12-06 의견: 경북에서 얼굴이 치우치고 너무 컸어요)
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

// 경북(울릉도가 딸린 곳)에 사진 한 장을 두고, 얼굴 위치를 정해 둬요
const put = (page, face) => page.evaluate(face => {
  const u = [...sidoUnits().values()].find(u => u.name === '경북'), l = labOf(u).label;
  photos.splice(1); const p = photos[0]; Object.assign(p, { id: 'face' + (window.__n = (window.__n || 0) + 1), lat: l[1], lon: l[0], tripId: '' });   // 새 번호: 앞서 시작한 자동 얼굴 인식이 끼어들지 않게
  focusStore().d[p.id] = face;
  mode = 'paint'; drill = { sido: null, gu: null, view: 'sido' }; layouts = []; renderMap(); fitDrill(false);
}, face);
// 화면 픽셀로: 이름표 자리(칸 한가운데), 얼굴 가운데, 사진 사각형, 본토 사각형
const measure = page => page.evaluate(async () => {
  await new Promise(r => setTimeout(r, 500));
  const u = [...sidoUnits().values()].find(u => u.name === '경북'), l = labOf(u).label;
  let path; regionLayer.eachLayer(x => { if (x.feature.properties.c === u.code) path = x._path; });
  const img = [...document.querySelectorAll('#pat' + u.code + ' image')].pop(), b = path.getBBox(), n = k => +img.getAttribute(k);
  const face = focusStore().d[photos[0].id];
  const photo = { x: b.x + n('x') * b.width, y: b.y + n('y') * b.height, w: n('width') * b.width, h: n('height') * b.height };
  const pt = (lon, lat) => map.latLngToLayerPoint([lat, lon]), a = pt(u.main[0], u.main[3]), z = pt(u.main[2], u.main[1]);
  const full = pt(u.bbox[2], u.bbox[3]).x - pt(u.bbox[0], u.bbox[3]).x, q = await new Promise(r => dims(urlOf(photos[0], 'thumb'), r));
  return { anchor: pt(l[0], l[1]), face: { x: photo.x + face[0] * photo.w, y: photo.y + face[1] * photo.h }, photo, main: { x: a.x, y: a.y, w: z.x - a.x, h: z.y - a.y }, pathW: b.width, full, q };
});
const covers = (p, m) => p.x <= m.x + 1 && p.y <= m.y + 1 && p.x + p.w >= m.x + m.w - 1 && p.y + p.h >= m.y + m.h - 1;

describe('칸의 사진 한 장은 인물을 한가운데에', () => {
  let app, page;
  before(async () => { app = await openApp({ viewport: { width: 390, height: 844 } }); page = app.page; await enterSample(page); });
  after(async () => { await app.close(); });

  test('얼굴 가운데가 칸 한가운데(이름표 자리)에 오고, 사진은 본토를 다 덮는다', async () => {
    await put(page, [0.5, 0.45, 0.2, 0.25]);
    const m = await measure(page);
    assert.ok(Math.hypot(m.face.x - m.anchor.x, m.face.y - m.anchor.y) < 3, JSON.stringify(m));
    assert.ok(covers(m.photo, m.main), JSON.stringify(m));
    assert.ok(Math.abs(m.photo.w / m.photo.h - m.q) < 0.03, '사진 비율 그대로');
  });

  test('얼굴이 사진 구석에 있어도 지나치게 확대하지 않고 본토를 덮는다', async () => {
    await put(page, [0.12, 0.15, 0.08, 0.1]);
    const m = await measure(page);
    const minH = Math.max(m.main.h, m.main.w / m.q);
    assert.ok(m.photo.h <= minH * 1.36, `${m.photo.h} / ${minH}`);
    assert.ok(covers(m.photo, m.main), JSON.stringify(m));
  });

  test('확대하거나 지도를 밀어도 사진 자리의 기준(칸 전체)이 바뀌지 않는다', async () => {
    await put(page, [0.5, 0.45, 0.2, 0.25]);
    await page.evaluate(() => { const u = [...sidoUnits().values()].find(u => u.name === '경북'), l = labOf(u).label; map.setView([l[1] - 0.6, l[0] - 1.2], 9.5, { animate: false }); });
    const m = await measure(page);
    assert.ok(Math.abs(m.pathW - m.full) < 4, `${m.pathW} / ${m.full}`);
    assert.ok(Math.hypot(m.face.x - m.anchor.x, m.face.y - m.anchor.y) < 4, JSON.stringify(m));
    assert.deepEqual(app.errors, []);
  });
});
