// 개편 7단계: 개인정보 처리방침·이용약관·계정 삭제 안내가 개편된 앱(전부 무료, 한 줄 메모, 저장한 코스, 숨긴 기능은 보관만)과 맞는지
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ROOT, BANNED } from './ui-helpers.mjs';
import { makeIosLegal } from '../scripts/make-ios-legal.mjs';

const read = async n => readFile(join(ROOT, n), 'utf8');
const web = h => h.replace(/<!--[\s\S]*?-->/g, '');
const text = h => h.replace(/<[^>]+>/g, ' ');
const row = (h, key) => (h.match(new RegExp('<tr><td>[^<]*' + key.replace(/[()]/g, m => '\\' + m) + '[\\s\\S]*?</tr>')) || [''])[0];
const both = async fn => { const src = await read('privacy.html'); for (const [n, h] of [['웹', web(src)], ['아이폰', makeIosLegal(src)]]) fn(h, n); };

test('방침에 아이폰 위젯 그림을 어떻게 두는지 적혀 있다', async () => { await both((h, n) => assert.ok(h.includes('아이폰 위젯용 지도 그림은 휴대폰 안에만 저장하고, 로그아웃·모임 나가기·탈퇴 때 지워요. 서버로 보내지 않아요.'), n)); });
test('방침 시행일이 2026년 12월 6일이다 (웹·아이폰)', async () => { await both((h, n) => assert.match(h, /시행일: 2026년 12월 6일 \(이전 시행일: 2026년 12월 5일\)/, n)); });
test('방침: 현재 위치는 버튼을 누를 때 한 번만 읽는다고 적는다', async () => { await both((h, n) => assert.match(h, /<tr><td>휴대폰의 현재 위치 \("지금 있는 곳으로 저장"을 누른 경우에만\)<\/td><td>위치 없는 방금 찍은 사진의 자리 정하기\. 누를 때 한 번만 읽고, 따라다니며 기록하지 않아요\. 저장되는 것은 그 사진의 위치예요<\/td><\/tr>/, n)); });

test('코스 지도의 네이버 지도 업체와 전달되는 정보가 적혀 있다 (웹·아이폰)', async () => {
  await both((h, n) => {
    const r = row(h, '네이버 클라우드');
    for (const re of [/코스 결과의 작은 지도/, /IP 주소/, /브라우저 정보/, /지도 범위/, /사진과 사진의 위치는 보내지 않아요/]) assert.match(r, re, n);
    assert.match(row(h, 'OpenStreetMap 타일'), /네이버 지도를 못 불러올 때/, n);
  });
});

test('방침에 후기 대신 한 줄 메모가 적혀 있다', async () => { await both((h, n) => { assert.match(h, /한 줄 메모/, n); assert.doesNotMatch(h, /여행 후기/, n); }); });

test('화면에서 숨긴 기능의 정보는 "보관만 해요"로 적혀 있다', async () => {
  await both((h, n) => { for (const k of ['가고 싶은 곳(', '데이트 체크리스트(', '커플 메모(', '이야기(말풍선)']) assert.match(row(h, k), /보관만 해요/, n + ' ' + k); });
});

test('취향 분석 행: 웹은 추천에 쓴다고, 아이폰은 보관만 한다고 적는다', async () => {
  const src = await read('privacy.html');
  assert.match(row(web(src), '취향 분석 답'), /새로 답할 수 없어요/);
  assert.match(row(makeIosLegal(src), '취향 분석 답'), /추천 코스/);   // 아이폰 1.1 부터 코스 받기가 있어요
});

test('공유한 코스 행에 기록한 장소는 대략 100m 단위로 올라간다고 적혀 있다', async () => {
  await both((h, n) => { const r = row(h, '공유한 코스'); assert.match(r, /대략 100m/, n); assert.match(r, /코스로 올리기/, n); });
});

test('저장한 코스 행은 웹과 아이폰 문서에 모두 있다', async () => {
  const src = await read('privacy.html');
  assert.match(row(web(src), '저장한 코스'), /코스 탭에서 마음에 든 코스를 저장해/);
  assert.match(row(makeIosLegal(src), '저장한 코스'), /코스 탭에서 마음에 든 코스를 저장해/);
});

