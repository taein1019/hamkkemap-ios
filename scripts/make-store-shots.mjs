// App Store 소개용 스크린샷: 샘플 화면에 AI 시험 사진을 넣어 찍고, 아이폰 틀과 문구를 입혀 1206×2622 로 만든다.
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
const OUT = join(BASE, '최종_1.1');   // 큰 문구 + 아래로 잘린 폰 + 튀어나온 카드
const RAW = join(OUT, '원본캡처');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' };
const AI = [   // 파일, 위도, 경도 (photo_locations.csv)
  ['Busan/01_Busan_GPS.jpg', 35.1587, 129.1604], ['Busan/02_Busan_GPS.jpg', 35.0975, 129.0106],
  ['Jeju/03_Jeju_GPS.jpg', 33.4595, 126.9407], ['Jeju/04_Jeju_GPS.jpg', 33.543, 126.6693],
  ['Gyeongju/05_Gyeongju_GPS.jpg', 35.8347, 129.219], ['Gyeongju/06_Gyeongju_GPS.jpg', 35.829, 129.2179],
  ['Seoul/07_Seoul_GPS.jpg', 37.5445, 127.0374], ['Seoul/08_Seoul_GPS.jpg', 37.5284, 126.9347],
  ['Gangneung/09_Gangneung_GPS.jpg', 37.7726, 128.9485], ['Gangneung/10_Gangneung_GPS.jpg', 37.8068, 128.9095],
  ['Jeonju/11_Jeonju_GPS.jpg', 35.8152, 127.153], ['Jeonju/12_Jeonju_GPS.jpg', 35.8151, 127.1499]];
// 화면(go), 파일 이름, 작은 윗줄, 제목, 배경색 3개, 튀어나온 카드(사진/글/위치)
const SLIDES = [
  { go: 'map', name: '01_지도', kicker: '사진 한 장이면 충분해요', title: ['사진을 올리면', '지도가 채워져요'], bg: ['#efeafd', '#c6b6f5', '#7357cf'], chip: { photo: 'Busan/01_Busan_GPS.jpg', text: '사진 속 위치로 자동 표시', x: 40, y: 2060, rot: -5 } },
  { go: 'course', name: '02_코스받기', kicker: '어디 갈지 고민될 때', title: ['안 가 본 곳으로', '하루 코스를'], bg: ['#e0efff', '#a9ccff', '#3f6fd0'], chip: { text: '이동시간까지 한눈에', x: 610, y: 2130, rot: 4 } },
  { go: 'pin', name: '03_코스지도', kicker: '지도에서 바로 확인', title: ['번호를 누르면', '식당·카페까지'], bg: ['#ddf6ee', '#9fe0c8', '#23936f'], chip: { text: '누르면 지도 검색으로', x: 90, y: 2300, rot: -4 } },
  { go: 'records', name: '04_기록', kicker: '추억이 흩어지지 않게', title: ['여행별로', '깔끔하게 남아요'], bg: ['#fff0d8', '#ffd08a', '#c77712'], chip: { photo: 'Jeju/03_Jeju_GPS.jpg', text: '여행 한 묶음', x: 60, y: 2330, rot: -4 } },
  { go: 'dday', name: '05_기념일', kicker: '둘이 함께 쓰는 지도', title: ['기념일도', '잊지 않게'], bg: ['#ffe6ef', '#ffb3cd', '#d0487c'], chip: { text: '다가오는 날을 한눈에', x: 640, y: 2200, rot: 4 } }];
