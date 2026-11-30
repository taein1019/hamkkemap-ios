// 가입 전 "샘플 둘러보기"에 쓰는 가짜 데이터를 한 곳에 모아 둔 파일이에요. (앱은 샘플을 열 때만 이 파일을 받아요)
// 여행은 "시작일(며칠 전) + 몇째 날 몇 시"로만 적고, 제목의 "N박 M일"과 날짜는 거기서 자동으로 계산해요.
// 고친 뒤에는 `node --test` (tools/demo/demo-data.test.js)로 일수·시간이 맞는지 확인해요.
(function (root) {
  'use strict';
  const DAY = 864e5;

  // 샘플 여행. kind 는 샘플 그림(바다·노을·마을·야경·산), day 는 0부터 세는 몇째 날, at 은 찍은 시각(24시간)
  const TRIPS = [
    { id: 't_busan', base: '부산', auto: true, startAgo: 12, review: [5, '광안대교 야경은 사랑'], photos: [
      { kind: 'sea', place: '해운대', lat: 35.1587, lon: 129.1604, day: 0, at: '10:40' },
      { kind: 'town', place: '감천문화마을', lat: 35.0963, lon: 129.0088, day: 0, at: '14:20' },
      { kind: 'night', place: '광안대교', lat: 35.1478, lon: 129.1307, day: 0, at: '19:50' },
      { kind: 'sea', place: '송도해수욕장', lat: 35.0759, lon: 129.0170, day: 1, at: '11:10' }] },
    { id: 't_gang', base: '강릉·속초 바다 데이트', auto: false, startAgo: 36, photos: [
      { kind: 'sea', place: '경포대', lat: 37.8056, lon: 128.9082, day: 0, at: '10:30' },
      { kind: 'sunset', place: '안목해변', lat: 37.7728, lon: 128.9490, day: 0, at: '16:40' },
      { kind: 'mountain', place: '설악산', lat: 38.1199, lon: 128.4655, day: 1, at: '11:00' },
      { kind: 'sea', place: '속초 항구', lat: 38.2070, lon: 128.5918, day: 1, at: '15:30' }] },
    { id: 't_jeju', base: '제주', auto: true, startAgo: 80, photos: [
      { kind: 'town', place: '제주 시내', lat: 33.5010, lon: 126.5310, day: 0, at: '13:30' },
      { kind: 'sea', place: '서귀포', lat: 33.2460, lon: 126.5600, day: 1, at: '11:00' },
      { kind: 'sunset', place: '성산일출봉', lat: 33.4580, lon: 126.9425, day: 2, at: '06:40' },
      { kind: 'sea', place: '함덕해수욕장', lat: 33.5430, lon: 126.6690, day: 3, at: '10:30' }] },
    { id: 't_jeon', base: '전주 한옥마을', auto: true, startAgo: 120, photos: [
      { kind: 'town', place: '전주한옥마을', lat: 35.8150, lon: 127.1530, day: 0, at: '11:00' },
      { kind: 'night', place: '전주 야경', lat: 35.8120, lon: 127.1500, day: 0, at: '19:30' }] }
  ];

  const midnight = (now, ago, plus) => { const d = new Date(now - ago * DAY); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + plus); return d; };
  const stamp = (now, t, p) => { const d = midnight(now, t.startAgo, p.day), hm = p.at.split(':').map(Number); d.setHours(hm[0], hm[1], 0, 0); return d.getTime(); };
  const spanDays = t => Math.max.apply(null, t.photos.map(p => p.day)) + 1;
  const title = t => { const n = spanDays(t); return t.auto ? (n > 1 ? t.base + ' ' + (n - 1) + '박 ' + n + '일' : t.base + ' 당일치기') : t.base; };   // "N박 M일"은 날짜에서 계산

  const trips = now => TRIPS.map(t => ({ id: t.id, name: title(t), start: stamp(now, t, t.photos[0]), review: t.review || null }));
  const photos = now => { let i = 0; return TRIPS.flatMap(t => t.photos.map(p => ({ id: 'dp' + i, n: i++, kind: p.kind, place: p.place, lat: p.lat, lon: p.lon, tripId: t.id, takenAt: stamp(now, t, p) }))); };

  // 정합성 검사: 일수 = 마지막 날 - 첫날 + 1, 제목의 박·일, 낮 시간대(6~22시), 시간 순서, 날짜가 건너뛰지 않기
  function validateTrips(list, now) {
    const bad = [], ids = new Set();
    list.forEach(t => {
      if (ids.has(t.id)) bad.push(t.id + ': 같은 번호가 두 번 있어요'); ids.add(t.id);
      if (!t.photos.length) { bad.push(t.id + ': 사진이 없어요'); return; }
      const ps = t.photos.map(p => ({ p: p, at: stamp(now, t, p) }));
      const d0 = new Date(ps[0].at); d0.setHours(0, 0, 0, 0);
      const d1 = new Date(ps[ps.length - 1].at); d1.setHours(0, 0, 0, 0);
      const days = Math.round((d1 - d0) / DAY) + 1;
      const m = title(t).match(/(\d+)박 (\d+)일/);
      if (m && (+m[1] !== days - 1 || +m[2] !== days)) bad.push(t.id + ': 제목 "' + title(t) + '" 과 날짜(' + days + '일)가 달라요');
      const used = new Set(t.photos.map(p => p.day));
      for (let d = 0; d < days; d++) if (!used.has(d)) bad.push(t.id + ': ' + (d + 1) + '일차에 사진이 없어요');
      ps.forEach((x, i) => {
        const dt = new Date(x.at), h = dt.getHours() + dt.getMinutes() / 60;
        if (h < 6 || h > 22) bad.push(t.id + '/' + x.p.place + ': 시간이 어색해요 (' + x.p.at + ')');
        if (i && x.at <= ps[i - 1].at) bad.push(t.id + '/' + x.p.place + ': 앞 사진보다 늦은 시각이어야 해요');
        if (i && new Date(x.at).toDateString() === new Date(ps[i - 1].at).toDateString() && x.at - ps[i - 1].at < 30 * 60 * 1000) bad.push(t.id + '/' + x.p.place + ': 같은 날 앞 사진과 30분 이상 떨어져야 해요');
        if (x.p.lat < 33 || x.p.lat > 38.7 || x.p.lon < 124.5 || x.p.lon > 131.9) bad.push(t.id + '/' + x.p.place + ': 좌표가 한국 밖이에요');
      });
    });
    return bad;
  }
  const validate = now => validateTrips(TRIPS, now || Date.now());

  // ---- 커뮤니티 샘플 (코스 3개 + 일반 글 3개) ----
  const st = a => a.map(r => ({ name: r[0], lat: r[1], lon: r[2], cat: r[3], desc: r[4] }));
  const community = now => {
    const base = { created_at: new Date(now - 6 * 36e5).toISOString(), liked: false, mine: false };
    return [
      Object.assign({}, base, { id: 'sc1', sido: '부산', area: '영도구', blurb: '노을 보면서 걷는 코스예요', likes: 12, nick: '노을 보는 커플', av: 22, comments: 2, total_min: 330, travel_min: 50, stops: st([['태종대', 35.0511, 129.0872, 'walk', '자연생태관광지'], ['흰여울문화마을', 35.0774, 129.0457, 'history', '마을'], ['송도해수욕장', 35.0755, 129.0173, 'walk', '해변']]) }),
      Object.assign({}, base, { id: 'sc2', sido: '강원', area: '강릉시', blurb: '', likes: 7, nick: '바다 좋아하는 커플', av: 4, comments: 0, total_min: 300, travel_min: 40, stops: st([['경포대', 37.8056, 128.9082, 'walk', '관광지'], ['오죽헌', 37.7792, 128.8786, 'history', '유적지'], ['안목해변', 37.7728, 128.9490, 'walk', '해변']]) }),
      Object.assign({}, base, { id: 'sc3', sido: '전북', area: '전주시', blurb: '한옥마을은 오후가 좋아요', likes: 4, nick: '여행 떠난 커플', av: 9, comments: 1, total_min: 270, travel_min: 25, stops: st([['전주한옥마을', 35.8150, 127.1530, 'history', '한옥마을'], ['경기전', 35.8153, 127.1495, 'history', '유적지'], ['덕진공원', 35.8483, 127.1226, 'walk', '공원']]) })
    ];
  };
  const feed = now => {
    const base = { created_at: new Date(now - 2 * 36e5).toISOString(), liked: false, mine: false, kind: 'post', stops: null, total_min: null, travel_min: null, area: null, sido: null, blurb: null };
    const posts = [
      Object.assign({}, base, { id: 'sp1', topic: '질문', body: '비 오는 날 갈 만한 실내 데이트 추천해 주세요', likes: 4, nick: '사진 찍는 커플', av: 3, comments: 7 }),
      Object.assign({}, base, { id: 'sp2', topic: '추천', body: '부산 광안리 야경은 해 지기 30분 전에 가면 좋아요', likes: 9, nick: '야경 좋아하는 커플', av: 6, comments: 2, created_at: new Date(now - 20 * 36e5).toISOString() }),
      Object.assign({}, base, { id: 'sp3', topic: '잡담', body: '다들 기념일에 뭐 하세요? 우리는 100일에 노을 카페 가요', likes: 3, nick: '카페 가는 커플', av: 4, comments: 0, created_at: new Date(now - 30 * 36e5).toISOString() })
    ];
    return community(now).map(c => Object.assign({}, c, { kind: 'course', topic: null, body: null })).concat(posts).sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  };

  // ---- 취향·메모·체크리스트·별점·이야기 샘플 (가고 싶은 곳은 지역 정보가 필요해서 앱에서 만들어요) ----
  const tables = now => {
    const iso = h => new Date(now - h * 36e5).toISOString(), c = 'demo-couple';
    const taste = (author, a) => ({ couple_id: c, author: author, answers: a, updated_at: iso(1) });
    return {
      couple_tastes: [taste(0, { what: ['walk', 'food', 'museum'], dist: ['drive'], mood: ['photo', 'quiet'], time: ['evening'], weather: ['sunny', 'leaf'], stamina: ['mid'] }), taste(1, { what: ['walk', 'history', 'museum'], dist: ['drive'], mood: ['photo'], time: ['evening'], weather: ['sunny'], stamina: ['mid'] })],
      couple_notes: [{ id: 'n1', couple_id: c, user_id: 'demo-me', author: 0, text: '다음엔 속초 가서 닭강정 먹기!', created_at: iso(1) }, { id: 'n2', couple_id: c, user_id: 'demo-you', author: 1, text: '100일에는 노을 보이는 카페 가자', created_at: iso(5) }],
      checklist_items: [{ id: 'k1', couple_id: c, user_id: 'demo-me', author: 0, text: '예약 확인 (노을 카페)', done: true, created_at: iso(30) }, { id: 'k2', couple_id: c, user_id: 'demo-you', author: 1, text: '예산 정하기', done: true, created_at: iso(29) }, { id: 'k3', couple_id: c, user_id: 'demo-me', author: 0, text: '카메라 · 보조배터리 챙기기', done: false, created_at: iso(28) }],
      place_ratings: [{ id: 'r1', couple_id: c, user_id: 'demo-you', author: 1, place_key: '감천문화마을', place_name: '감천문화마을', kind: 'street', stars: 4, updated_at: iso(20) }],
      photo_comments: [{ id: 'm1', couple_id: c, user_id: 'demo-you', author: 1, photo_id: null, body: '오늘 부산 코스 너무 좋았어, 고마워', created_at: iso(5) }, { id: 'm2', couple_id: c, user_id: 'demo-me', author: 0, photo_id: null, body: '다음엔 속초 가서 닭강정 먹자!', created_at: iso(1) }]
    };
  };

  const api = { TRIPS: TRIPS, title: title, trips: trips, photos: photos, validate: validate, validateTrips: validateTrips, community: community, feed: feed, tables: tables };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DEMO_DATA = api;
})(typeof window !== 'undefined' ? window : this);
