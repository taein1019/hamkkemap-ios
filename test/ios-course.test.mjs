// 아이폰 앱 1.1: 웹과 같은 '코스 받기'를 연다. 결제·다른 플랫폼 말은 계속 없어야 한다.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { openApp, enterSample, ROOT, BANNED } from './ui-helpers.mjs';
import { makeIosLegal } from '../scripts/make-ios-legal.mjs';
import { buildWww } from '../scripts/build-www.mjs';

const visible = page => page.evaluate(() => document.body.innerText + '\n' + [...document.querySelectorAll('[aria-label],[alt],[placeholder]')]
  .filter(e => e.getClientRects().length).map(e => ['aria-label', 'alt', 'placeholder'].map(a => e.getAttribute(a) || '').join(' ')).join('\n'));
async function clean(page, where) {
  const t = await visible(page), m = t.match(BANNED);
  assert.equal(m, null, m && `${where}: "${t.slice(Math.max(0, m.index - 60), m.index + 60).replace(/\s+/g, ' ')}"`);
}
// 바깥 길찾기 서비스는 시험에서 막혀 있으니, 이동시간표는 10분씩으로 채운다
const fakeMatrix = page => page.evaluate(() => { TripPlan.getMatrix = async p => p.map((_, i) => p.map((_, j) => i === j ? 0 : 600)); });

