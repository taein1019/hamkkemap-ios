// App Store 소개용 스크린샷: 샘플 화면에 AI 시험 사진을 넣어 찍고, 다섯 장이 이어지는 파노라마(1206×2622 × 5)로 만든다.
// 실행: node scripts/make-store-shots.mjs   (먼저 npm run build:www)
// 사진: ../Hamkkehaljido_GPS_Photos (AI 생성 데모 사진, 대표님이 스토어 화면에 쓰기로 함)
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, extname, normalize, sep, basename } from 'node:path';
import { chromium } from 'playwright';

const here = p => fileURLToPath(new URL(p, import.meta.url));
const WWW = normalize(here('../www') + sep);
const PHOTOS = normalize(here('../../Hamkkehaljido_GPS_Photos') + sep);
const BASE = here('../../스토어자료/앱스토어/스크린샷/');
const OUT = join(BASE, '최종_1.1');   // 보라 한 가지 색 배경에 기울어진 폰이 장 사이에 걸쳐요 (2026-12-04 대표님 선택)
const RAW = join(OUT, '원본캡처');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const AI = [   // 파일, 위도, 경도 (photo_locations.csv)
  ['Busan/01_Busan_GPS.jpg', 35.1587, 129.1604], ['Busan/02_Busan_GPS.jpg', 35.0975, 129.0106],
  ['Jeju/03_Jeju_GPS.jpg', 33.4595, 126.9407], ['Jeju/04_Jeju_GPS.jpg', 33.543, 126.6693],
  ['Gyeongju/05_Gyeongju_GPS.jpg', 35.8347, 129.219], ['Gyeongju/06_Gyeongju_GPS.jpg', 35.829, 129.2179],
  ['Seoul/07_Seoul_GPS.jpg', 37.5445, 127.0374], ['Seoul/08_Seoul_GPS.jpg', 37.5284, 126.9347],
  ['Gangneung/09_Gangneung_GPS.jpg', 37.7726, 128.9485], ['Gangneung/10_Gangneung_GPS.jpg', 37.8068, 128.9095],
  ['Jeonju/11_Jeonju_GPS.jpg', 35.8152, 127.153], ['Jeonju/12_Jeonju_GPS.jpg', 35.8151, 127.1499]];
// 화면(go), 파일 이름, 작은 윗줄, 제목 두 줄
const SLIDES = [
  { go: 'map', name: '01_지도', kicker: '함께할지도', title: ['사진으로 채우는', '우리 여행 지도'] },
  { go: 'course', name: '02_코스받기', kicker: '어디 갈지 고민될 때', title: ['안 가 본 곳으로', '하루 코스를'] },
  { go: 'pin', name: '03_코스지도', kicker: '번호만 누르면', title: ['식당·카페까지', '한 번에'] },
  { go: 'records', name: '04_기록', kicker: '추억이 흩어지지 않게', title: ['여행별로', '깔끔하게 남아요'] },
  { go: 'dday', name: '05_기념일', kicker: '둘이 함께 쓰는 지도', title: ['기념일도', '잊지 않게'] }];
const W = 1206, H = 2622, SCREEN_W = 402, SCREEN_H = 874, BAND = 54, FOOT = 30;   // 화면 논리 크기 402×874, 위 54 는 시계·다이내믹 아일랜드 띠

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file;
  if (path.startsWith('/__ai/')) file = normalize(join(PHOTOS, path.slice(6)));
  else if (path.startsWith('/__raw/')) file = normalize(join(RAW, path.slice(7)));
  else file = normalize(join(WWW, path === '/' ? 'index.html' : path));
  try { if (![WWW, PHOTOS, normalize(RAW + sep)].some(r => file.startsWith(r))) throw 0; const body = await readFile(file); res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ channel: 'msedge' });
