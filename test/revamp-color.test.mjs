// 포인트 색: 앱 아이콘의 연보라(#b897fa). 연보라 위에는 진한 글씨, 글씨로 쓰는 보라는 진하게. 둘 다 4.5:1 이상
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { openApp, enterSample, ROOT } from './ui-helpers.mjs';

const rgb = s => (s.startsWith('#') ? [1, 3, 5].map(k => parseInt(s.slice(k, k + 2), 16)) : s.match(/[\d.]+/g).slice(0, 3).map(Number));
const lum = c => { const [r, g, b] = rgb(c).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

test('예전의 선명한 보라가 앱 코드에 남아 있지 않다', async () => {
  const h = await readFile(join(ROOT, 'index.html'), 'utf8');
  assert.doesNotMatch(h, /#7c3aed|#8b5cf6|%238b5cf6|rgba\(139,\s*92,\s*246|rgba\(124,\s*58,\s*237|rgba\(109,\s*69,\s*224/i);
});

describe('포인트 색', () => {
  let app, page;
  before(async () => { app = await openApp({}); page = app.page; await enterSample(page); await page.waitForTimeout(800); });
  after(async () => { await app.close(); });

  test('버튼 색이 아이콘 색조이고 흰 글자·연한 바탕 글자가 4.5:1 이상이다', async () => {
    await page.evaluate(() => { tab = 'course'; crCondOpen = true; renderPanel(); });   // 조건 입력칸을 펼친 채로
    await page.waitForSelector('#crGo');
    const v = await page.evaluate(() => { const r = getComputedStyle(document.documentElement), b = getComputedStyle(document.getElementById('crGo')); return { acc: r.getPropertyValue('--brand').trim(), ink: r.getPropertyValue('--brand-ink').trim(), tint: r.getPropertyValue('--brand-soft').trim(), bg: b.backgroundColor, fg: b.color }; });
    assert.equal(v.acc.toLowerCase(), '#b897fa');
    assert.deepEqual(rgb(v.bg), [184, 151, 250]);
    assert.ok(contrast(v.bg, v.fg) >= 4.5, `버튼 ${contrast(v.bg, v.fg).toFixed(2)}`);
    assert.ok(contrast(v.ink, v.tint) >= 4.5, `연한 바탕 위 글자 ${contrast(v.ink, v.tint).toFixed(2)} (${v.tint})`);
    assert.deepEqual(app.errors, []);
  });

  test('친구·가족 모임의 색은 그대로다', async () => {
    assert.deepEqual(await page.evaluate(() => [THEMES.couple.accent, THEMES.friends.accent, THEMES.family.accent]), ['#b897fa', '#2f6fb0', '#237a54']);
  });
});
