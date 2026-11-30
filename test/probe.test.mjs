import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const app = fileURLToPath(new URL('..', import.meta.url));

test('진단 화면: 오류 없이 뜨고 GPS 사진의 좌표를 보여 준다', async () => {
  execFileSync(process.execPath, ['scripts/build-probe.mjs'], { cwd: app });
  const browser = await chromium.launch({ channel: 'msedge' }), page = await browser.newPage(), errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(new URL('../www/index.html', import.meta.url).href);
  await page.setInputFiles('#webFile', fileURLToPath(new URL('../../Hamkkehaljido_GPS_Photos/Busan/01_Busan_GPS.jpg', import.meta.url)));
  await page.waitForFunction(() => /위치 \d/.test(document.getElementById('log').textContent), null, { timeout: 8000 });
  const text = await page.textContent('#log');
  await browser.close();
  assert.match(text, /위치 35\.\d{4}, 12[89]\.\d{4}/);
  assert.deepEqual(errors, []);
});
