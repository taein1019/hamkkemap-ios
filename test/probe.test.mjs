import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, stat, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const app = fileURLToPath(new URL('..', import.meta.url));

test('진단 화면: 오류 없이 뜨고 GPS 사진의 좌표를 보여 주며, 앱 묶음(www)은 건드리지 않는다', async () => {
  const appIndex = join(app, 'www', 'index.html');
  const before = await readFile(appIndex, 'utf8').catch(() => null);
  const out = await mkdtemp(join(tmpdir(), 'hk-probe-'));
  execFileSync(process.execPath, ['scripts/build-probe.mjs', out], { cwd: app });
  assert.equal(await readFile(appIndex, 'utf8').catch(() => null), before);
  const browser = await chromium.launch({ channel: 'msedge' });
  try {
    const page = await browser.newPage(), errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(pathToFileURL(join(out, 'index.html')).href);
    await page.setInputFiles('#webFile', fileURLToPath(new URL('../../Hamkkehaljido_GPS_Photos/Busan/01_Busan_GPS.jpg', import.meta.url)));
    await page.waitForFunction(() => /위치 \d/.test(document.getElementById('log').textContent), null, { timeout: 8000 });
    assert.match(await page.textContent('#log'), /위치 35\.\d{4}, 12[89]\.\d{4}/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
