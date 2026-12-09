// App Store 용 "홈 화면 위젯" 스크린샷 한 장(1206×2622). 샘플 데이터와 AI 시험 사진으로, 앱이 위젯용으로 만드는 그림을 그대로 받아 홈 화면 틀에 넣는다.
// 실행: node scripts/make-widget-shot.mjs   (먼저 npm run build:www)
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, extname, normalize, sep } from 'node:path';
import { chromium } from 'playwright';

const here = p => fileURLToPath(new URL(p, import.meta.url));
const WWW = normalize(here('../www') + sep), PHOTOS = normalize(here('../../Hamkkehaljido_GPS_Photos') + sep);
const OUT = here('../../스토어자료/앱스토어/스크린샷/최종_1.3/');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const AI = [['Busan/01_Busan_GPS.jpg', 35.1587, 129.1604], ['Busan/02_Busan_GPS.jpg', 35.0975, 129.0106], ['Jeju/03_Jeju_GPS.jpg', 33.4595, 126.9407], ['Jeju/04_Jeju_GPS.jpg', 33.543, 126.6693], ['Gyeongju/05_Gyeongju_GPS.jpg', 35.8347, 129.219], ['Gyeongju/06_Gyeongju_GPS.jpg', 35.829, 129.2179], ['Seoul/07_Seoul_GPS.jpg', 37.5445, 127.0374], ['Seoul/08_Seoul_GPS.jpg', 37.5284, 126.9347], ['Gangneung/09_Gangneung_GPS.jpg', 37.7726, 128.9485], ['Gangneung/10_Gangneung_GPS.jpg', 37.8068, 128.9095], ['Jeonju/11_Jeonju_GPS.jpg', 35.8152, 127.153], ['Jeonju/12_Jeonju_GPS.jpg', 35.8151, 127.1499]];
const W = 1206, H = 2622;

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const file = normalize(join(path.startsWith('/__ai/') ? PHOTOS : WWW, path.startsWith('/__ai/') ? path.slice(6) : path === '/' ? 'index.html' : path));
  try { if (![WWW, PHOTOS].some(r => file.startsWith(r))) throw 0; const body = await readFile(file); res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(body); } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ channel: 'msedge' });
