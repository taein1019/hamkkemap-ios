import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { openApp, enterSample, ROOT } from './ui-helpers.mjs';
import { buildWww } from '../scripts/build-www.mjs';

const WWW = fileURLToPath(new URL('../www', import.meta.url));
const GPS_PHOTO = join(ROOT, 'Hamkkehaljido_GPS_Photos', 'Busan', '01_Busan_GPS.jpg');
const named = requests => requests.filter(u => u.includes('nominatim.openstreetmap.org'));
// 기기 안의 방법이 이름을 못 찾는 상황 (그래야 바깥 조회가 필요해져요)
const noLocalName = page => page.evaluate(() => { window.nearbyLandmark = async () => ''; window.neighborhoodName = async () => ''; try { localStorage.removeItem('geoConsent'); } catch (e) { /* 무시 */ } });

before(async () => { await buildWww(); });

test('답하기 전과 거절 후에는 좌표를 밖으로 보내지 않는다', async () => {
  const app = await openApp({ ios: true });
  try {
    await noLocalName(app.page);
    await app.page.evaluate(() => placeName(35.1501, 129.1101));
    await app.page.evaluate(async () => { localStorage.setItem('geoConsent', 'no'); await placeName(35.1601, 129.1201); });
    assert.equal(named(app.requests).length, 0);
  } finally { await app.close(); }
});

test('거절 중에 빈 이름을 저장해 두지 않아서, 동의하면 같은 좌표를 다시 조회한다', async () => {
  const app = await openApp({ ios: true });
  try {
    await noLocalName(app.page);
    await app.page.evaluate(async () => { localStorage.setItem('geoConsent', 'no'); await placeName(35.1501, 129.1101); localStorage.setItem('geoConsent', 'yes'); await placeName(35.1501, 129.1101); });
    assert.equal(named(app.requests).length, 1);
  } finally { await app.close(); }
});

test('웹은 묻지 않고 지금처럼 조회한다', async () => {
  const app = await openApp({ ios: false });
  try {
    await noLocalName(app.page);
    await app.page.evaluate(() => placeName(35.1501, 129.1101));
    assert.equal(named(app.requests).length, 1);
  } finally { await app.close(); }
});

async function uploadOne(answer) {
  const app = await openApp({ ios: true, dir: WWW });
  try { await driveUpload(app, answer); return app; } catch (e) { await app.close(); throw e; }   // 실패해도 브라우저를 닫아야 시험이 끝나요
}
async function driveUpload(app, answer) {
  await enterSample(app.page);
  await noLocalName(app.page);
  await app.page.evaluate(() => {   // 로그인한 모임처럼: 저장은 서버 대신 기록만
    DEMO = false; window.__saved = [];
    DB.put = async (s, v) => { window.__saved.push([s, v.lat != null]); };
    DB.setPlace = async () => {};
    window.reload = async () => {};
  });
  await app.page.evaluate(() => { const i = document.querySelector('#file'); i.onchange = e => handleFiles(e.target.files); });
  await app.page.setInputFiles('#file', GPS_PHOTO);
  await app.page.waitForFunction(() => { const b = document.querySelector('#uGo'); return b && !b.disabled; }, null, { timeout: 20000 });
  assert.equal(await app.page.evaluate(() => document.querySelector('#ask').open), false, '고르기만 했을 때는 묻지 않아요');
  await app.page.click('#uGo');
  await app.page.waitForSelector('#ask[open]');
  const msg = await app.page.locator('#askMsg').innerText();
  assert.match(msg, /촬영 위치 좌표를 OpenStreetMap에 보내요/);
  assert.equal(await app.page.evaluate(() => window.__saved.length), 0, '답하기 전에는 올리지 않아요');
  await app.page.click(answer === 'yes' ? '#askYes' : '#askNo');
  await app.page.waitForFunction(() => window.__saved.some(x => x[0] === 'photos'), null, { timeout: 20000 });
  await app.page.waitForTimeout(1500);
}

test('거절해도 사진은 올라가고 좌표 조회는 0건', async () => {
  const app = await uploadOne('no');
  try {
    assert.equal(await app.page.evaluate(() => localStorage.getItem('geoConsent') ?? geoConsent()), 'no');
    assert.deepEqual(await app.page.evaluate(() => window.__saved.filter(x => x[0] === 'photos')), [['photos', true]]);
    assert.equal(named(app.requests).length, 0);
  } finally { await app.close(); }
});

test('동의하면 올리고 장소 이름을 조회한다', async () => {
  const app = await uploadOne('yes');
  try { assert.ok(named(app.requests).length >= 1); } finally { await app.close(); }
});

test('설정에서 동의를 바꿀 수 있고, 웹 설정에는 이 항목이 없다', async () => {
  for (const ios of [true, false]) {
    const app = await openApp({ ios });
    try {
      await enterSample(app.page);
      await app.page.evaluate(() => { DEMO = false; openSettings(); document.querySelectorAll('#settingsBody details').forEach(d => { d.open = true; }); });
      assert.equal(await app.page.locator('#sGeo').count(), ios ? 1 : 0);
      if (!ios) continue;
      await app.page.evaluate(() => document.querySelector('#sGeo').click());   // 설정은 쪽 나눔이라 안 보이는 쪽에 있을 수 있어요
      assert.equal(await app.page.evaluate(() => geoConsent()), 'yes');
      await app.page.evaluate(() => document.querySelector('#sGeo').click());
      assert.equal(await app.page.evaluate(() => geoConsent()), 'no');
    } finally { await app.close(); }
  }
});

test('iOS 1.1: 코스를 지도에 보여 줄 때는 코스 장소의 좌표만 경로 서비스에 보낸다 (사진 좌표 동의와 별개)', async () => {
  const app = await openApp({ ios: true });
  try {
    await enterSample(app.page);
    await app.page.evaluate(async () => { await showCourseOnMap({ r: { name: '부산' }, places: [{ name: 'a', lat: 35.1, lon: 129.0 }, { name: 'b', lat: 35.2, lon: 129.1 }], stops: [{}, {}] }); });
    assert.deepEqual(app.requests.filter(u => u.includes('project-osrm')), ['https://router.project-osrm.org/route/v1/driving/129,35.1;129.1,35.2?overview=full&geometries=geojson']);
  } finally { await app.close(); }
});
