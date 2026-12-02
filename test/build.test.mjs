import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readdir, readFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openApp, BANNED, ROOT } from './ui-helpers.mjs';
import { buildWww, buildIosHtml } from '../scripts/build-www.mjs';
import { makeIosLegal } from '../scripts/make-ios-legal.mjs';

const WWW = fileURLToPath(new URL('../www', import.meta.url));
const walk = async d => (await Promise.all((await readdir(d, { withFileTypes: true })).map(e => e.isDirectory() ? walk(join(d, e.name)) : [join(d, e.name)]))).flat();
let files, html;
before(async () => { await buildWww(); files = (await walk(WWW)).map(f => relative(WWW, f).split(sep).join('/')); html = await readFile(join(WWW, 'index.html'), 'utf8'); });

test('www 에는 허용 목록 파일만 있다', () => {
  for (const f of files) assert.doesNotMatch(f, /signing|\.sql$|\.keystore$|\.aab$|\.apk$|playstore-qr|onb-2|assetlinks|deploy|백업|probe|\.md$/i, f);
  for (const f of ['index.html', 'ios-native.js', 'ios/terms.html', 'ios/privacy.html', 'account-delete.html', 'vendor/jszip.min.js', 'vendor/exifr.full.umd.js', 'vendor/leaflet.css', 'vendor/fonts.css']) assert.ok(files.includes(f), '없음: ' + f);
});

test('원격 실행 코드·스타일을 쓰지 않는다', () => {
  assert.doesNotMatch(html, /<script[^>]+src=["']https?:/i);
  assert.doesNotMatch(html, /<link[^>]+(stylesheet|preconnect)[^>]+https?:|<link[^>]+https?:[^>]+stylesheet/i);
  assert.match(html, /const LIB_ZIP = 'vendor\/jszip\.min\.js';/);
  assert.match(html, /const LIB_EXIF = 'vendor\/exifr\.full\.umd\.js';/);
  assert.ok(html.indexOf('ios-native.js') < html.indexOf('vendor/leaflet-1.9.4.min.js'));
});

test('글꼴 CSS 가 가리키는 파일이 모두 있다', async () => {
  const css = await readFile(join(WWW, 'vendor/fonts.css'), 'utf8');
  const urls = [...css.matchAll(/url\(([^)]+)\)/g)].map(m => 'vendor/' + m[1].replace(/['"]|^\.\//g, ''));
  assert.ok(urls.length > 2);
  for (const u of urls) assert.ok(files.includes(u), u);
});

test('iOS 안내 문서에 금지어가 없고 링크가 앱 안에서 열린다', async () => {
  for (const name of ['terms', 'privacy']) {
    const s = await readFile(join(WWW, 'ios', name + '.html'), 'utf8');
    const text = s.replace(/<!--[\s\S]*?-->|<style[\s\S]*?<\/style>|<[^>]+>/g, ' ');
    const m = text.match(BANNED);
    assert.equal(m, null, m && `${name}: ${text.slice(m.index - 60, m.index + 60)}`);
    assert.match(s, /fetch\('\.\.\/biz\.json'/);
    assert.doesNotMatch(s, /href="account-delete\.html"/);
  }
});

test('웹용 원본 약관에는 이용권 판매 종료와 환불 문의 안내가 있다', async () => {
  const s = (await readFile(join(ROOT, 'terms.html'), 'utf8')).replace(/<!--[\s\S]*?-->/g, '');
  assert.match(s, /30일 이용권 판매는 끝났어요/); assert.match(s, /구글 플레이/);
});

test('개인정보 문서에 재설정 메일 발송 업체(Gmail)와 보낸 메일 보관을 알린다', async () => {
  const src = await readFile(join(ROOT, 'privacy.html'), 'utf8');
  const web = src.replace(/<!--[\s\S]*?-->/g, ''), ios = makeIosLegal(src);
  const row = s => s.match(/<tr><td>[^<]*Gmail[\s\S]*?<\/tr>/)?.[0] || '';
  for (const s of [web, ios]) { assert.match(row(s), /비밀번호 재설정 메일/); assert.match(row(s), /이메일 주소/); assert.match(row(s), /해외/); assert.match(row(s), /보낸 메일함/); }
  assert.match(row(web), /Google/);
  assert.doesNotMatch(row(ios), BANNED);
  assert.match(web, /시행일: 2026년 12월 3일/);
});

test('개인정보 문서에 맡긴 업체의 같은 수준 보호 문구가 웹과 아이폰용에 모두 있다', async () => {
  const src = await readFile(join(ROOT, 'privacy.html'), 'utf8');
  for (const s of [src.replace(/<!--[\s\S]*?-->/g, ''), makeIosLegal(src)])
    assert.match(s, /저장·전송을 맡기는 업체는 이 방침과 같은 수준 이상으로 정보를 보호하는 곳을 이용해요\./);
});

test('표시가 짝이 안 맞으면 실패한다', () => {
  assert.throws(() => makeIosLegal('a<!--ios:remove-->b'), /ios:remove/);
  assert.throws(() => makeIosLegal('a<!--/ios:remove-->b'), /ios:remove/);
});

test('바꿀 대상을 못 찾으면 빌드가 실패한다', () => { assert.throws(() => buildIosHtml('<html></html>'), /찾지 못/); });
test('원본이 없으면 빌드가 실패한다', async () => {
  const empty = await mkdtemp(join(tmpdir(), 'hk-'));
  await assert.rejects(buildWww({ root: empty, out: join(empty, 'out') }));
});

test('외부망을 모두 막고 앱 묶음을 열어도 첫 화면이 뜬다', async () => {
  const app = await openApp({ ios: true, dir: WWW });
  try {
    assert.ok((await app.page.locator('#gate').innerText()).trim().length > 0);
    await app.page.evaluate(() => enterDemo()); await app.page.waitForFunction(() => DEMO && photos.length > 0);
    await app.page.waitForTimeout(7000);   // 한가할 때 받는 도구까지
    assert.deepEqual(app.errors, []);
    assert.equal(await app.page.evaluate(() => typeof exifr), 'object');
    assert.deepEqual(app.requests.filter(u => /cdnjs|jsdelivr|fonts\.g|storage\.googleapis/.test(u)), []);
  } finally { await app.close(); }
});

test('iOS 에서는 MediaPipe 를 받지 않고, 웹은 그대로 허용한다', async () => {
  const ios = await openApp({ ios: true });
  try {
    assert.equal(await ios.page.evaluate(async () => { const d = await mpDetector(); return d === null && !mpAllowed(); }), true);
    assert.deepEqual(ios.requests.filter(u => /mediapipe|storage\.googleapis/.test(u)), []);
  } finally { await ios.close(); }
  const web = await openApp({ ios: false });
  try { assert.equal(await web.page.evaluate(() => mpAllowed()), true); } finally { await web.close(); }
});
