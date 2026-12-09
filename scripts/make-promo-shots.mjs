// 홍보용 모바일 기능 소개 이미지(1080×1920): 지금 앱의 샘플 화면에 AI 시험 사진을 넣어 찍고, 기능마다 한 장씩 만든다.
// 실행: node scripts/make-promo-shots.mjs   (먼저 npm run build:www)
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, extname, normalize, sep } from 'node:path';
import { chromium } from 'playwright';

const here = p => fileURLToPath(new URL(p, import.meta.url));
const WWW = normalize(here('../www') + sep), PHOTOS = normalize(here('../../Hamkkehaljido_GPS_Photos') + sep);
const OUT = here('../../홍보자료/모바일_기능소개/'), RAW = join(OUT, '원본캡처');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const AI = [   // 파일, 위도, 경도 (photo_locations.csv)
  ['Busan/01_Busan_GPS.jpg', 35.1587, 129.1604], ['Busan/02_Busan_GPS.jpg', 35.0975, 129.0106],
  ['Jeju/03_Jeju_GPS.jpg', 33.4595, 126.9407], ['Jeju/04_Jeju_GPS.jpg', 33.543, 126.6693],
  ['Gyeongju/05_Gyeongju_GPS.jpg', 35.8347, 129.219], ['Gyeongju/06_Gyeongju_GPS.jpg', 35.829, 129.2179],
  ['Seoul/07_Seoul_GPS.jpg', 37.5445, 127.0374], ['Seoul/08_Seoul_GPS.jpg', 37.5284, 126.9347],
  ['Gangneung/09_Gangneung_GPS.jpg', 37.7726, 128.9485], ['Gangneung/10_Gangneung_GPS.jpg', 37.8068, 128.9095],
  ['Jeonju/11_Jeonju_GPS.jpg', 35.8152, 127.153], ['Jeonju/12_Jeonju_GPS.jpg', 35.8151, 127.1499]];
const W = 1080, H = 1920;
const SLIDES = [
  { go: 'map', name: '01_사진지도', kicker: '사진을 올리면', title: ['지도가 사진으로', '채워져요'] },
  { go: 'widget', name: '02_홈화면위젯', kicker: '아이폰 홈 화면 위젯', title: ['앱을 열지 않아도', '우리 지도를'] },
  { go: 'course', name: '03_코스추천', kicker: '어디 갈지 고민될 때', title: ['안 가 본 곳으로', '하루 코스를'] },
  { go: 'pin', name: '04_식당카페', kicker: '번호만 누르면', title: ['근처 식당·카페까지', '한 번에'] },
  { go: 'records', name: '05_여행기록', kicker: '추억이 흩어지지 않게', title: ['여행별로', '알아서 묶여요'] },
  { go: 'dday', name: '06_기념일', kicker: '연인·친구·가족', title: ['함께한 날도', '기념일도'] }];

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const ai = path.startsWith('/__ai/');
  const file = normalize(join(ai ? PHOTOS : WWW, ai ? path.slice(6) : path === '/' ? 'index.html' : path));
  try { if (![WWW, PHOTOS].some(r => file.startsWith(r))) throw 0; const body = await readFile(file); res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(body); } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ channel: 'msedge' });
