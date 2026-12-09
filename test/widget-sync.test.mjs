// 위젯 그림을 언제 만들고 언제 지우나 (계획 Task 2)
import { test, describe, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { openApp, enterSample } from './ui-helpers.mjs';

// 앱 스크립트보다 먼저 가짜 위젯 다리를 넣어요. 지운 기록은 화면을 다시 불러와도 남게 sessionStorage 에
const fake = () => {
  window.__w = []; window.__slow = 0;
  window.IOSNative = { widget: {
    save: async b => { __w.push(['save', b.length]); },
    count: async () => window.__count ?? 1,
    clear: async () => { if (window.__hang) return new Promise(() => {}); await new Promise(r => setTimeout(r, window.__slow)); __w.push(['clear']); sessionStorage.setItem('cleared', String(1 + +(sessionStorage.getItem('cleared') || 0))); }
  } };
};
// 샘플 화면을 "로그인한 앱"처럼 바꾸고, 가짜 사진을 둬요
const loggedIn = async page => {
  await enterSample(page);
  await page.evaluate(async () => {
    await new Promise(r => setTimeout(r, 200));
    DEMO = false; document.getElementById('demoBar').hidden = true; document.body.classList.remove('demo');
    let n = 0;
    window.__set = (list) => {
      photos = list.map(([lat, lon, bad]) => {
        const c = document.createElement('canvas'); c.width = 40; c.height = 30; c.getContext('2d').fillRect(0, 0, 40, 30);
        const url = bad ? 'http://127.0.0.1:1/none.jpg' : c.toDataURL(), id = 'ws' + (++n);
        focusStore().d[id] = [0.5, 0.5, 0.2, 0.2];
        return { id, lat, lon, takenAt: n, author: 0, tripId: '', urls: { thumb: url, blob: url } };
      });
      layouts = []; drill.view = 'sido';
    };
    await widgetEnter('demo-me:demo-couple');   // 실제 로그인(afterLogin)이 하는 것. 켤 때 로그인이 없어서 한 번 지운 상태예요
    __set([[37.5665, 126.978]]); __w.length = 0; sessionStorage.removeItem('cleared');
    localStorage.removeItem('widgetSig'); localStorage.removeItem('widgetOwner');
  });
};
const saves = page => page.evaluate(() => __w.filter(x => x[0] === 'save').length);

describe('위젯 갱신', () => {
  let app, page;
  before(async () => { app = await openApp({ ios: true, init: fake }); page = app.page; await loggedIn(page); });
  after(async () => { await app.close(); });
  beforeEach(async () => { await page.evaluate(() => { __set([[37.5665, 126.978]]); __w.length = 0; localStorage.removeItem('widgetSig'); }); });

  test('지도를 그리면 저장하고, 구성이 같으면 다시 저장하지 않는다', async () => {
    await page.evaluate(() => renderMap());
    await page.waitForFunction(() => __w.length === 1 && localStorage.getItem('widgetSig'), null, { timeout: 15000 });
    await page.evaluate(() => syncWidget());
    assert.deepEqual(await page.evaluate(() => __w), [['save', 1]]);
    assert.equal(await page.evaluate(() => localStorage.getItem('widgetOwner')), 'demo-me:demo-couple');
  });

  test('사진 배치를 바꾸면 다시 저장한다', async () => {
    await page.evaluate(async () => {
      __set([[37.5665, 126.978], [37.5665, 126.978]]); await syncWidget();
      layouts = [{ region_key: layoutKeyOf(sidoUnits().get('11')), photo_ids: [photos[0].id] }]; await syncWidget();
    });
    assert.equal(await saves(page), 2);
  });

  test('사진을 못 받으면 저장도 삭제도 하지 않고, 다음에 다시 만든다', async () => {
    const r = await page.evaluate(async () => {
      __set([[37.5665, 126.978, true]]); await syncWidget();
      const first = { calls: [...__w], sig: localStorage.getItem('widgetSig') };
      photos[0].urls.thumb = photos[0].urls.blob = document.createElement('canvas').toDataURL(); await syncWidget();
      return { first, after: [...__w] };
    });
    assert.deepEqual(r.first, { calls: [], sig: null });
    assert.deepEqual(r.after, [['save', 1]]);
  });

  test('위치 있는 사진이 없으면 위젯을 비운다', async () => {
    assert.deepEqual(await page.evaluate(async () => { await syncWidget(); __w.length = 0; photos = []; await syncWidget(); return __w; }), [['clear']]);
  });

  test('샘플에서는 아무것도 부르지 않는다', async () => {
    assert.deepEqual(await page.evaluate(async () => { DEMO = true; await syncWidget(); DEMO = false; return __w; }), []);
  });

  test('만드는 중에 지우라고 하면 저장이 뒤따르지 않고, 그 뒤 지도를 다시 그려도 만들지 않는다', async () => {
    const r = await page.evaluate(async () => {
      const a = syncWidget(); const b = clearWidget(); await Promise.all([a, b]);
      renderMap(); await syncWidget(); await new Promise(r => setTimeout(r, 300));
      return { calls: [...__w], sig: localStorage.getItem('widgetSig') };
    });
    assert.deepEqual(r, { calls: [['clear']], sig: null });
    await page.evaluate(() => widgetEnter('demo-me:demo-couple'));
  });

  test('다른 계정·모임으로 들어오면 지우고, 같으면 그대로 둔다. 지우기에 실패하면 다음에 다시', async () => {
    const r = await page.evaluate(async () => {
      localStorage.setItem('widgetOwner', 'a:1'); await widgetEnter('a:1'); const same = __w.length;
      const ok = window.IOSNative.widget.clear; window.IOSNative.widget.clear = async () => { throw new Error('x'); };
      await widgetEnter('a:2'); const kept = localStorage.getItem('widgetOwner');
      window.IOSNative.widget.clear = ok; await widgetEnter('a:2');
      return { same, kept, calls: __w.length, owner: localStorage.getItem('widgetOwner') };
    });
    assert.deepEqual(r, { same: 0, kept: 'a:1', calls: 1, owner: null });
  });

  test('저장이 끝나기 전에도 "위젯에 누구 사진이 있을 수 있는지"를 적어 둔다 (그 사이 나가면 다음에 지우게)', async () => {
    const r = await page.evaluate(async () => {
      localStorage.removeItem('widgetOwner');
      const keep = window.IOSNative.widget.save; window.IOSNative.widget.save = () => new Promise(res => { window.__finish = res; });
      const a = syncWidget(); while (!window.__finish) await new Promise(r => setTimeout(r, 20));
      const during = localStorage.getItem('widgetOwner'); __finish(); await a; window.__finish = null; window.IOSNative.widget.save = keep;
      return during;
    });
    assert.equal(r, 'demo-me:demo-couple');
  });

  test('다른 계정·모임의 표시가 남아 있으면 저장 전에 먼저 지운다', async () => {
    assert.deepEqual(await page.evaluate(async () => { localStorage.setItem('widgetOwner', 'a:old'); await syncWidget(); return __w; }), [['clear'], ['save', 1]]);
  });

  test('구성이 같아도 휴대폰에 그림이 없으면(백업 복원 뒤) 다시 만든다', async () => {
    await page.evaluate(async () => { await syncWidget(); window.__count = 0; await syncWidget(); window.__count = undefined; });
    assert.equal(await saves(page), 2);
  });

  test('없어진 사진 하나는 건너뛰고 저장하되, 다음에 다시 만든다', async () => {
    const r = await page.evaluate(async () => {
      __set([[37.5665, 126.978], [35.1796, 129.0756]]); photos[1].urls = { thumb: location.origin + '/no-such.jpg' };
      await syncWidget(); return { calls: [...__w], sig: localStorage.getItem('widgetSig') };
    });
    assert.deepEqual(r, { calls: [['save', 1]], sig: null });
  });

  test('사진이 모두 없어졌으면 이전 그림을 그대로 둔다', async () => {
    assert.deepEqual(await page.evaluate(async () => { photos[0].urls = { thumb: location.origin + '/no-such.jpg' }; await syncWidget(); return __w; }), []);
  });

  test('모임이 하나도 없으면(내보내졌으면) 지운다', async () => {
    const r = await page.evaluate(async () => {
      const keep = { from: sb.from, showCouple: window.showCouple };
      localStorage.setItem('termsOk', TERMS_V);
      window.showCouple = () => {};
      Object.defineProperty(sb, 'from', { value: () => { const q = { select: () => q, eq: () => q, then: res => res({ data: [], error: null }) }; return q; }, configurable: true });
      await afterLogin({ id: 'demo-me' });
      Object.defineProperty(sb, 'from', { value: keep.from, configurable: true }); window.showCouple = keep.showCouple;
      await widgetEnter('demo-me:demo-couple');
      return __w;
    });
    assert.deepEqual(r, [['clear']]);
  });

  test('로그인 확인이 오프라인으로 실패하면 지우지 않고, 로그인이 없으면 지운다', async () => {
    const r = await page.evaluate(async () => {
      const keep = sb.auth.getSession.bind(sb.auth), off = window.showOffline, login = window.showLogin, onb = window.showOnboarding;
      window.showOffline = window.showLogin = window.showOnboarding = () => {};
      sb.auth.getSession = async () => ({ data: { session: null }, error: { message: 'Failed to fetch' } }); await boot(); await new Promise(r => setTimeout(r, 100));
      const offline = __w.length;
      sb.auth.getSession = async () => ({ data: { session: null }, error: null }); await boot(); await new Promise(r => setTimeout(r, 100));
      const none = __w.length;
      sb.auth.getSession = keep; window.showOffline = off; window.showLogin = login; window.showOnboarding = onb;
      await widgetEnter('demo-me:demo-couple');
      return { offline, none };
    });
    assert.deepEqual(r, { offline: 0, none: 1 });
    assert.deepEqual(app.errors, []);
  });
});

describe('로그아웃·나가기·바꾸기·탈퇴: 지운 뒤에 화면을 다시 부른다', () => {
  const run = async (act, { hang = false } = {}) => {
    const app = await openApp({ ios: true, init: fake }); const page = app.page;
    try {
      await loggedIn(page);
      await page.evaluate(() => Object.defineProperty(sb, 'rpc', { value: async () => ({ data: null, error: null }), configurable: true }));   // 나가기·탈퇴를 서버가 받아 준 것처럼
      await page.evaluate(hang => { if (hang) window.__hang = true; else window.__slow = 400; }, hang);
      const t0 = Date.now();
      const loaded = page.waitForEvent('load', { timeout: 15000 });
      await act(page);
      // 새 화면이 시작할 때의 지우기(로그인 없음)와 구별하려고, 떠나기 직전 값을 남겨요
      await loaded;
      return { before: await page.evaluate(() => sessionStorage.getItem('atLeave')), ms: Date.now() - t0 };
    } finally { await app.close(); }
  };
  const mark = page => page.evaluate(() => addEventListener('pagehide', () => sessionStorage.setItem('atLeave', sessionStorage.getItem('cleared') || '0')));
  const yes = async page => { await page.waitForSelector('#ask[open] #askYes'); await page.evaluate(() => $('#askYes').click()); };
  const cleared = r => assert.ok(+r.before >= 1, '떠나기 전에 지우기가 끝나야 해요: ' + r.before);

  test('설정의 로그아웃', async () => cleared(await run(async page => { await mark(page); await page.evaluate(() => { openSettings(); $('#sOut').click(); }); })));
  test('약관 화면의 로그아웃', async () => cleared(await run(async page => { await mark(page); await page.evaluate(() => { showTerms({ id: 'x' }); $('#tOut').click(); }); })));
  test('모임 만들기 화면의 로그아웃', async () => cleared(await run(async page => { await mark(page); await page.evaluate(() => { showCouple(); $('#cOut').click(); }); })));
  test('다른 곳에서 로그아웃된 것을 알았을 때', async () => cleared(await run(async page => { await mark(page); await page.evaluate(() => { sb.auth.signOut(); }); })));
  test('모임 나가기', async () => cleared(await run(async page => { await mark(page); await page.evaluate(() => { openSettings(); $('#sLeave').click(); }); await yes(page); })));
  test('모임 바꾸기', async () => cleared(await run(async page => {
    await mark(page);
    await page.evaluate(() => { myGroups = [couple, { id: 'other', kind: 'couple', names: ['a', 'b'] }]; openGroups(); document.querySelector('.gsw[data-id="other"]').click(); });
  })));
  test('계정 삭제', async () => cleared(await run(async page => {
    await mark(page);
    await page.evaluate(() => { openSettings(); $('#sDelAcct').click(); });
    await yes(page);
    await page.waitForSelector('#ask[open] #askIn:not([hidden])'); await page.evaluate(() => { $('#askIn').value = '삭제'; $('#askYes').click(); });
    await page.waitForFunction(() => /계정을 삭제했어요/.test($('#askMsg').textContent)); await page.evaluate(() => $('#askYes').click());
  })));
  test('계정 삭제 때 지우기에 실패하면 다음에 다시 지울 표시를 남긴다', async () => {
    const r = await run(async page => {
      await page.evaluate(() => {
        localStorage.setItem('widgetOwner', 'demo-me:demo-couple');
        window.IOSNative.widget.clear = async () => { throw new Error('x'); };
        addEventListener('pagehide', () => sessionStorage.setItem('atLeave', String(localStorage.getItem('widgetOwner'))));
        openSettings(); $('#sDelAcct').click();
      });
      await yes(page);
      await page.waitForSelector('#ask[open] #askIn:not([hidden])'); await page.evaluate(() => { $('#askIn').value = '삭제'; $('#askYes').click(); });
    });
    assert.equal(r.before, 'demo-me:demo-couple');
  });
  test('지우기가 멈춰도 3초쯤 뒤에 로그아웃이 이어진다', async () => {
    const r = await run(async page => { await page.evaluate(() => { openSettings(); $('#sOut').click(); }); }, { hang: true });
    assert.ok(r.ms >= 2500 && r.ms < 8000, String(r.ms));
  });
});

// 위젯의 D-day: 시작한 날짜만 휴대폰에 두고, 숫자는 위젯이 날마다 직접 센다
describe('위젯 D-day 정보', () => {
  const fakeInfo = () => {
    window.__w = [];
    window.IOSNative = { widget: {
      save: async b => { __w.push(['save', b.length]); },
      count: async () => 1,
      clear: async () => { __w.push(['clear']); },
      setInfo: async i => { __w.push(['info', i.anniv, i.label, i.accent, i.kind, i.on]); }
    } };
  };
  let app, page;
  before(async () => { app = await openApp({ ios: true, init: fakeInfo }); page = app.page; await loggedIn(page); });
  after(async () => { await app.close(); });
  beforeEach(async () => { await page.evaluate(() => { __set([[37.5665, 126.978]]); __w.length = 0; localStorage.removeItem('widgetSig'); localStorage.removeItem('widgetInfo'); cfg.anniv = '2024-01-02'; }); });
  const infos = () => page.evaluate(() => __w.filter(x => x[0] === 'info'));

  test('그림을 저장한 뒤 시작한 날·이름표·색을 넘기고, 같으면 다시 넘기지 않는다', async () => {
    await page.evaluate(async () => { await syncWidget(); await syncWidget(); });
    assert.deepEqual(await page.evaluate(() => __w.map(x => x[0])), ['save', 'info']);
    assert.deepEqual(await infos(), [['info', '2024-01-02', '사귄 날', '#b897fa', 'couple', '#2b2340']]);
  });

  test('시작한 날이 바뀌면 그림은 그대로 두고 날짜만 다시 넘긴다', async () => {
    await page.evaluate(async () => { await syncWidget(); cfg.anniv = '2023-05-05'; await syncWidget(); });
    assert.deepEqual(await page.evaluate(() => __w.map(x => x[0])), ['save', 'info', 'info']);
    assert.equal((await infos())[1][1], '2023-05-05');
  });

  test('시작한 날이 없으면 빈 값을 넘겨 위젯에서 지운다', async () => {
    await page.evaluate(async () => { cfg.anniv = ''; await syncWidget(); });
    assert.deepEqual(await infos(), [['info', '', '사귄 날', '#b897fa', 'couple', '#2b2340']]);
  });

  test('지우면 다음에 날짜도 다시 넘긴다', async () => {
    await page.evaluate(async () => { await syncWidget(); await clearWidget(); await widgetEnter('demo-me:demo-couple'); __set([[37.5665, 126.978]]); await syncWidget(); });
    assert.equal((await infos()).length, 2);
  });

  test('사진이 없어 위젯이 비면 날짜도 넘기지 않는다', async () => {
    await page.evaluate(async () => { photos = []; await syncWidget(); });
    assert.deepEqual(await infos(), []);
  });
});