try {
  const ctx = await browser.newContext({ viewport: { width: 402, height: 820 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true, serviceWorkers: 'block', locale: 'ko-KR' });
  await ctx.route('**/*', r => r.request().url().startsWith(origin) ? r.continue() : r.abort());
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(origin + '/?iosPreview=1');
  await page.waitForFunction(() => { const g = document.getElementById('gate'); return g && !g.hidden && g.textContent.trim().length > 0; });
  await page.evaluate(() => enterDemo());
  await page.waitForFunction(() => DEMO && photos.length > 0 && document.getElementById('gate').hidden);
  const data = await page.evaluate(async ({ AI }) => {
    const near = p => AI.map(a => ({ a, d: Math.hypot(a[1] - p.lat, (a[2] - p.lon) * 0.85) })).sort((x, y) => x.d - y.d);
    const used = new Set();
    photos.forEach(p => { const s = near(p), pick = (s.find(x => !used.has(x.a[0])) || s[0]).a; used.add(pick[0]); const u = '/__ai/' + pick[0]; p.urls = { blob: u, thumb: u }; });
    if (!cfg.anniv) cfg.anniv = '2023-02-14';
    const blobs = await buildWidgetImages(widgetPlan(), () => false);
    const toUrl = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
    return { images: await Promise.all(blobs.map(toUrl)), days: dNum(ymd(new Date())), accent: THEME.accent };
  }, { AI });
  console.log('위젯 그림', data.images.length, '장, 함께한 날', data.days, '페이지 오류', errors);
  const days = data.days.toLocaleString('en-US') + '일', heart = '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="#fff"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.7 5 6 5c2 0 3.4 1 4.2 2.4h3.6C14.6 6 16 5 18 5c3.3 0 5.1 3.4 3.6 6.8C19.5 16.4 12 21 12 21z"/></svg>';
  const pill = (k, accent) => `<div style="position:absolute;right:${28 * k}px;bottom:${28 * k}px;background:${accent};color:#fff;border-radius:999px;padding:${16 * k}px ${30 * k}px;display:flex;align-items:center;gap:${10 * k}px;font:800 ${42 * k}px system-ui">${heart.replace('1em', 36 * k + 'px').replace('1em', 36 * k + 'px')}${days}</div>`;
  const widget = (img, w, h, k) => `<div style="position:relative;width:${w}px;height:${h}px;border-radius:${88 * k}px;background:#e6dfff;overflow:hidden;box-shadow:0 ${24 * k}px ${60 * k}px rgba(30,10,90,.25);display:flex;align-items:center;justify-content:center"><img src="${img}" style="max-width:100%;max-height:100%">${pill(k, data.accent)}</div>`;
  // 1.1 다섯 장(make-store-shots.mjs)의 여섯 번째 장: 같은 보라 배경·점선 길·기울어진 폰·폴라로이드
  const uri = async (file, type) => `data:image/${type};base64,${(await readFile(file)).toString('base64')}`;
  const photo = async (f, left, top, rot) => `<div style="position:absolute;left:${left}px;top:${top}px;transform:rotate(${rot}deg);width:330px;background:#fff;padding:18px 18px 54px;border-radius:16px;box-shadow:0 30px 60px rgba(20,5,60,.35)"><img src="${await uri(join(PHOTOS, f), 'jpeg')}" style="width:100%;height:294px;object-fit:cover;border-radius:6px;display:block"></div>`;
  const N = 6, X = W * 5;
  const wave = Array.from({ length: N }, (_, i) => i % 2 ? `S ${W * i + 900} 700, ${W * i + 1300} 1500` : `S ${W * i + 700} 2300, ${W * i + 1300} 1500`).join(' ');
  const html = `<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0}body{font-family:'Pretendard','Noto Sans KR','Malgun Gothic',sans-serif;word-break:keep-all}</style>
  <div style="position:relative;width:${W * N}px;height:${H}px;overflow:hidden;background:repeating-linear-gradient(90deg,#6a4fd0 0px,#8d74e4 ${W * 1.5}px,#6a4fd0 ${W * 3}px)">
   <svg style="position:absolute;left:0;top:0" width="${W * N}" height="${H}" fill="none"><path d="M-50 1500 C 300 900, 600 900, 900 1500 ${wave}" stroke="#fff" stroke-opacity=".35" stroke-width="18" stroke-linecap="round" stroke-dasharray="2 46"/></svg>
   <div style="position:absolute;left:${X}px;width:${W}px;top:170px;text-align:center"><div style="font-size:52px;font-weight:600;color:#ded4ff;letter-spacing:-1px">앱을 열지 않아도</div><div style="font-size:124px;font-weight:800;line-height:1.22;letter-spacing:-5px;color:#fff;margin-top:26px">홈 화면에서<br>우리 지도를</div></div>
   <div style="position:absolute;left:${X + 230}px;top:830px;transform:rotate(-9deg);width:920px;height:2100px;background:#16131f;border-radius:135px;padding:15px;box-shadow:0 53px 117px rgba(25,8,70,.35)">
    <div style="position:relative;width:890px;height:2070px;border-radius:120px;overflow:hidden;background:linear-gradient(160deg,#d8ccfb,#b9a6f2 55%,#a28ae8)">
     <div style="position:absolute;left:300px;top:24px;width:290px;height:70px;border-radius:40px;background:#000"></div>
     <div style="position:absolute;left:76px;top:36px;font:700 38px system-ui;color:#111">9:41</div>
     <div style="position:absolute;left:60px;top:190px">${widget(data.images[0], 770, 800, 1.45)}</div>
     <div style="position:absolute;left:60px;top:1030px">${widget(data.images[Math.min(1, data.images.length - 1)], 372, 372, 0.7)}</div>
    </div>
   </div>
   ${await photo('Gangneung/09_Gangneung_GPS.jpg', X + 40, 1980, -8)}
   ${await photo('Jeju/03_Jeju_GPS.jpg', X + 860, 960, 9)}
  </div>`;
  await mkdir(OUT, { recursive: true });
  const comp = await (await browser.newContext({ viewport: { width: W * 6, height: H }, deviceScaleFactor: 1 })).newPage();
  await comp.setContent(html); await comp.evaluate(() => Promise.all([...document.images].map(i => i.decode()))); await comp.waitForTimeout(500);
  await comp.screenshot({ path: join(OUT, '06_위젯.png'), clip: { x: W * 5, y: 0, width: W, height: H } }); console.log('완성 06_위젯');
} finally { await browser.close(); server.close(); }