try {
  await mkdir(RAW, { recursive: true });
  const OK = /^https:\/\/(tile\.openstreetmap\.de|router\.project-osrm\.org)\//;   // 샘플의 공개 장소 좌표만 나가요
  const ctx = await browser.newContext({ viewport: { width: 402, height: 790 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, serviceWorkers: 'block', locale: 'ko-KR' });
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
    const used = new Set(), seen = new Set(), heads = photos.filter(p => p.tripId && !seen.has(p.tripId) && seen.add(p.tripId)), rest = photos.filter(p => !heads.includes(p));
    [...heads, ...rest].forEach(p => { const s = near(p), pick = (s.find(x => !used.has(x.a[0])) || s[0]).a; used.add(pick[0]); const u = '/__ai/' + pick[0]; p.urls = { blob: u, thumb: u }; });
    renderHeader(); renderMap(); renderPanel();
  }, { AI });
  await page.waitForTimeout(2500);
  const data = await page.evaluate(async () => {
    const blobs = await buildWidgetImages(widgetPlan(), () => false);
    const toUrl = b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); });
    return { images: await Promise.all(blobs.map(toUrl)), days: dNum(ymd(new Date())), accent: THEME.accent };
  });
  const open = {
    map: () => { filterTrip = ''; tab = 'home'; renderPanel(); renderMap(); fitAll(); },
    course: () => { tab = 'course'; renderPanel(); },
    pin: () => { document.querySelector('#panel .crMenu [data-a="map"]').click(); },
    records: () => { courseOnMap = null; filterTrip = ''; recView = 'trips'; tab = 'trips'; renderPanel(); renderMap(); document.getElementById('panel').scrollTop = 0; },
    dday: () => { tab = 'dday'; renderPanel(); document.getElementById('panel').scrollTop = 0; }
  };
  for (const s of SLIDES.filter(x => x.go !== 'widget')) {
    await page.evaluate(`(${open[s.go].toString()})()`);
    if (s.go === 'course') {
      await page.waitForSelector('#panel .crCard .crMap', { timeout: 40000 });
      await page.waitForTimeout(3000);
      await page.evaluate(() => { const pn = document.getElementById('panel'), card = document.querySelector('#panel .crCard'); pn.scrollTop += card.getBoundingClientRect().top - pn.getBoundingClientRect().top - 8; });
    }
    if (s.go === 'pin') {
      await page.waitForTimeout(3000);
      await page.evaluate(() => { const m = []; routeLayer.eachLayer(l => { if (l.getPopup && l.getPopup()) m.push(l); }); const n = courseOnMap.pts.map(p => (p.near || []).length); m[n.lastIndexOf(Math.max(...n))].openPopup(); });
    }
    await page.evaluate(() => document.fonts.ready); await page.waitForTimeout(4500);
    await page.screenshot({ path: join(RAW, s.name + '.png') }); console.log('화면', s.name);
  }
  console.log('위젯 그림', data.images.length, '페이지 오류', errors);
  await ctx.close();
  const days = data.days.toLocaleString('en-US') + '일', heart = '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="#fff"><path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 2.7 5 6 5c2 0 3.4 1 4.2 2.4h3.6C14.6 6 16 5 18 5c3.3 0 5.1 3.4 3.6 6.8C19.5 16.4 12 21 12 21z"/></svg>';
  const pill = (k, accent) => `<div style="position:absolute;right:${28 * k}px;bottom:${28 * k}px;background:${accent};color:#fff;border-radius:999px;padding:${16 * k}px ${30 * k}px;display:flex;align-items:center;gap:${10 * k}px;font:800 ${42 * k}px system-ui">${heart.replace('1em', 36 * k + 'px').replace('1em', 36 * k + 'px')}${days}</div>`;
  const widget = (img, w, h, k) => `<div style="position:relative;width:${w}px;height:${h}px;border-radius:${88 * k}px;background:#e6dfff;overflow:hidden;box-shadow:0 ${24 * k}px ${60 * k}px rgba(30,10,90,.25);display:flex;align-items:center;justify-content:center"><img src="${img}" style="max-width:100%;max-height:100%">${pill(k, data.accent)}</div>`;

  await mkdir(OUT, { recursive: true });
  const comp = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
  const shell = (s, inner) => `<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0}body{font-family:'Pretendard','Noto Sans KR','Malgun Gothic',sans-serif;word-break:keep-all}</style>
  <div style="position:relative;width:${W}px;height:${H}px;overflow:hidden;background:#6f55d3">
   <div style="position:absolute;left:0;width:${W}px;top:76px;text-align:center"><div style="font-size:38px;font-weight:600;color:#ded4ff">${s.kicker}</div><div style="font-size:84px;font-weight:800;line-height:1.2;letter-spacing:-3px;color:#fff;margin-top:14px">${s.title.join('<br>')}</div></div>
   <div style="position:absolute;left:190px;top:420px;width:700px;height:1452px;background:#16131f;border-radius:100px;padding:14px;box-shadow:0 36px 80px rgba(25,8,70,.4)">
    <div style="position:relative;width:672px;height:1424px;border-radius:88px;overflow:hidden;background:#fff">${inner}
     <div style="position:absolute;left:238px;top:18px;width:196px;height:54px;border-radius:30px;background:#000"></div>
     <div style="position:absolute;left:58px;top:28px;font:700 28px system-ui;color:#111">9:41</div>
    </div></div>
   <div style="position:absolute;left:0;width:${W}px;bottom:0;height:0"></div>
  </div>`;
  for (const s of SLIDES) {
    let inner;
    if (s.go === 'widget') inner = `<div style="position:absolute;inset:0;background:linear-gradient(160deg,#d8ccfb,#b9a6f2 55%,#a28ae8)"></div><div style="position:absolute;left:45px;top:150px">${widget(data.images[0], 582, 604, 1.1)}</div><div style="position:absolute;left:45px;top:786px">${widget(data.images[Math.min(1, data.images.length - 1)], 281, 281, 0.53)}</div>`;
    else inner = `<img src="data:image/png;base64,${(await readFile(join(RAW, s.name + '.png'))).toString('base64')}" style="position:absolute;left:0;top:90px;width:672px">`;
    await comp.setContent(shell(s, inner)); await comp.evaluate(() => Promise.all([...document.images].map(i => i.decode()))); await comp.waitForTimeout(400);
    await comp.screenshot({ path: join(OUT, s.name + '.png') }); console.log('완성', s.name);
  }
  // 밝은 보라 배경판(대표님이 보내 주신 시안 모양): 같은 화면을 다른 틀에 넣어요
  const light = async (name, src, kicker, title) => {
    await comp.setContent(`<!doctype html><meta charset="utf-8"><style>*{box-sizing:border-box;margin:0}body{font-family:'Pretendard','Noto Sans KR','Malgun Gothic',sans-serif;word-break:keep-all}</style>
    <div style="position:relative;width:${W}px;height:${H}px;overflow:hidden;background:#ece6ff">
     <div style="position:absolute;left:0;width:${W}px;top:70px;text-align:center"><span style="display:inline-block;background:#5b3fd0;color:#fff;font-size:40px;font-weight:700;padding:10px 38px;border-radius:999px">${kicker}</span><div style="font-size:96px;font-weight:800;line-height:1.2;letter-spacing:-4px;color:#3a22a0;margin-top:26px">${title.join('<br>')}</div></div>
     <div style="position:absolute;left:190px;top:450px;width:700px;height:1432px;background:#fff;border:6px solid #14121c;border-radius:100px;padding:10px;box-shadow:0 30px 70px rgba(70,40,160,.28)">
      <div style="position:relative;width:670px;height:1398px;border-radius:88px;overflow:hidden;background:#fff"><img src="data:image/png;base64,${(await readFile(src)).toString('base64')}" style="position:absolute;left:0;top:78px;width:670px">
       <div style="position:absolute;left:237px;top:18px;width:196px;height:54px;border-radius:30px;background:#000"></div><div style="position:absolute;left:58px;top:28px;font:700 28px system-ui;color:#111">9:41</div></div></div></div>`);
    await comp.evaluate(() => Promise.all([...document.images].map(i => i.decode()))); await comp.waitForTimeout(400);
    await comp.screenshot({ path: join(OUT, name + '.png') }); console.log('완성', name);
  };
  await light('04b_식당카페_밝은판', join(RAW, '04_식당카페.png'), '번호만 누르면', ['근처 식당·카페까지', '한 번에']);
  // 한눈에 보는 모음 그림
  const all = await Promise.all(SLIDES.map(async s => `<img src="data:image/png;base64,${(await readFile(join(OUT, s.name + '.png'))).toString('base64')}" style="width:360px;border-radius:18px">`));
  await comp.setViewportSize({ width: 1140, height: 1320 });
  await comp.setContent(`<body style="margin:0;background:#fff;display:grid;grid-template-columns:repeat(3,360px);gap:15px;padding:15px">${all.join('')}</body>`);
  await comp.evaluate(() => Promise.all([...document.images].map(i => i.decode())));
  await comp.screenshot({ path: join(OUT, '00_한눈에.png') }); console.log('완성 00_한눈에');
} finally { await browser.close(); server.close(); }