test('이용권 행은 예전 기록으로 바뀌었고 아이폰 문서에는 없다', async () => {
  const src = await read('privacy.html');
  const r = row(web(src), '예전에 결제한 이용권 기록');
  assert.match(r, /지금은 결제 기능이 없고/);
  assert.match(r, /보관만 해요/);
  assert.doesNotMatch(makeIosLegal(src), /이용권/);
});

test('웹 방침 어디에도 "맞춤 데이트 코스"가 없고 "코스 받기"로 바뀌었다', async () => {
  const w = web(await read('privacy.html'));
  assert.doesNotMatch(w, /맞춤 데이트 코스/);
  assert.match(w, /"코스 받기"/);
  assert.match(row(w, 'Google Play 결제(예전 이용권)'), /새 결제를 받지 않아요/);
});

test('삭제 안내에 한 줄 메모와 별점, 저장한 코스가 들어 있다', async () => {
  await both((h, n) => { const t = text(h); assert.match(t, /한 줄 메모와 별점/, n); assert.match(t, /내가 저장한 코스/, n); });
});

test('약관: 시행일·5장 요금·환불 문의·커뮤니티 대략 위치', async () => {
  const src = await read('terms.html'), w = web(src);
  assert.match(w, /시행일: 2026년 12월 3일 \(이전 시행일: 2026년 11월 20일\)/);
  assert.match(w, /<h2>5\. 요금<\/h2>/);
  const t = text(w);
  assert.match(t, /모든 기능은 지금 무료/);
  assert.match(t, /30일 이용권 판매는 끝났어요/);
  assert.match(t, /환불을 원하시면 문의 이메일로 알려 주세요/);
  assert.match(t, /유료 기능이 생기면 .*먼저 알리고/);
  assert.doesNotMatch(t, /30일 이용권을 한 번 결제하면|맞춤 데이트 코스|유료 기능이에요/);
  assert.match(t, /대략적인 위치\(약 100m 단위\)/);
});

test('아이폰용 약관에는 요금 장이 없고 금지어도 없다', async () => {
  const ios = makeIosLegal(await read('terms.html')), t = text(ios.replace(/<!--[\s\S]*?-->/g, ''));
  assert.doesNotMatch(ios, /5\. 요금/);
  assert.equal(t.match(BANNED), null, t.match(BANNED) && t.slice(t.match(BANNED).index - 40, t.match(BANNED).index + 40));
  assert.match(t, /대략적인 위치\(약 100m 단위\)/);
});

test('계정 삭제 안내: 한 줄 메모·저장한 코스, 지울 수 없는 항목은 계정 삭제 때 함께 지워진다', async () => {
  const t = text(web(await read('account-delete.html')));
  assert.match(t, /한 줄 메모와 별점/);
  assert.match(t, /내가 저장한 코스/);
  assert.match(t, /계정을 삭제하면 함께 지워져요/);
  assert.match(t, /저장한 코스\s*: 코스 탭/);
  assert.doesNotMatch(t, /안 가 본 지역을 눌러|여행 후기와 별점/);
});

test('앱 안 문구에 개편으로 어긋난 표현이 없다 (가운데 + 버튼, 이용권, 맞춤 코스)', async () => {
  const h = await read('index.html');
  for (const bad of ['가운데 ＋ 버튼', '가입하고 이용권을 사면', '코스 만들기는 이용권(30일)', 'alt="맞춤 데이트 코스 시간표 화면"', '가입 전에 보시던 맞춤 코스', '코스를 만들어 올려 보세요', '사진 상세나 맞춤 코스', '둘의 취향으로 데이트 코스를'])
    assert.ok(!h.includes(bad), '남아 있어요: ' + bad);
  assert.ok(h.includes('기록한 여행을 올려 보세요'));
  assert.ok(h.includes('아래 ＋ 사진 추가 버튼'));
});
