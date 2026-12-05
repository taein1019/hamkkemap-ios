// 아이폰 앱의 '업데이트' 팝업: 웹의 app-version.json 으로 켜고 끄고, 설정을 못 읽으면 앱은 그대로 열려요
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { openApp, enterSample, ROOT } from './ui-helpers.mjs';
import { buildIosHtml } from '../scripts/build-www.mjs';

describe('업데이트 팝업(아이폰 앱)', () => {
  let app, page, body = '';
  before(async () => {
    app = await openApp({ ios: true }); page = app.page;
    await page.route('**/app-version.json*', r => body === null ? r.abort() : r.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body }));
    await enterSample(page);
    await page.evaluate(() => { window.__opened = []; window.open = (u, t) => { window.__opened.push([u, t]); return null; }; });
  });
  after(async () => { await app.close(); });
  const check = async (version, cfg) => {
    body = cfg === null ? null : typeof cfg === 'string' ? cfg : JSON.stringify(cfg);
    await page.evaluate(v => checkAppUpdate(v), version);
  };
  const open = () => page.locator('#appUpd[open]').count();
  const reset = () => page.evaluate(() => { localStorage.removeItem('appUpdLater'); closeAppUpdate(); });

  test('설정이 비어 있거나 못 읽거나 이상하면 아무것도 안 뜬다', async () => {
    for (const cfg of [{ ios: { latest: '', min: '' } }, null, '<!doctype html>', {}, { ios: { latest: '새버전', min: 'x' } }]) {
      await check('1.2', cfg);
      assert.equal(await open(), 0, JSON.stringify(cfg));
    }
  });

  test('같은 버전이거나 더 새 버전이면 안 뜬다', async () => {
    await check('1.2', { ios: { latest: '1.2', min: '1.2' } });
    assert.equal(await open(), 0);
    await check('1.10', { ios: { latest: '1.9', min: '1.2' } });
    assert.equal(await open(), 0);
  });

  test('권장: 업데이트와 나중에가 있고, 나중에를 누르면 하루 동안 안 뜬다', async () => {
    await reset();
    await check('1.2', { ios: { latest: '1.3', min: '' } });
    assert.equal(await open(), 1);
    const t = await page.locator('#appUpd').innerText();
    assert.match(t, /새 버전이 나왔어요/);
    assert.match(t, /나중에/);
    await page.click('#appUpdLater');
    assert.equal(await open(), 0);
    await check('1.2', { ios: { latest: '1.3', min: '' } });
    assert.equal(await open(), 0, '하루 안에는 다시 안 떠요');
    await page.evaluate(() => { const s = JSON.parse(localStorage.getItem('appUpdLater')); s.at -= 25 * 3600e3; localStorage.setItem('appUpdLater', JSON.stringify(s)); });
    await check('1.2', { ios: { latest: '1.3', min: '' } });
    assert.equal(await open(), 1);
    await reset();
  });

  test('업데이트 버튼은 App Store 를 바깥에서 연다', async () => {
    await reset();
    await check('1.2', { ios: { latest: '1.3', min: '' } });
    await page.click('#appUpdGo');
    assert.deepEqual(await page.evaluate(() => window.__opened.pop()), ['https://apps.apple.com/app/id6840955574', '_blank']);
    await reset();
  });

  test('필수: 나중에가 없고 Esc 나 다른 코드가 닫아도 다시 뜨며, 설정을 풀면 닫힌다', async () => {
    await check('1.2', { ios: { latest: '1.3', min: '1.3' } });
    assert.equal(await open(), 1);
    assert.match(await page.locator('#appUpd').innerText(), /업데이트가 필요해요/);
    assert.equal(await page.locator('#appUpdLater').count(), 0);
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !!document.querySelector('#appUpd[open]'), null, { timeout: 5000 });   // 브라우저가 닫아 버려도 다시 떠요 (느린 PC 를 위해 기다려요)
    assert.equal(await open(), 1);
    await page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
    await page.waitForFunction(() => !!document.querySelector('#appUpd[open]'));
    await check('1.2', { ios: { latest: '1.3', min: '' } });
    await page.waitForTimeout(100);
    assert.equal(await page.locator('#appUpd[open] #appUpdLater').count(), 1);
    await check('1.2', { ios: { latest: '', min: '' } });
    await page.waitForTimeout(100);
    assert.equal(await open(), 0);
  });

  test('오류가 없다', () => { assert.deepEqual(app.errors, []); });
});

test('웹·안드로이드에서는 팝업을 확인하지 않는다', async () => {
  const app = await openApp({});
  try {
    await app.page.evaluate(() => checkAppUpdate('1.0'));
    assert.equal(await app.page.locator('#appUpd[open]').count(), 0);
    assert.ok(!app.requests.some(u => u.includes('app-version.json')));
  } finally { await app.close(); }
});

test('앱 묶음에는 App Store 버전 번호가 들어가고, 설정 파일은 배포 폴더에 담긴다', async () => {
  const html = await readFile(join(ROOT, 'index.html'), 'utf8');
  assert.match(buildIosHtml(html, '9.9'), /const IOS_APP_VERSION = '9\.9';/);
  assert.match(await readFile(join(ROOT, 'ios-app', 'www', 'index.html'), 'utf8'), /const IOS_APP_VERSION = '\d+\.\d+';/);
  assert.match(await readFile(join(ROOT, 'make-deploy.sh'), 'utf8'), /app-version\.json/);
  const cfg = JSON.parse(await readFile(join(ROOT, 'app-version.json'), 'utf8'));
  assert.deepEqual(cfg, { ios: { latest: '', min: '' } }, '새 버전이 스토어에 올라가기 전에는 꺼 둬요');
});
