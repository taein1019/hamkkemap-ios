import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { waitForValue } from '../scripts/wait-for-value.mjs';

test('비동기 확인이 값을 줄 때까지 기다린다 (처음의 false 에서 끝나지 않는다)', async () => {
  const browser = await chromium.launch({ channel: 'msedge' });
  try {
    const page = await browser.newPage();
    await page.evaluate(() => { setTimeout(() => { window.who = 'a@b.test'; }, 1200); });
    assert.equal(await waitForValue(page, async () => window.who || false, { timeout: 10000, every: 200 }), 'a@b.test');
    await assert.rejects(waitForValue(page, async () => false, { timeout: 800, every: 200 }), /시간/);
  } finally { await browser.close(); }
});
