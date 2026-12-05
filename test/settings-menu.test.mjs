// 위쪽 ⋯ 를 누르면 '더보기' 목록을 거치지 않고 설정이 바로 열린다 (초대하기·사업자 정보도 설정 안에)
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { openApp, enterSample, ROOT } from './ui-helpers.mjs';

const closeAll = page => page.evaluate(() => document.querySelectorAll('dialog[open]').forEach(d => d.close()));
// 로그인한 사람처럼 ⋯ 를 누른다 (샘플에서는 가입 안내가 뜨므로)
const pressDots = async page => {
  await page.evaluate(() => { DEMO = false; document.getElementById('demoBar').hidden = true; document.body.classList.remove('demo'); BIZ = { name: '태인컴퍼니', ceo: '이인설', bizNo: '000-00-00000', email: 'taein.biz@gmail.com' }; });
  await page.click('#setBtn');
};

for (const ios of [false, true]) describe(`${ios ? '아이폰 앱' : '웹'}: ⋯ 는 설정`, () => {
  let app, page;
  before(async () => { app = await openApp({ ios }); page = app.page; await enterSample(page); await page.waitForTimeout(800); });
  after(async () => { await app.close(); });

  test('⋯ 를 누르면 설정이 바로 열리고 초대하기 줄이 있다', async () => {
    assert.equal(await page.getAttribute('#setBtn', 'aria-label'), '더보기');
    await pressDots(page);
    await page.waitForSelector('#settings[open]');
    assert.equal(await page.locator('#more[open]').count(), 0);
    const rows = await page.$$eval('#sHub .sHubRow', bs => bs.map(b => b.innerText.replace(/\s+/g, ' ')));
    assert.ok(rows.some(r => r.includes('초대하기')), rows.join(' | '));
  });

  test('설정 아래의 사업자 정보를 누르면 사업자 정보가 뜬다', async () => {
    await page.click('#sBiz');
    await page.waitForSelector('#grp[open] .bizT');
    assert.match(await page.locator('#grpBody').innerText(), /태인컴퍼니/);
    await closeAll(page);
  });

  test('샘플에서는 가입 안내가 뜬다', async () => {
    await page.evaluate(() => { DEMO = true; });
    await page.click('#setBtn');
    await page.waitForSelector('#demoGate[open]');
    await closeAll(page);
  });

  test('꺼 둔 기능을 다시 켜면 더보기 목록이 열린다', async () => {
    await page.evaluate(() => { FEATURES.chat = true; });
    await page.click('#setBtn');
    await page.waitForSelector('#more[open]');
    await closeAll(page);
    await page.evaluate(() => { FEATURES.chat = false; });
    assert.deepEqual(app.errors, []);
  });
});

test('안내 문서와 앱 안내 글의 경로가 새 메뉴와 같다', async () => {
  for (const f of ['privacy.html', 'terms.html', 'account-delete.html']) {
    const h = await readFile(join(ROOT, f), 'utf8');
    assert.doesNotMatch(h, /더보기\s*\(⋯\)|⋯ \(더보기\)|더보기 → 설정/, f);
    assert.match(h, /설정\(⋯\)|⋯ \(설정\)/, f);
  }
  assert.doesNotMatch(await readFile(join(ROOT, 'index.html'), 'utf8'), /더보기\(⋯\)/);
});
