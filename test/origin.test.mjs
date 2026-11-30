import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

const WEB = 'https://hamkkehaljido.pages.dev';

test('iOS 앱의 초대 링크와 초대 문구는 웹 주소', async () => {
  const app = await openApp({ ios: true });
  try {
    assert.equal(await app.page.evaluate(() => IS_IOS_APP), true);
    assert.equal(await app.page.evaluate(() => shareOrigin()), WEB);
    await enterSample(app.page);
    const [link, text] = await app.page.evaluate(() => [inviteLink(), inviteText()]);
    assert.ok(link.startsWith(WEB + '/?join='), link);
    assert.ok(!text.includes('127.0.0.1'), text);
    assert.equal(await app.page.evaluate(() => document.documentElement.classList.contains('ios-app')), true);
  } finally { await app.close(); }
});

test('웹은 지금 주소 그대로', async () => {
  const app = await openApp({ ios: false });
  try {
    assert.equal(await app.page.evaluate(() => IS_IOS_APP), false);
    assert.equal(await app.page.evaluate(() => shareOrigin() === location.origin), true);
    assert.equal(await app.page.evaluate(() => document.documentElement.classList.contains('ios-app')), false);
  } finally { await app.close(); }
});

test('비밀번호 재설정 메일은 iOS 에서 웹 주소로 돌아온다', async () => {
  const app = await openApp({ ios: true });
  try { assert.equal(await app.page.evaluate(() => resetRedirect()), WEB + '/'); } finally { await app.close(); }
});

test('iOS 는 웹의 새 버전 확인을 하지 않는다', async () => {
  const app = await openApp({ ios: true });
  try {
    const n = await app.page.evaluate(async () => { let n = 0; const f = window.fetch; window.fetch = (...a) => { n++; return f(...a); }; await checkUpdate(); window.fetch = f; return n; });
    assert.equal(n, 0);
  } finally { await app.close(); }
});
