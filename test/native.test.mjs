import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeBlobInChunks, makeNative, makeWidget } from '../src/native-core.js';
import { openApp, enterSample } from './ui-helpers.mjs';

// 가짜 파일 저장소: 쓴 조각(base64)을 그대로 모은다
function fakeFs({ failAt = Infinity } = {}) {
  const files = new Map(); let calls = 0;
  const put = (path, data, append) => { if (++calls >= failAt) throw new Error('disk full'); const b = Buffer.from(data, 'base64'); files.set(path, append ? Buffer.concat([files.get(path), b]) : b); };
  return {
    files, get calls() { return calls; },
    writeFile: async o => put(o.path, o.data, false), appendFile: async o => put(o.path, o.data, true),
    deleteFile: async o => { files.delete(o.path); }, getUri: async o => ({ uri: 'file:///cache/' + o.path })
  };
}
const bytes = n => { const u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = (i * 31 + (i >> 9)) & 255; return u; };

test('10MB+1바이트를 나눠 쓴 결과가 원본과 같다', async () => {
  const fs = fakeFs(), data = bytes(10 * 1024 * 1024 + 1);
  await writeBlobInChunks(fs, new Blob([data]), 'a.zip');
  assert.ok(fs.calls > 10);
  assert.equal(Buffer.compare(fs.files.get('a.zip'), Buffer.from(data)), 0);
});

test('0바이트 Blob 도 파일 하나가 생긴다', async () => {
  const fs = fakeFs(); await writeBlobInChunks(fs, new Blob([]), 'e.bin');
  assert.equal(fs.files.get('e.bin').length, 0);
});

test('공유를 마치면 shared, 파일 이름의 경로 글자는 지우고 임시 파일은 남기지 않는다', async () => {
  const fs = fakeFs(), shared = [];
  const n = makeNative({ fs, share: { share: async o => { shared.push(o); assert.equal(fs.files.size, 1); } }, browser: {} });
  assert.equal(await n.shareBlob(new Blob(['hi']), '../지도/1.png'), 'shared');
  assert.deepEqual(shared[0].files, ['file:///cache/.._지도_1.png']);
  assert.equal(fs.files.size, 0);
});

test('공유 취소는 cancel 이고 임시 파일이 지워진다', async () => {
  const fs = fakeFs(), n = makeNative({ fs, share: { share: async () => { throw new Error('Share canceled'); } }, browser: {} });
  assert.equal(await n.shareBlob(new Blob(['x']), 'x.png'), 'cancel');
  assert.equal(await n.shareText('안녕'), 'cancel');
  assert.equal(fs.files.size, 0);
});

test('쓰기에 실패하면 임시 파일을 지우고 오류를 알린다', async () => {
  const fs = fakeFs({ failAt: 3 }), n = makeNative({ fs, share: { share: async () => {} }, browser: {} });
  await assert.rejects(n.shareBlob(new Blob([bytes(5 * 1024 * 1024)]), 'big.zip'), /disk full/);
  assert.equal(fs.files.size, 0);
});

test('위젯 save 는 그림을 순서대로 base64 로 넘기고, clear 는 그대로 부른다', async () => {
  const calls = [], w = makeWidget({ save: async o => { calls.push(['save', o.images]); }, clear: async () => { calls.push(['clear']); } });
  await w.save([new Blob(['hi']), new Blob(['yo'])]); await w.clear();
  assert.deepEqual(calls, [['save', ['aGk=', 'eW8=']], ['clear']]);
});

test('위젯 count 는 저장된 그림 수를 알려 준다', async () => {
  assert.equal(await makeWidget({ count: async () => ({ count: 3 }) }).count(), 3);
});

test('위젯 플러그인이 실패하면 save·clear 도 실패를 알린다', async () => {
  const bad = async () => { throw new Error('no group'); }, w = makeWidget({ save: bad, clear: bad });
  await assert.rejects(w.save([new Blob(['x'])]), /no group/);
  await assert.rejects(w.clear(), /no group/);
});

// ----- 화면: 가짜 IOSNative 를 넣고 확인 -----
async function iosWithFake() {
  const app = await openApp({ ios: true });
  await app.page.evaluate(() => {
    window.__calls = []; window.__result = 'shared';
    window.IOSNative = {
      shareText: async t => { __calls.push(['text', t]); return __result; },
      shareBlob: async (b, n) => { __calls.push(['blob', n, b.size]); await new Promise(r => setTimeout(r, 300)); return __result; },
      openExternal: async u => { __calls.push(['open', u]); }
    };
  });
  await enterSample(app.page);
  await app.page.evaluate(() => { DEMO = false; });
  return app;
}
const calls = page => page.evaluate(() => __calls);
const toastText = page => page.evaluate(() => { const t = document.querySelector('#toast'); return t.textContent && getComputedStyle(t).opacity !== '0' ? t.textContent : ''; });

