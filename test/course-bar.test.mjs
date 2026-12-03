// 지도 위 코스 안내 카드의 "코스 목록" 버튼이 가는 곳을 시험한다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

async function pressCourseList(ios) {
  const app = await openApp({ ios });
  try {
    await enterSample(app.page);
    await app.page.evaluate(() => {
      courseOnMap = { name: '시험', pts: [{ name: '가', lat: 35.1, lon: 129.0 }, { name: '나', lat: 35.2, lon: 129.1 }], line: [[35.1, 129.0], [35.2, 129.1]] };
      filterTrip = ''; tab = 'home'; renderTripBar();
    });
    await app.page.click('#tbCourse');
    return await app.page.evaluate(() => tab);
  } finally { await app.close(); }
}

test('아이폰 앱: 지도 위 "코스 목록" 버튼도 코스 탭으로 간다', async () => {
  assert.equal(await pressCourseList(true), 'course');
});

test('웹: 지도 위 "코스 목록" 버튼은 코스 탭으로 간다', async () => {
  assert.equal(await pressCourseList(false), 'course');
});