try {
  await mkdir(RAW, { recursive: true });
  // 지도 그림과 길 모양만 바깥에서 받아요 (샘플의 공개 장소 좌표만 나가요)
  const OK = /^https:\/\/(tile\.openstreetmap\.de|router\.project-osrm\.org)\//;
  // 1) 샘플 화면에 AI 사진을 넣어 앱 화면을 찍는다 (402×820, 위 띠 54 는 아래에서 따로 그려요)
  const ctx = await browser.newContext({ viewport: { width: SCREEN_W, height: SCREEN_H - BAND - FOOT }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, serviceWorkers: 'block', locale: 'ko-KR' });
  await ctx.route('**/*', r => r.request().url().startsWith(origin) || OK.test(r.request().url()) ? r.continue() : r.abort());
  const page = await ctx.newPage();
  const errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(origin + '/?iosPreview=1');
  await page.waitForFunction(() => { const g = document.getElementById('gate'); return g && !g.hidden && g.textContent.trim().length > 0; });
  await page.evaluate(() => enterDemo());
  await page.waitForFunction(() => DEMO && photos.length > 0 && document.getElementById('gate').hidden);
  await page.evaluate(({ AI }) => {
    document.getElementById('demoBar').hidden = true; document.body.classList.remove('demo');
    const near = p => AI.map(a => ({ a, d: Math.hypot(a[1] - p.lat, (a[2] - p.lon) * 0.85) })).sort((x, y) => x.d - y.d);
    const used = new Set();
    const seen = new Set(), heads = photos.filter(p => p.tripId && !seen.has(p.tripId) && seen.add(p.tripId)), rest = photos.filter(p => !heads.includes(p));   // 여행마다 첫 사진(목록의 대표 사진)이 그 지역 사진이 되게 먼저 고른다
    [...heads, ...rest].forEach(p => { const sorted = near(p), pick = (sorted.find(x => !used.has(x.a[0])) || sorted[0]).a; used.add(pick[0]); const u = '/__ai/' + pick[0]; p.urls = { blob: u, thumb: u }; });
    renderHeader(); renderMap(); renderPanel();
  }, { AI });
  await page.waitForTimeout(2500);
  const open = {
    map: () => { filterTrip = ''; tab = 'home'; renderPanel(); renderMap(); fitAll(); },
    course: () => { tab = 'course'; renderPanel(); },
    pin: () => { document.querySelector('#panel .crActs [data-a="map"]').click(); },
    records: () => { courseOnMap = null; filterTrip = ''; recView = 'trips'; tab = 'trips'; renderPanel(); renderMap(); document.getElementById('panel').scrollTop = 0; },
    dday: () => { tab = 'dday'; renderPanel(); document.getElementById('panel').scrollTop = 0; }
  };
  for (const s of SLIDES) {
    await page.evaluate(`(${open[s.go].toString()})()`);
    if (s.go === 'course') {
      await page.waitForSelector('#panel .crCard .crMap .crPin', { timeout: 40000 });
      await page.evaluate(() => { const pn = document.getElementById('panel'), card = document.querySelector('#panel .crCard'); pn.scrollTop += card.getBoundingClientRect().top - pn.getBoundingClientRect().top - 8; });
    }
    if (s.go === 'pin') {   // 추천 카페가 붙은 번호를 연다
      await page.waitForTimeout(3000);
      await page.evaluate(() => { const m = []; routeLayer.eachLayer(l => { if (l.getPopup && l.getPopup()) m.push(l); }); const i = courseOnMap.pts.map(p => (p.near || []).length).lastIndexOf(Math.max(...courseOnMap.pts.map(p => (p.near || []).length))); m[i].openPopup(); });
    }
    await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(4500);
    await page.screenshot({ path: join(RAW, s.name + '.png') }); console.log('화면', s.name);
  }
  console.log('페이지 오류', errors);
  await ctx.close();

  // 2) 다섯 장이 한 배경으로 이어지는 한 장의 긴 그림을 만들고, 장마다 잘라 저장한다
  const uri = async (file, type) => `data:image/${type};base64,${(await readFile(file)).toString('base64')}`;
  const raw = {};
  for (const s of SLIDES) raw[s.go] = await uri(join(RAW, s.name + '.png'), 'png');
  // 아이폰 틀 (원본 캡처 1206×2370 을 화면에 넣고, 아래는 장 밖으로 잘려요)
  const phone = (src, left, top, rot) => { const w = 920, k = w / 880, sw = 850 * k; return `<div style="position:absolute;left:${left}px;top:${top}px;transform:rotate(${rot}deg);width:${w}px;height:${1830 * k}px;background:#16131f;border-radius:${130 * k}px;padding:${15 * k}px;box-shadow:0 ${50 * k}px ${110 * k}px rgba(25,8,70,.35)"><div style="position:relative;width:${sw}px;height:${1800 * k}px;border-radius:${115 * k}px;overflow:hidden;background:#fff"><img src="${src}" style="position:absolute;left:0;top:${100 * k}px;width:${sw}px"><div style="position:absolute;left:${sw / 2 - 115 * k}px;top:${24 * k}px;width:${230 * k}px;height:${66 * k}px;border-radius:${40 * k}px;background:#000"></div><div style="position:absolute;left:${74 * k}px;top:${36 * k}px;font:700 ${36 * k}px system-ui;color:#111">9:41</div></div></div>`; };
  const photo = async (f, left, top, rot) => `<div style="position:absolute;left:${left}px;top:${top}px;transform:rotate(${rot}deg);width:330px;background:#fff;padding:18px 18px 54px;border-radius:16px;box-shadow:0 30px 60px rgba(20,5,60,.35)"><img src="${await uri(join(PHOTOS, f), 'jpeg')}" style="width:100%;height:294px;object-fit:cover;border-radius:6px;display:block"></div>`;
  const heads = SLIDES.map((s, i) => `<div style="position:absolute;left:${W * i}px;width:${W}px;top:170px;text-align:center"><div style="font-size:52px;font-weight:600;color:#ded4ff;letter-spacing:-1px">${s.kicker}</div><div style="font-size:124px;font-weight:800;line-height:1.22;letter-spacing:-5px;color:#fff;margin-top:26px">${s.title.join('<br>')}</div></div>`).join('');
  const n = SLIDES.length, wave = SLIDES.map((_, i) => i % 2 ? `S ${W * i + 900} 700, ${W * i + 1300} 1500` : `S ${W * i + 700} 2300, ${W * i + 1300} 1500`).join(' ');
  const body = `<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0}body{font-family:'Pretendard','Noto Sans KR','Malgun Gothic',sans-serif;word-break:keep-all}</style>
  <div style="position:relative;width:${W * n}px;height:${H}px;overflow:hidden;background:repeating-linear-gradient(90deg,#6a4fd0 0px,#8d74e4 ${W * 1.5}px,#6a4fd0 ${W * 3}px)">
  <svg style="position:absolute;left:0;top:0" width="${W * n}" height="${H}" fill="none"><path d="M-50 1500 C 300 900, 600 900, 900 1500 ${wave}" stroke="#fff" stroke-opacity=".35" stroke-width="18" stroke-linecap="round" stroke-dasharray="2 46"/></svg>
  ${heads}
  ${phone(raw.map, 420, 820, 14)}
  ${phone(raw.course, 1810, 860, -12)}
  ${phone(raw.pin, 2660, 1080, 9)}
  ${phone(raw.records, 4080, 820, 12)}
  ${phone(raw.dday, 5090, 1120, -8)}
  ${await photo('Gangneung/09_Gangneung_GPS.jpg', 60, 900, -10)}
  ${await photo('Jeju/03_Jeju_GPS.jpg', 90, 1980, 8)}
  ${await photo('Busan/02_Busan_GPS.jpg', 3480, 1650, -8)}
  ${await photo('Jeonju/11_Jeonju_GPS.jpg', 3740, 2120, 7)}
  </div>`;
  await mkdir(OUT, { recursive: true });
  const comp = await (await browser.newContext({ viewport: { width: W * n, height: H }, deviceScaleFactor: 1 })).newPage();
  await comp.setContent(body); await comp.evaluate(() => Promise.all([...document.images].map(i => i.decode()))); await comp.waitForTimeout(800);
  for (const [i, s] of SLIDES.entries()) { await comp.screenshot({ path: join(OUT, s.name + '.png'), clip: { x: W * i, y: 0, width: W, height: H } }); console.log('완성', s.name); }
} finally { await browser.close(); server.close(); }
