// 초대 링크(?join=코드)로 열린 로그인 화면: 아이폰 웹에서만 App Store 링크와 "앱에서 입력할 코드"를 보여 준다.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openApp } from './ui-helpers.mjs';

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  android: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36',
  pc: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36'
};
const STORE = 'https://apps.apple.com/app/id6840955574';

async function loginText({ ua, query = 'join=abcd1234', ios = false }) {
  const app = await openApp({ ios, userAgent: ua, query });
  try {
    if (/join=/.test(query)) await app.page.waitForSelector('#gLogin');   // 초대 링크가 아니면 소개 화면이 먼저 떠요
    const links = await app.page.$$eval('#gate a', as => as.map(a => a.href));
    return { text: await app.page.locator('#gate').innerText(), links };
  } finally { await app.close(); }
}

test('아이폰 웹: 초대받은 로그인 화면에 App Store 링크와 입력할 코드가 보인다', async () => {
  const r = await loginText({ ua: UA.iphone });
  assert.ok(r.links.includes(STORE), r.links.join(','));
  assert.match(r.text, /앱에서는/);
  assert.match(r.text, /abcd1234/);
});

test('안드로이드·PC 웹에서는 App Store 안내가 없다', async () => {
  for (const ua of [UA.android, UA.pc]) {
    const r = await loginText({ ua });
    assert.deepEqual(r.links.filter(l => /apple\.com/.test(l)), []);
    assert.doesNotMatch(r.text, /앱에서는/);
    assert.match(r.text, /초대를 받았어요/);   // 기존 안내는 그대로
  }
});

test('초대 링크가 아니면 아이폰 웹에서도 안내가 없다', async () => {
  const r = await loginText({ ua: UA.iphone, query: 'x=1' });
  assert.deepEqual(r.links.filter(l => /apple\.com/.test(l)), []);
});

test('아이폰 앱 안에서는 App Store 안내가 없다', async () => {
  const r = await loginText({ ua: UA.iphone, ios: true });
  assert.deepEqual(r.links.filter(l => /apple\.com/.test(l)), []);
});
