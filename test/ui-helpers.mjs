// 화면 시험 도우미: 상위 폴더(웹 원본)나 www 를 로컬 서버로 열고, 바깥 요청은 모두 막으면서 기록한다.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, extname, normalize, sep } from 'node:path';
import { chromium } from 'playwright';

export const ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const BANNED = /구글|플레이|안드로이드|Google|Android|이용권|결제|₩|맞춤 코스|데이트 코스/i;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.ico': 'image/x-icon' };

export async function openApp({ ios, dir = ROOT, init, userAgent, query = '', viewport, scale } = {}) {
  const base = normalize(dir + sep);
  const server = createServer(async (req, res) => {
    const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const file = normalize(join(base, path === '/' ? 'index.html' : path));
    if (!file.startsWith(base)) { res.writeHead(403); return res.end(); }
    try { const body = await readFile(file); res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(body); }
    catch { res.writeHead(404); res.end(); }
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ channel: 'msedge' });
  const context = await browser.newContext({ viewport: viewport || { width: 390, height: 844 }, ...(scale ? { deviceScaleFactor: scale } : {}), hasTouch: true, isMobile: true, serviceWorkers: 'block', ...(userAgent ? { userAgent } : {}) });
  const requests = [], errors = [];
  await context.route('**/*', route => {
    const url = route.request().url();
    if (url.startsWith(origin + '/map-key.json')) return route.fulfill({ contentType: 'application/json', body: '{"naverClientId":""}' });   // 실제 키 파일과 상관없이 시험해요
    if (url.startsWith(origin)) return route.continue();
    requests.push(url); return route.abort();
  });
  const page = await context.newPage();
  page.on('pageerror', e => errors.push(e.message));
  if (init) await page.addInitScript(init);
  await page.goto(origin + '/' + [ios ? 'iosPreview=1' : '', query].filter(Boolean).reduce((s, p, i) => s + (i ? '&' : '?') + p, ''));
  await page.waitForFunction(() => { const g = document.getElementById('gate'); return g && !g.hidden && g.textContent.trim().length > 0; });
  return { page, requests, errors, origin, close: async () => { await browser.close(); server.close(); } };
}

export async function enterSample(page) {
  await page.evaluate(() => enterDemo());
  await page.waitForFunction(() => DEMO && photos.length > 0 && document.getElementById('gate').hidden);
}
