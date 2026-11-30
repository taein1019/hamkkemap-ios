// 전체 검토에서 나온 결함을 재현하는 시험
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, copyFile, mkdir, cp, stat } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { makeNative } from '../src/native-core.js';
import { openApp, enterSample, ROOT } from './ui-helpers.mjs';

const MISSING = /커뮤니티에 올리기|코스 탭|코스를 만들/;

test('iOS 커뮤니티의 글쓰기 창과 빈 목록은 없는 화면(코스 만들기)을 안내하지 않는다', async () => {
  const app = await openApp({ ios: true });
  try {
    await enterSample(app.page);
    await app.page.evaluate(() => { DEMO = false; openPost(); });
    assert.doesNotMatch(await app.page.locator('#postDlg').innerText(), MISSING);
    await app.page.evaluate(() => { document.querySelector('#postDlg').close(); tab = 'comm'; Object.assign(cm, { loaded: true, busy: false, on: true, err: '', list: [] }); document.body.dataset.tab = 'comm'; renderComm(document.querySelector('#panel')); });
    const empty = await app.page.locator('#cmList').innerText();
    assert.match(empty, /아직 올라온 글이 없어요/);
    assert.doesNotMatch(empty, MISSING);
  } finally { await app.close(); }
});

test('저장하는 중에 또 누르면 두 번째는 무시하고 첫 파일은 온전하다', async () => {
  const files = new Map(); let sharedBytes = null;
  const wait = () => new Promise(r => setTimeout(r, 5));
  const fs = {
    writeFile: async o => { await wait(); files.set(o.path, Buffer.from(o.data, 'base64')); },
    appendFile: async o => { await wait(); files.set(o.path, Buffer.concat([files.get(o.path) || Buffer.alloc(0), Buffer.from(o.data, 'base64')])); },
    deleteFile: async o => { files.delete(o.path); }, getUri: async o => ({ uri: o.path })
  };
  const share = { share: async o => { await wait(); sharedBytes = files.get(o.files[0]) && Buffer.from(files.get(o.files[0])); } };
  const n = makeNative({ fs, share, browser: {} }), data = Buffer.alloc(3 * 1024 * 1024, 7);
  const first = n.shareBlob(new Blob([data]), 'b.zip');
  await wait();
  assert.equal(await n.shareBlob(new Blob([data]), 'b.zip'), 'cancel');
  assert.equal(await first, 'shared');
  assert.equal(Buffer.compare(sharedBytes, data), 0);
  assert.equal(await n.shareBlob(new Blob(['next']), 'c.txt'), 'shared', '끝난 뒤에는 다시 저장할 수 있어요');
});

test('흔한 여행 말은 금칙어에 걸리지 않고, 욕은 계속 걸린다', async () => {
  const db = new PGlite();
  await db.exec('create role anon; create role authenticated;');
  await db.exec(await readFile(join(ROOT, 'supabase-update-25.sql'), 'utf8'));
  const check = async t => { try { await db.query('select community_text_bad($1)', [t]); return 'ok'; } catch (e) { return 'blocked'; } };
  const fine = ['가야 동선이 편해요', '가야동 맛집 추천', '이야 동네 좋다', '맘 충분히 이해해요', '맘 충만한 하루', '민지씨 발목 조심', '민지씨 발이 아파요', '김씨 팔을 다쳤대', '한남 충무로 코스', '한남 충전소 위치'];
  const bad = ['야동 보러 와', '야 동', '맘충', '씨 발', '씨발', '씨 팔', '한남충', '한남 충'];
  assert.deepEqual((await Promise.all(fine.map(async t => [t, await check(t)]))).filter(x => x[1] !== 'ok'), []);
  assert.deepEqual((await Promise.all(bad.map(async t => [t, await check(t)]))).filter(x => x[1] !== 'blocked'), []);
});

test('운영 안내의 금칙어 SQL 예시는 따옴표가 있다', async () => {
  const s = await readFile(join(ROOT, '신고_처리_방법.md'), 'utf8');
  assert.match(s, /community_banned_words values \('낱말'\)/); assert.match(s, /where word = '낱말'/);
});

test('두 클라우드 빌드의 빌드 번호가 겹치지 않게 시각으로 정한다', async () => {
  const s = await readFile(new URL('../codemagic.yaml', import.meta.url), 'utf8');
  assert.doesNotMatch(s, /agvtool new-version|\$BUILD_NUMBER/);
  assert.match(s, /CURRENT_PROJECT_VERSION=\$\(date -u \+%y%m%d%H%M\)/);
});

test('iOS 안내 문서를 못 만들어도 배포 폴더의 안드로이드 인증 파일은 빠지지 않는다', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'hk-deploy-'));
  const script = await readFile(join(ROOT, 'make-deploy.sh'), 'utf8');
  const list = script.match(/^cp (index\.html .+) deploy\/\r?$/m)[1].split(/\s+/);
  for (const f of [...list, 'make-deploy.sh', 'assetlinks.json']) await copyFile(join(ROOT, f), join(dir, f));
  await cp(join(ROOT, 'vendor'), join(dir, 'vendor'), { recursive: true });
  let failed = false;   // ios-app 폴더가 없으니 안내 문서 만들기는 실패한다
  try { execFileSync('bash', ['make-deploy.sh'], { cwd: dir, stdio: 'pipe' }); } catch (e) { failed = true; }
  assert.equal(failed, true, '실패는 알려야 해요');
  await stat(join(dir, 'deploy', '.well-known', 'assetlinks.json'));
  await stat(join(dir, 'deploy', '_redirects'));
});

test('iOS 에서 인터넷 없이 켜면 로그아웃이 아니라 연결 안내와 다시 시도가 보인다', async () => {
  const app = await openApp({ ios: true });
  try {
    await app.page.evaluate(async () => {
      Object.defineProperty(sb.auth, 'getSession', { value: async () => ({ data: { session: { user: { id: 'u' } } }, error: null }), configurable: true });
      window.afterLogin = async () => { throw new TypeError('Load failed'); };
      await boot();
    });
    const text = await app.page.locator('#gate').innerText();
    assert.match(text, /인터넷 연결을 확인/);
    assert.doesNotMatch(text, /다시 로그인|Load failed/);
    assert.equal(await app.page.locator('#netRetry').count(), 1);
  } finally { await app.close(); }
});

test('iOS 설정의 사진 자르기 설명은 얼굴 인식이라고 하지 않고, 웹은 그대로다', async () => {
  for (const ios of [true, false]) {
    const app = await openApp({ ios });
    try {
      await enterSample(app.page);
      await app.page.evaluate(() => { DEMO = false; openSettings(); });
      const label = await app.page.evaluate(() => document.querySelector('#sFace').closest('label').textContent);
      if (ios) { assert.doesNotMatch(label, /얼굴/); assert.match(label, /사람 쪽/); } else assert.match(label, /사람 얼굴 중심으로 자르기/);
    } finally { await app.close(); }
  }
});