describe('아이폰 앱의 코스 받기', () => {
  let app, page;
  before(async () => {
    app = await openApp({ ios: true, init: () => { window.__opened = []; window.IOSNative = { openExternal: async u => { window.__opened.push(u); }, shareText: async () => 'shared' }; } });
    page = app.page; await enterSample(page); await page.waitForTimeout(600); await fakeMatrix(page);
    await page.locator('.tabs button[data-t="course"]').click();
  });
  after(async () => { await app.close(); });

  test('코스 탭에 코스 받기 / 커뮤니티 전환이 있고 코스 받기가 먼저 보인다', async () => {
    assert.equal(await page.evaluate(() => tab), 'course');
    assert.deepEqual(await page.$$eval('#panel [data-cseg]', bs => bs.map(b => b.innerText.trim())), ['코스 받기', '커뮤니티']);
    assert.equal(await page.locator('#crGo').count(), 1);
    await clean(page, '코스 탭');
  });

  test('코스 결과를 펼쳐도 금지어와 구글 링크가 없고 카카오 길찾기는 있다', async () => {
    await page.waitForSelector('#panel .crActs', { timeout: 30000 });
    await page.locator('#panel .crStHd').nth(1).click();
    await page.locator('#panel [data-mn]').first().click();
    await page.waitForTimeout(300);
    assert.match(await page.locator('#panel .crCard .crHd b').first().innerText(), /하루 코스/);
    assert.equal(await page.locator('#panel a[href*="google"]').count(), 0);
    assert.ok(await page.locator('#panel .crCard a[href^="https://map.kakao.com/"]').count() > 0);
    await clean(page, '코스 결과');
  });

  test('길찾기 링크는 앱의 바깥 열기로 연다', async () => {
    await page.locator('#panel .crSt.open a[href^="https://map.kakao.com/"]').first().click();
    assert.match((await page.evaluate(() => window.__opened)).at(-1), /^https:\/\/map\.kakao\.com\//);
  });

  test('샘플에서 저장을 누르면 가입 안내가 뜨고 금지어가 없다', async () => {
    await page.locator('#panel .crActs [data-a="save"]').first().click();
    await page.waitForSelector('#demoGate[open]');
    await clean(page, '저장 가입 안내');
    await page.evaluate(() => document.querySelector('#demoGate').close());
  });

  test('지도로 보기: 웹처럼 길 모양을 길찾기 서비스에 묻는다', async () => {
    if (!await page.locator('#panel .crMenu').first().isVisible()) await page.locator('#panel [data-mn]').first().click();
    await page.locator('#panel .crMenu [data-a="map"]').first().click();
    await page.waitForFunction(() => tab === 'home' && !!courseOnMap);
    await page.waitForTimeout(500);
    assert.ok(app.requests.some(u => u.startsWith('https://router.project-osrm.org/route/')), app.requests.join('\n'));
    await clean(page, '지도의 코스');
    await page.click('#tbCourse');
    assert.equal(await page.evaluate(() => tab), 'course');
  });

  test('지역에서 코스 받기를 누르면 그 시·도가 골라진다', async () => {
    assert.deepEqual(await page.evaluate(() => { goCourse('제주'); return [tab, crSido, GET_COURSE]; }), ['course', '제주', '코스 받기']);
    await clean(page, '지역에서 온 코스 받기');
  });

  test('커뮤니티로 바꿨다가 코스 받기로 돌아올 수 있다', async () => {
    await page.locator('#panel [data-cseg="comm"]').click();
    assert.equal(await page.evaluate(() => tab), 'comm');
    await page.locator('#panel [data-cseg="course"]').click();
    assert.equal(await page.evaluate(() => tab), 'course');
  });

  test('처리되지 않은 화면 오류가 없다', () => { assert.deepEqual(app.errors, []); });
});

test('아이폰 소개 화면도 3장이고 코스 장에 금지어가 없다', async () => {
  const app = await openApp({ ios: true });
  try {
    assert.equal(await app.page.locator('.onbDots i').count(), 3);
    await app.page.click('#onbNext');
    assert.match(await app.page.locator('.onbT').innerText(), /코스/);
    await clean(app.page, '소개 2');
  } finally { await app.close(); }
});

test('앱 묶음에 코스 소개 그림과 추천 자료가 들어 있다', async () => {
  const www = await buildWww();
  for (const f of ['onb-2.webp', 'tour.json', 'food.json']) assert.ok((await stat(join(www, f))).size > 1000, f);
});

test('초대 글은 실제 입력칸 이름("초대 코드로 참여해요")을 말한다', async () => {
  const h = await readFile(join(ROOT, 'index.html'), 'utf8');
  assert.ok(!h.includes('초대 코드가 있어요'), '예전 이름이 남아 있어요');
});

describe('아이폰용 안내 문서에 코스 받기가 적혀 있다', () => {
  const row = (h, name) => (h.replace(/<!--[\s\S]*?-->/g, '').match(new RegExp('<tr><td>' + name + '[\\s\\S]*?</tr>')) || [''])[0];
  let ios, terms;
  before(async () => { ios = makeIosLegal(await readFile(join(ROOT, 'privacy.html'), 'utf8')); terms = makeIosLegal(await readFile(join(ROOT, 'terms.html'), 'utf8')); });

  test('저장한 코스, 경로·날씨 서비스, 추천 자료', () => {
    assert.match(row(ios, '저장한 코스'), /같은 모임 사람과 함께 보기/);
    assert.match(row(ios, 'OpenStreetMap 경로 서비스'), /코스에 담긴 장소의 위치 좌표/);
    assert.match(row(ios, '기상청 단기예보'), /코스 첫 장소의 위치 좌표/);
    assert.match(row(ios, 'OpenStreetMap 장소 이름 서비스'), /동의한 경우에만/);
    assert.match(row(ios, 'OpenStreetMap 장소 이름 서비스'), /코스 받기.*장소 이름과 지역 이름/);
    assert.match(row(ios, '한국관광공사 TourAPI'), /코스 받기/);
  });

  test('취향·별점은 코스 추천에 쓴다고 웹과 같이 적는다', () => {
    assert.match(row(ios, '취향 분석 답'), /추천 코스/);
    assert.match(row(ios, '장소 별점'), /코스 추천/);
  });

  test('길찾기 링크 설명은 카카오맵만 말한다', () => {
    const r = row(ios, '카카오맵');
    assert.match(r, /길찾기/); assert.doesNotMatch(r, BANNED);
  });

  test('약관의 추천 정보에 예상 값 안내가 있고 금지어가 없다', () => {
    const t = terms.replace(/<!--[\s\S]*?-->/g, '');
    assert.match(t, /추천 코스의 장소와 이동시간.*예상 값/);
    assert.doesNotMatch(t.match(/<h2>5\. 추천 정보<\/h2>[\s\S]*?<h2>6/)[0], BANNED);
  });
});
