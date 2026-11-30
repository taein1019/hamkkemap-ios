// 화면에서 비동기 확인(fn)이 참인 값을 줄 때까지 기다려 그 값을 돌려준다.
// page.waitForFunction 은 async 함수를 주면 약속(Promise) 자체를 참으로 보고 첫 번에 끝나 버려서 직접 반복해요.
export async function waitForValue(page, fn, { timeout = 15 * 60_000, every = 1000 } = {}) {
  const until = Date.now() + timeout;
  while (Date.now() < until) {
    if (page.isClosed()) throw new Error('창이 닫혔어요');
    try { const value = await page.evaluate(fn); if (value) return value; }
    catch (e) { if (page.isClosed()) throw new Error('창이 닫혔어요'); /* 새로고침 중이면 다음 번에 다시 */ }
    await new Promise(r => setTimeout(r, every));
  }
  throw new Error('기다리는 시간이 지났어요');
}
