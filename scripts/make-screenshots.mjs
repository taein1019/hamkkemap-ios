// 앱 묶음(www)을 아이폰 앱 모드로 열어 App Store 용 스크린샷 시안(1320×2868)을 찍는다. 샘플 데이터만 쓴다.
// 실행: node scripts/make-screenshots.mjs [medium]  (먼저 npm run build:www)
//  기본은 대형 1320×2868, medium 은 중형 1206×2622 (App Store Connect 의 Dynamic Island 중형 칸)
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, extname, normalize, sep } from 'node:path';
import { chromium } from 'playwright';

const WWW = normalize(fileURLToPath(new URL('../www', import.meta.url)) + sep);
const MEDIUM = process.argv[2] === 'medium';
const SIZE = MEDIUM ? { width: 402, height: 874 } : { width: 440, height: 956 };
const OUT = fileURLToPath(new URL('../../스토어자료/앱스토어/스크린샷/' + (MEDIUM ? '시안_중형' : '시안'), import.meta.url));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' };

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = normalize(join(WWW, path === '/' ? 'index.html' : path));
  try { if (!file.startsWith(WWW)) throw 0; const body = await readFile(file); res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ channel: 'msedge' });
try {
  const context = await browser.newContext({ viewport: SIZE, deviceScaleFactor: 3, hasTouch: true, isMobile: true, serviceWorkers: 'block', locale: 'ko-KR' });
  await context.route('**/*', route => route.request().url().startsWith(origin) ? route.continue() : route.abort());
  const page = await context.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(origin + '/?iosPreview=1');
  await page.waitForFunction(() => { const g = document.getElementById('gate'); return g && !g.hidden && g.textContent.trim().length > 0; });
  await page.evaluate(() => enterDemo());
  await page.waitForFunction(() => DEMO && photos.length > 0 && document.getElementById('gate').hidden);
  // 가입 안내 띠는 스크린샷에서 뺀다
  await page.evaluate(() => { document.getElementById('demoBar').hidden = true; document.body.classList.remove('demo'); window.dispatchEvent(new Event('resize')); });
  await mkdir(OUT, { recursive: true });
  const shot = async name => { await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(2500); await page.screenshot({ path: join(OUT, name + '.png') }); console.log('찍음', name); };
  const tabs = await page.evaluate(() => [...document.querySelectorAll('button[data-t]')].map(b => `${b.dataset.t}:${b.innerText.trim()}`));
  console.log('탭', tabs.join(' | '));
  await shot('01_홈');
  for (const [label, name] of [['지도', '02_지도'], ['기록', '03_기록'], ['계획', '04_가고싶은곳']]) {
    await page.locator('button[data-t]', { hasText: label }).first().click();
    await shot(name);
  }
  await page.locator('[data-seg="check"]').click();
  await shot('05_체크리스트');
  console.log('페이지 오류', errors);
} finally { await browser.close(); server.close(); }
