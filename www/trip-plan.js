// 여행 계획 계산 (어디부터의 일정 계산 방식을 함께할지도에 맞게 옮김): 장소를 날짜별 일정으로 나눈다. 자동차만.
// 점 0 = 첫날 출발지, 1 = 숙소(매일 마치는 곳), 2.. = 가고 싶은 장소. 이동시간은 초 단위 표(matrix)로 받는다.
(function (root) {
  'use strict';
  const MAX_DAYS = 7, MAX_PLACES = 5;

  const toMinutes = t => String(t).split(':').reduce((h, m) => Number(h) * 60 + Number(m));
  const clockText = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

  function getDates(start, end) {
    const first = Date.parse(start + 'T00:00:00Z'), last = Date.parse(end + 'T00:00:00Z');
    const count = (last - first) / 86400000 + 1;
    if (!Number.isInteger(count) || count < 1 || count > MAX_DAYS) throw new Error(`여행 기간은 1일부터 ${MAX_DAYS}일까지 선택해 주세요.`);
    return Array.from({ length: count }, (_, i) => new Date(first + i * 86400000).toISOString().slice(0, 10));
  }

  function permutations(items) {
    if (!items.length) return [[]];
    return items.flatMap((item, i) => permutations(items.filter((_, j) => i !== j)).map(rest => [item, ...rest]));
  }

  // 각 방문 뒤 숙소까지 돌아올 시간을 확보한 경우에만 그날에 배정한다.
  function planDays(points, matrix, dates, start, end, mode = 'travel', lunch = null) {
    const count = points.length - 2, fullMask = (1 << count) - 1;
    const minutes = (a, b) => Number.isFinite(matrix[a][b]) ? Math.ceil(matrix[a][b] / 60) : Infinity;
    const bitCount = mask => { let n = 0; for (; mask; mask &= mask - 1) n++; return n; };
    const routes = [0, 1].map(origin => Array.from({ length: fullMask + 1 }, (_, mask) => {
      const targets = Array.from({ length: count }, (_, i) => i).filter(i => mask & (1 << i)).map(i => i + 2);
      let bestRoute = null;
      for (const order of permutations(targets)) {
        let current = origin, time = start, travelTotal = 0, ateLunch = false;
        const visits = [], legs = [], events = [];
        const reserveLunch = duration => {
          if (!lunch || ateLunch || !Number.isFinite(duration) || duration <= 0) return;
          if (time < lunch.start + lunch.duration && time + duration > lunch.start) {
            if (time < lunch.start) events.push({ type: 'wait', start: time, end: lunch.start, point: current });
            events.push({ type: 'lunch', start: lunch.start, end: lunch.start + lunch.duration, point: current });
            time = lunch.start + lunch.duration; ateLunch = true;
          }
        };
        for (const target of order) {
          const travel = minutes(current, target);
          reserveLunch(travel);
          events.push({ type: 'travel', start: time, end: time + travel, to: target });
          legs.push({ from: current, to: target, minutes: travel });
          time += travel; current = target;
          reserveLunch(points[target].stay);
          const arrival = time; time += points[target].stay;
          visits.push({ point: target, arrival, departure: time });
          events.push({ type: 'visit', start: arrival, end: time, point: target });
          travelTotal += travel;
        }
        if (current !== 1) {
          const travel = minutes(current, 1);
          reserveLunch(travel);
          events.push({ type: 'travel', start: time, end: time + travel, to: 1 });
          legs.push({ from: current, to: 1, minutes: travel });
          time += travel; travelTotal += travel;
        }
        if (time <= end && (!bestRoute || travelTotal < bestRoute.travelTotal || (travelTotal === bestRoute.travelTotal && time < bestRoute.finish)))
          bestRoute = { origin, visits, legs, events, ateLunch, finish: time, travelTotal };
      }
      return bestRoute;
    }));
    let best = null, bestScore = null;
    const better = (score, prev) => { if (!prev) return true; for (let i = 0; i < score.length; i++) if (score[i] !== prev[i]) return score[i] < prev[i]; return false; };
    const allocate = (dayIndex, remainingMask, days, totalTravel) => {
      if (dayIndex === dates.length) {
        const lengths = days.map(d => d.finish - start), emptyDays = days.filter(d => !d.visits.length).length;
        const spread = Math.max(...lengths) - Math.min(...lengths), squares = lengths.reduce((s, l) => s + l * l, 0);
        const score = mode === 'balanced' ? [bitCount(remainingMask), emptyDays, spread, squares, totalTravel] : [bitCount(remainingMask), totalTravel];
        if (better(score, bestScore)) {
          bestScore = score;
          best = { days: [...days], totalTravel, mode, lunch, remaining: Array.from({ length: count }, (_, i) => i).filter(i => remainingMask & (1 << i)).map(i => i + 2) };
        }
        return;
      }
      const origin = dayIndex === 0 ? 0 : 1;
      for (let subset = remainingMask; ; subset = (subset - 1) & remainingMask) {
        const route = routes[origin][subset];
        if (route) { days.push({ ...route, date: dates[dayIndex] }); allocate(dayIndex + 1, remainingMask ^ subset, days, totalTravel + route.travelTotal); days.pop(); }
        if (subset === 0) break;
      }
    };
    allocate(0, fullMask, [], 0);
    return best;
  }

  // 서버에 저장할 모양: 점 목록(이름·주소·좌표·체류시간)과 날짜별 이벤트. 지도 좌표는 일정 그리기에 쓴다.
  function toStored(plan, points, opt) {
    return {
      v: 1, mode: plan.mode, start: opt.start, end: opt.end, lunch: plan.lunch, totalTravel: plan.totalTravel,
      points: points.map(p => ({ name: p.name, address: p.address || '', lat: p.lat == null ? null : p.lat, lon: p.lon == null ? null : p.lon, stay: p.stay || 0 })),
      remaining: plan.remaining,
      days: plan.days.map(d => ({ date: d.date, origin: d.origin, finish: d.finish, ateLunch: !!d.ateLunch, events: d.events, legs: d.legs, visitIds: d.visits.map(v => v.point) }))
    };
  }

  function normalizeCandidates(data) {
    const seen = new Set();
    return data.map(it => ({ lat: Number(it.lat), lon: Number(it.lon), address: it.display_name || '주소 정보 없음', label: it.name || it.display_name || '이름 정보 없음', id: `${it.osm_type || 'place'}:${it.osm_id || it.place_id || `${it.lat},${it.lon}`}` }))
      .filter(p => { if (!Number.isFinite(p.lat) || !Number.isFinite(p.lon) || Math.abs(p.lat) > 90 || Math.abs(p.lon) > 180 || seen.has(p.id)) return false; seen.add(p.id); return true; });
  }

  // ---- 네트워크 (브라우저에서만): 공개 지도 서비스를 정중하게 쓴다 (검색은 1초 이상 간격, 같은 검색어는 기억)
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let lastSearchAt = 0;
  const cache = new Map();
  async function fetchJSON(url) {
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 25000);
    try {
      const res = await fetch(url, { signal: ctl.signal });
      if (!res.ok) throw new Error(`지도 조회 서비스가 응답하지 않아요 (${res.status}). 잠시 후 다시 시도해 주세요.`);
      return await res.json();
    } catch (e) {
      if (e.name === 'AbortError') throw new Error('조회 시간이 초과됐어요. 인터넷 연결을 확인하고 다시 시도해 주세요.');
      throw e;
    } finally { clearTimeout(timer); }
  }
  async function searchPlaces(query) {
    const q = String(query || '').trim();
    if (!q) throw new Error('찾을 장소 이름을 입력해 주세요.');
    if (cache.has(q)) return cache.get(q);
    await sleep(Math.max(0, 1100 - (Date.now() - lastSearchAt)));
    lastSearchAt = Date.now();
    const params = new URLSearchParams({ format: 'jsonv2', limit: '5', countrycodes: 'kr', 'accept-language': 'ko', q });
    const found = normalizeCandidates(await fetchJSON('https://nominatim.openstreetmap.org/search?' + params));
    if (!found.length) throw new Error(`"${q}"의 위치를 찾지 못했어요. 지역을 포함한 정확한 이름이나 주소로 바꿔 주세요.`);
    cache.set(q, found);
    return found;
  }

  // 장소 이름이 조금 달라도(띄어쓰기 등) 찾도록: 지역+이름 → 이름 → 띄어쓰기 뺀 이름 순서로 차례로 검색한다
  function placeQueries(region, name) {
    const n = String(name || '').trim(), r = String(region || '').trim(), flat = n.replace(/\s+/g, '');
    const list = [r && `${r} ${n}`, n, flat !== n && flat, r && flat !== n && `${r} ${flat}`].filter(Boolean);
    return list.filter((q, i) => list.indexOf(q) === i);
  }
  async function searchFirst(queries) {   // 결과가 없을 때만 다음 검색어로 넘어간다 (서비스 오류는 바로 알린다)
    let last = null;
    for (const q of queries) {
      try { return await searchPlaces(q); }
      catch (e) { if (!/찾지 못했어요/.test(e.message)) throw e; last = e; }
    }
    throw last || new Error('찾을 장소 이름을 입력해 주세요.');
  }

  async function getMatrix(points) {
    const coords = points.map(p => `${p.lon},${p.lat}`).join(';');
    const data = await fetchJSON(`https://router.project-osrm.org/table/v1/driving/${coords}?annotations=duration`);
    if (data.code !== 'Ok' || !data.durations) throw new Error('자동차 이동시간을 조회하지 못했어요. 잠시 후 다시 시도해 주세요.');
    return data.durations.map(row => row.map(v => v === null ? Infinity : v));
  }
  async function routeLine(points) {   // 지도에 그릴 도로 경로 (실패하면 직선)
    try {
      const coords = points.map(p => `${p.lon},${p.lat}`).join(';');
      const d = await fetchJSON(`https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`);
      if (d.code === 'Ok' && d.routes && d.routes[0]) return d.routes[0].geometry.coordinates.map(([x, y]) => [y, x]);
    } catch (e) { /* 직선으로 */ }
    return points.map(p => [p.lat, p.lon]);
  }

  // 입력(날짜·출발지·숙소·장소·시간)으로 일정을 만든다. places: [{name,address,lat,lon,stay(분)}]
  async function makePlan(inp) {
    const dates = getDates(inp.startDate, inp.endDate);
    if (!inp.origin || !inp.hotel) throw new Error('출발지와 숙소를 정해 주세요.');
    if (!inp.places.length) throw new Error('가고 싶은 장소를 한 곳 이상 담아 주세요.');
    if (inp.places.length > MAX_PLACES) throw new Error(`장소는 ${MAX_PLACES}곳까지 담을 수 있어요.`);
    const start = toMinutes(inp.dayStart), end = toMinutes(inp.dayEnd);
    if (!(end > start)) throw new Error('하루 마감 시간은 출발 시간보다 늦어야 해요.');
    const points = [{ ...inp.origin, stay: 0 }, { ...inp.hotel, stay: 0 }, ...inp.places];
    const lunch = inp.lunchMinutes > 0 ? { start: toMinutes(inp.lunchStart), duration: inp.lunchMinutes } : null;
    const matrix = await getMatrix(points);
    const plan = planDays(points, matrix, dates, start, end, inp.mode || 'balanced', lunch);
    if (!plan) throw new Error('일정을 만들지 못했어요. 시간 설정을 바꿔 다시 시도해 주세요.');
    return toStored(plan, points, { start, end });
  }


  // ---- 간편 계획: 가고 싶은 장소만 골라서, 어디를 먼저 가면 좋은지 순서를 추천한다 (출발지·숙소 없이)
  function orderPlaces(mins) {   // 이동시간 합이 가장 짧은 방문 순서 (끝나는 곳은 자유)
    const n = mins.length;
    if (n <= 1) return { order: Array.from({ length: n }, (_, i) => i), total: 0 };
    let best = null;
    for (const perm of permutations(Array.from({ length: n }, (_, i) => i))) {
      let t = 0;
      for (let i = 0; i < n - 1; i++) t += mins[perm[i]][perm[i + 1]];
      if (!best || t < best.total) best = { order: perm, total: t };
    }
    return best;
  }
  function splitBalanced(order, days) {   // 순서를 지키면서 날짜별로 골고루 (앞 날짜가 한 곳 더 많을 수 있어요)
    const n = order.length, out = [];
    let at = 0;
    for (let d = 0; d < days; d++) {
      const size = d < n ? Math.floor(n / days) + (d < n % days ? 1 : 0) : 0;
      out.push(order.slice(at, at + size)); at += size;
    }
    return out;
  }
  function dayTimeline(ids, mins, points, start, lunch) {   // 그날 첫 장소에서 바로 시작. 장소 사이 이동시간과 점심을 넣는다
    let time = start, ateLunch = false, prev = null;
    const events = [];
    const reserveLunch = duration => {
      if (!lunch || ateLunch || !Number.isFinite(duration) || duration <= 0) return;
      if (time < lunch.start + lunch.duration && time + duration > lunch.start) {
        if (time < lunch.start) events.push({ type: 'wait', start: time, end: lunch.start });
        events.push({ type: 'lunch', start: lunch.start, end: lunch.start + lunch.duration });
        time = lunch.start + lunch.duration; ateLunch = true;
      }
    };
    for (const id of ids) {
      if (prev !== null) {
        const travel = mins[prev][id];
        reserveLunch(travel);
        events.push({ type: 'travel', start: time, end: time + travel, to: id });
        time += travel;
      }
      reserveLunch(points[id].stay);
      events.push({ type: 'visit', start: time, end: time + points[id].stay, point: id });
      time += points[id].stay; prev = id;
    }
    return { events, finish: time, ateLunch };
  }
  function simplePlan(places, matrix, dates, opt) {
    const mins = matrix.map(r => r.map(v => Number.isFinite(v) ? Math.ceil(v / 60) : Infinity));
    const { order, total } = orderPlaces(mins);
    if (!Number.isFinite(total)) throw new Error('자동차로 이어지지 않는 장소가 있어요. (예: 섬) 장소를 바꿔 주세요.');
    const groups = splitBalanced(order, dates.length);
    const days = groups.map((ids, i) => ({ date: dates[i], visitIds: ids, ...dayTimeline(ids, mins, places, opt.dayStart, opt.lunch) }));
    return {
      v: 2, simple: true, start: opt.dayStart, lunch: opt.lunch, totalTravel: total, order, remaining: [],
      points: places.map(p => ({ name: p.name, address: p.address || '', lat: p.lat == null ? null : p.lat, lon: p.lon == null ? null : p.lon, stay: p.stay || 0 })),
      days,
    };
  }
  async function makeSimplePlan(inp) {   // places: [{name,address,lat,lon,stay}] 1~5곳, 날짜 1~7일
    const dates = getDates(inp.startDate, inp.endDate);
    if (!inp.places.length) throw new Error('가고 싶은 장소를 한 곳 이상 담아 주세요.');
    if (inp.places.length > MAX_PLACES) throw new Error(`장소는 ${MAX_PLACES}곳까지 담을 수 있어요.`);
    const matrix = inp.places.length > 1 ? await getMatrix(inp.places) : [[0]];
    return simplePlan(inp.places, matrix, dates, { dayStart: toMinutes(inp.dayStart || '09:00'), lunch: { start: toMinutes('12:00'), duration: 60 } });
  }

  const api = { placeQueries, searchFirst, orderPlaces, splitBalanced, dayTimeline, simplePlan, makeSimplePlan, MAX_DAYS, MAX_PLACES, toMinutes, clockText, getDates, planDays, toStored, normalizeCandidates, searchPlaces, getMatrix, routeLine, makePlan };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.TripPlan = api;
})(typeof window !== 'undefined' ? window : this);
