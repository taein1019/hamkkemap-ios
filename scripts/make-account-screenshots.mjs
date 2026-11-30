// 심사용 계정 화면으로 App Store 스크린샷(1320×2868)을 찍는다.
// 로그인은 사람이 열린 Edge 창에서 직접 한다. 이 스크립트는 비밀번호를 읽거나 저장하지 않고, 창을 닫으면 로그인 정보도 버려진다.
// 실행: node scripts/make-account-screenshots.mjs <심사 계정 이메일>
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, extname, normalize, sep } from 'node:path';
import { chromium } from 'playwright';
import { waitForValue } from './wait-for-value.mjs';

const EMAIL = (process.argv[2] || '').trim().toLowerCase();
if (!EMAIL) { console.error('심사 계정 이메일을 적어 주세요'); process.exit(2); }
const WWW = normalize(fileURLToPath(new URL('../www', import.meta.url)) + sep);
const OUT = fileURLToPath(new URL('../../스토어자료/앱스토어/스크린샷/심사계정', import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = normalize(join(WWW, path === '/' ? 'index.html' : path));
  try { if (!file.startsWith(WWW)) throw 0; const body = await readFile(file); res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const browser = await chromium.launch({ channel: 'msedge', headless: false });
let code = 0;
try {
  const context = await browser.newContext({ viewport: { width: 440, height: 700 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true /* 휴대폰처럼: PC 스크롤 막대가 찍히지 않게 */, serviceWorkers: 'block', locale: 'ko-KR' });
  const page = await context.newPage();
  await page.goto(`http://127.0.0.1:${server.address().port}/?iosPreview=1`);
  console.log('창이 열렸어요. 로그인을 기다려요.');

  const who = await waitForValue(page, async () => {
    const { data } = await sb.auth.getSession();
    return data.session ? data.session.user.email : false;
  });
  if (String(who).toLowerCase() !== EMAIL) throw new Error('심사 계정이 아닌 계정으로 로그인돼서 아무것도 찍지 않았어요');
  console.log('심사 계정 로그인 확인. 화면 준비를 기다려요 (안내 창이 뜨면 닫아 주세요).');

  await page.waitForFunction(() => !DEMO && document.getElementById('gate').hidden && photos.length > 0 && !document.querySelector('dialog[open]'), null, { timeout: 10 * 60_000, polling: 1000 });
  console.log('사진 수', await page.evaluate(() => photos.length));
  await page.setViewportSize({ width: 440, height: 956 });
  await page.waitForTimeout(8000);   // 사진이 다 받아지도록

  await mkdir(OUT, { recursive: true });
  const shot = async name => {
    await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(4000);
    const open = await page.evaluate(() => !!document.querySelector('dialog[open]'));
    await page.screenshot({ path: join(OUT, name + '.png') }); console.log('찍음', name, open ? '(안내 창이 떠 있어요)' : '');
  };
  for (const [label, name] of [['홈', '02_홈'], ['지도', '01_지도'], ['기록', '03_기록'], ['계획', '04_가고싶은곳']]) {
    await page.locator('button[data-t]', { hasText: label }).first().click({ timeout: 120_000 });
    await shot(name);
  }
  await page.locator('[data-seg="check"]').click({ timeout: 120_000 });
  await shot('05_체크리스트');
  console.log('끝');
} catch (e) { console.error(String(e.message || e).split('\n')[0]); code = 1; }
finally { await browser.close(); server.close(); }
process.exit(code);