const W = 1206, H = 2622, K = 2.62, SCREEN_W = 402, SCREEN_H = 874, BAND = 54, FOOT = 30;   // 화면 논리 크기 402×874, 위 54 는 시계·다이내믹 아일랜드 띠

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

  // 2) 아이폰 틀과 문구를 입혀 합친다
  const BEZEL = 13, PHONE_W = Math.round(SCREEN_W * K) + BEZEL * 2, PHONE_H = Math.round(SCREEN_H * K) + BEZEL * 2, PX = Math.round((W - PHONE_W) / 2), PY = 600;   // 폰 아래쪽이 화면 밖으로 잘려요
  const html = s => `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/vendor/fonts.css"><style>
  *{box-sizing:border-box;margin:0}body{width:${W}px;height:${H}px;overflow:hidden;font-family:'Pretendard','Malgun Gothic',system-ui,sans-serif;font-weight:700;background:linear-gradient(165deg,${s.bg[0]} 0%,${s.bg[1]} 55%,${s.bg[2]} 100%);position:relative}
  .k{position:absolute;left:0;right:0;top:110px;text-align:center;font-size:50px;letter-spacing:3px;color:color-mix(in srgb,${s.bg[2]} 45%,#1a1030)}
  .t{position:absolute;left:0;right:0;top:190px;text-align:center;color:#1d1240;font-size:118px;font-weight:800;line-height:1.2;letter-spacing:-4px}
  .t b{color:color-mix(in srgb,${s.bg[2]} 62%,#1a1030);font-weight:800}
  svg.route{position:absolute;left:0;top:0}
  .chip{position:absolute;z-index:5;display:flex;align-items:center;gap:26px;padding:22px 40px 22px 22px;border-radius:64px;background:#fff;color:#1d1240;font-size:50px;white-space:nowrap;box-shadow:0 24px 60px rgba(30,12,80,.35)}
  .chip.nophoto{padding-left:44px}
  .chip img{width:150px;height:150px;border-radius:40px;object-fit:cover}
  .phone{position:absolute;left:${PX}px;top:${PY}px;width:${PHONE_W}px;height:${PHONE_H}px;border-radius:${Math.round(55 * K)}px;background:#15121c;padding:${BEZEL}px;box-shadow:0 40px 90px rgba(53,18,130,.45),inset 0 0 0 3px #3a3446}
  .scr{position:relative;width:${Math.round(SCREEN_W * K)}px;height:${Math.round(SCREEN_H * K)}px;border-radius:${Math.round(47 * K)}px;overflow:hidden;background:#fff}
  .band{position:absolute;left:0;right:0;top:0;height:${Math.round(BAND * K)}px}
  .time{position:absolute;left:${Math.round(34 * K)}px;top:${Math.round(18 * K)}px;font:700 ${Math.round(17 * K)}px/1 system-ui,'Segoe UI',sans-serif;color:#111}
  .ic{position:absolute;right:${Math.round(28 * K)}px;top:${Math.round(19 * K)}px;display:flex;gap:${Math.round(6 * K)}px;align-items:center}
  .island{position:absolute;left:50%;top:${Math.round(11 * K)}px;width:${Math.round(110 * K)}px;height:${Math.round(32 * K)}px;margin-left:${-Math.round(55 * K)}px;border-radius:${Math.round(16 * K)}px;background:#000}
  img.app{position:absolute;left:0;top:${Math.round(BAND * K)}px;width:${Math.round(SCREEN_W * K)}px;height:${Math.round((SCREEN_H - BAND - FOOT) * K)}px}
  .foot{position:absolute;left:0;right:0;bottom:0;height:${Math.round(FOOT * K)}px}
  .home{position:absolute;left:50%;bottom:${Math.round(8 * K)}px;width:${Math.round(134 * K)}px;height:${Math.round(5 * K)}px;margin-left:${-Math.round(67 * K)}px;border-radius:9px;background:#1a1626;opacity:.85}
  </style><div class="k">${s.kicker}</div><div class="t">${s.title.map((l, i) => i ? `<b>${l}</b>` : l).join('<br>')}</div>
  <svg class="route" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" fill="none"><path d="M-40 980 C 220 760, 420 1180, 640 900 S 1040 640, 1260 880" stroke="#fff" stroke-opacity=".75" stroke-width="14" stroke-linecap="round" stroke-dasharray="4 38"/><circle cx="150" cy="880" r="26" fill="#fff" fill-opacity=".9"/><circle cx="1060" cy="720" r="26" fill="#fff" fill-opacity=".9"/><circle cx="640" cy="900" r="18" fill="#fff" fill-opacity=".7"/></svg>
  <div class="phone"><div class="scr"><div class="band" id="band"></div><div class="foot" id="foot"></div><img class="app" id="app" src="/__raw/${s.name}.png"><div class="island"></div>
  <div class="time">9:41</div>
  <div class="ic"><svg width="${Math.round(19 * K)}" height="${Math.round(12 * K)}" viewBox="0 0 19 12"><rect x="0" y="8" width="3" height="4" rx="1" fill="#111"/><rect x="5" y="5" width="3" height="7" rx="1" fill="#111"/><rect x="10" y="2.5" width="3" height="9.5" rx="1" fill="#111"/><rect x="15" y="0" width="3" height="12" rx="1" fill="#111"/></svg>
  <svg width="${Math.round(17 * K)}" height="${Math.round(12 * K)}" viewBox="0 0 17 12"><path d="M8.5 11.2l2.3-2.5a3.3 3.3 0 0 0-4.6 0zM3.7 6.1l1.4 1.5a5.4 5.4 0 0 1 6.8 0l1.4-1.5a7.6 7.6 0 0 0-9.6 0zM.7 3l1.4 1.5a9.9 9.9 0 0 1 12.8 0L16.3 3A12 12 0 0 0 .7 3z" fill="#111"/></svg>
  <svg width="${Math.round(27 * K)}" height="${Math.round(13 * K)}" viewBox="0 0 27 13"><rect x=".5" y=".5" width="22" height="12" rx="3.5" fill="none" stroke="#111" opacity=".4"/><rect x="2" y="2" width="19" height="9" rx="2.2" fill="#111"/><rect x="24" y="4.2" width="2" height="4.6" rx="1" fill="#111" opacity=".5"/></svg></div>
  <div class="home"></div></div></div>
  <div class="chip ${s.chip.photo ? '' : 'nophoto'}" style="left:${s.chip.x}px;top:${s.chip.y}px;transform:rotate(${s.chip.rot}deg)">${s.chip.photo ? `<img src="/__ai/${s.chip.photo}" alt="">` : ''}<span>${s.chip.text}</span></div>
  <script>const i=document.getElementById('app');const f=()=>{const c=document.createElement('canvas');c.width=i.naturalWidth;c.height=i.naturalHeight;const x=c.getContext('2d');x.drawImage(i,0,0);const d=x.getImageData(6,4,1,1).data;document.getElementById('band').style.background='rgb('+d[0]+','+d[1]+','+d[2]+')';const e=x.getImageData(c.width>>1,c.height-3,1,1).data;document.getElementById('foot').style.background='rgb('+e[0]+','+e[1]+','+e[2]+')';document.title='ready'};i.complete?f():i.onload=f;</script>`;
  const comp = await (await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1 })).newPage();
  await comp.route('**/__compose/**', r => r.fulfill({ contentType: 'text/html; charset=utf-8', body: html(SLIDES.find(s => r.request().url().endsWith('/' + encodeURIComponent(s.name)))) }));
  for (const s of SLIDES) {
    await comp.goto(`${origin}/__compose/${encodeURIComponent(s.name)}`);
    await comp.waitForFunction(() => document.title === 'ready'); await comp.evaluate(() => document.fonts.ready); await comp.waitForTimeout(500);
    await mkdir(OUT, { recursive: true }); await comp.screenshot({ path: join(OUT, s.name + '.png') }); console.log('완성', s.name);
  }
} finally { await browser.close(); server.close(); }