test('지도 이미지 저장·공유는 shareBlob 을 쓰고, "저장" 안내는 끝난 뒤에만 뜬다', async () => {
  const app = await iosWithFake();
  try {
    const p = app.page;
    await p.evaluate(() => openShare({}));
    await p.waitForFunction(() => { const b = document.querySelector('#shSave'); return b && !b.disabled; }, null, { timeout: 20000 });
    await p.evaluate(() => { document.querySelector('#toast').textContent = ''; document.querySelector('#shSave').click(); });
    assert.equal(await p.evaluate(() => document.querySelector('#toast').textContent), '', '끝나기 전에는 안내하지 않아요');
    await p.waitForFunction(() => /내보냈어요/.test(document.querySelector('#toast').textContent));
    await p.evaluate(() => { __result = 'cancel'; document.querySelector('#toast').textContent = ''; document.querySelector('#shShare').click(); });
    await p.waitForTimeout(700);
    assert.equal(await p.evaluate(() => document.querySelector('#toast').textContent), '', '취소하면 안내하지 않아요');
    assert.equal((await calls(p)).filter(c => c[0] === 'blob' && c[1].endsWith('.png') && c[2] > 0).length, 2);
  } finally { await app.close(); }
});

test('사진 저장은 shareBlob 을 쓴다', async () => {
  const app = await iosWithFake();
  try {
    await app.page.evaluate(() => savePhoto({ id: 'abcd1234', takenAt: Date.now(), blob: new Blob(['jpg'], { type: 'image/jpeg' }) }));
    assert.equal((await calls(app.page)).filter(c => c[0] === 'blob' && c[1].endsWith('.jpg')).length, 1);
  } finally { await app.close(); }
});

test('downloadBlob 은 공유 결과를 돌려준다 (백업이 취소를 알 수 있게)', async () => {
  const app = await iosWithFake();
  try {
    assert.equal(await app.page.evaluate(() => downloadBlob(new Blob(['z']), 'a.zip')), 'shared');
    assert.equal(await app.page.evaluate(() => { __result = 'cancel'; return downloadBlob(new Blob(['z']), 'a.zip'); }), 'cancel');
  } finally { await app.close(); }
});

async function runBackup(app, result) {
  const p = app.page;
  await p.evaluate(r => {
    __result = r; localStorage.removeItem('lastBackup');
    window.JSZip = class { file() {} async generateAsync() { return new Blob(['zip']); } };
    window.fetch = async () => new Response(new Blob(['img']));
    openBackup();
  }, result);
  await p.waitForSelector('#backup[open] #bGo');
  await p.evaluate(() => document.querySelector('#bGo').click());
  await p.waitForSelector('#bp0 button', { timeout: 20000 });
  await p.evaluate(() => document.querySelector('#bp0 button').click());
  await p.waitForTimeout(900);
}

test('백업 저장을 취소하면 "저장함"으로 적지 않고 다시 누를 수 있다', async () => {
  const app = await iosWithFake();
  try {
    await runBackup(app, 'cancel');
    assert.equal(await app.page.evaluate(() => localStorage.getItem('lastBackup')), null);
    assert.equal(await app.page.locator('#bp0 button').count(), 1);
    await app.page.evaluate(() => { __result = 'shared'; document.querySelector('#bp0 button').click(); });
    await app.page.waitForFunction(() => /저장함/.test(document.querySelector('#bp0 .st').textContent));
  } finally { await app.close(); }
});

test('초대와 독려 문구는 shareText 로 보낸다', async () => {
  const app = await iosWithFake();
  try {
    assert.equal(await app.page.evaluate(() => shareMessage('같이 채워요')), 'shared');
    assert.deepEqual((await calls(app.page))[0], ['text', '같이 채워요']);
  } finally { await app.close(); }
});

test('바깥 링크와 안내 문서는 openExternal 로 열고 앱 화면은 그대로다', async () => {
  const app = await iosWithFake();
  try {
    const p = app.page, before = p.url();
    await p.evaluate(() => {
      for (const [id, href] of [['l1', 'https://map.naver.com/p/search/x'], ['l2', 'terms.html'], ['l3', 'ios/privacy.html'], ['l4', 'account-delete.html']]) {
        const a = document.createElement('a'); a.id = id; a.href = href; a.target = '_blank'; a.textContent = id; document.body.appendChild(a); a.click();
      }
      openOutside('https://map.kakao.com/link/to/a,1,2');
    });
    assert.deepEqual((await calls(p)).map(c => c[1]), ['https://map.naver.com/p/search/x', 'https://hamkkehaljido.pages.dev/ios/terms', 'https://hamkkehaljido.pages.dev/ios/privacy', 'https://hamkkehaljido.pages.dev/account-delete', 'https://map.kakao.com/link/to/a,1,2']);
    assert.equal(p.url(), before);
  } finally { await app.close(); }
});

test('웹은 지금처럼 파일로 내려받는다', async () => {
  const app = await openApp({ ios: false });
  try {
    const [download] = await Promise.all([app.page.waitForEvent('download'), app.page.evaluate(() => { downloadBlob(new Blob(['a']), 'a.txt'); })]);
    assert.equal(download.suggestedFilename(), 'a.txt');
  } finally { await app.close(); }
});

test('위젯 setInfo 는 날짜·이름표·색을 그대로 넘긴다', async () => {
  const calls = [], w = makeWidget({ setInfo: async o => { calls.push(o); } });
  await w.setInfo({ anniv: '2024-01-02', label: '사귄 날', accent: '#7357cf' });
  assert.deepEqual(calls, [{ anniv: '2024-01-02', label: '사귄 날', accent: '#7357cf' }]);
});
