// 커뮤니티 금칙어 필터(supabase-update-25.sql)를 PC 안의 Postgres(PGlite)에서 시험한다.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { ROOT } from './ui-helpers.mjs';

const MSG = /쓸 수 없는 표현·링크·연락처가 있어요/;
let db;
const check = async t => (await db.query('select community_text_bad($1) as bad', [t])).rows[0].bad;

before(async () => {
  db = new PGlite();
  await db.exec('create role anon; create role authenticated;');
  const old = (await readFile(join(ROOT, 'supabase-update-22.sql'), 'utf8')).match(/create or replace function community_text_bad[\s\S]*?\$\$;/)[0];
  await db.exec(old);
  await db.exec(await readFile(join(ROOT, 'supabase-update-25.sql'), 'utf8'));
});

test('욕설·성적·혐오 표현은 거절한다', async () => {
  for (const t of ['씨발 진짜', '이 개새끼야', '지랄하네', '병신 같은 코스', '섹스', '야동 보러 와', '조건만남 해요', '짱깨 꺼져', '한남충', 'FUCK this', 'ㅅㅂ']) await assert.rejects(check(t), MSG, t);
});

test('띄어쓰기·기호를 섞어도 거절한다', async () => {
  for (const t of ['씨 발', '씨.발', '씨~~발!', '개 새 끼', 'F u.C k', '조 건 만 남']) await assert.rejects(check(t), MSG, t);
});

test('링크·연락처는 계속 거절한다', async () => {
  for (const t of ['www.abc.com 놀러오세요', 'https://x.y', '010-1234-5678', '카톡 주세요', '오픈채팅 들어와', 'me@mail']) await assert.rejects(check(t), MSG, t);
});

test('전화번호는 어떤 모양이어도 거절한다', async () => {
  for (const t of ['01012345678', '010 1234 5678', '010.1234.5678', '02-123-4567', '010 - 1234 - 5678', '연락처 010-9999-8888 로', '번호 0 1 0 1 2 3 4 5 6 7 8']) await assert.rejects(check(t), MSG, t);
});

test('날짜는 통과한다', async () => {
  for (const t of ['2026.12.25 출발해요', '2026-12-25', '2026. 12. 25', '2026.12.25 ~ 2026.12.27 다녀왔어요', '2026.12.25 2026.12.27', '12월 25일 크리스마스', '2026년 12월 25일'])
    assert.equal(await check(t), false, t);
});

test('흔한 문장은 통과한다', async () => {
  for (const t of ['시발점에서 만나요', '병신년 새해', '자지 말고 일어나', '보지 못한 야경', '새끼손가락 약속', '부산 야경 추천해요', '오늘 날씨 발표 봤어?', '아저씨 발 조심하세요', '글씨 발견', '생존 나무 이야기', '18번 버스를 타요', '해운대 해수욕장 산책', '', '산책하는 커플'])
    assert.equal(await check(t), false, t);
});

test('빈 값(null)은 통과한다', async () => { assert.equal(await check(null), false); });

test('SQL 을 두 번 실행해도 오류가 없다', async () => {
  await db.exec(await readFile(join(ROOT, 'supabase-update-25.sql'), 'utf8'));
});

test('앱 이용자 역할은 목록을 읽거나 함수를 직접 부를 수 없다', async () => {
  for (const role of ['anon', 'authenticated']) {
    await db.exec(`set role ${role}`);
    try {
      await assert.rejects(db.query('select * from community_banned_words'), /permission denied/);
      await assert.rejects(db.query("select community_text_bad('안녕')"), /permission denied/);
    } finally { await db.exec('reset role'); }
  }
});

test('운영자가 낱말을 더하면 바로 적용된다', async () => {
  assert.equal(await check('시험금지낱말'), false);
  await db.exec("insert into community_banned_words values ('시험금지낱말')");
  await assert.rejects(check('시험 금지 낱말'), MSG);
});
