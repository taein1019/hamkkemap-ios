// 저장한 코스 표(supabase-update-26.sql)를 PC 안의 Postgres(PGlite)에서 시험한다. Supabase 의 auth·my_couples 는 가짜로 만들어 둔다.
import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { ROOT } from './ui-helpers.mjs';

let db, sql;
const U1 = '00000000-0000-0000-0000-0000000000a1', C1 = '00000000-0000-0000-0000-0000000000c1';
before(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('app.uid', true), '')::uuid $$;
    create table couples (id uuid primary key);
    create function my_couples() returns uuid[] language sql stable as $$ select array[nullif(current_setting('app.cid', true), '')::uuid] $$;
    insert into auth.users values ('${U1}'); insert into couples values ('${C1}');
    grant usage on schema auth to authenticated; grant execute on function auth.uid() to authenticated; grant execute on function my_couples() to authenticated;`);
  sql = await readFile(join(ROOT, 'supabase-update-26.sql'), 'utf8');
  await db.exec(sql);
  await db.exec('grant select, insert, delete on saved_courses to authenticated');
});
const asMe = async fn => { await db.exec(`set app.uid = '${U1}'; set app.cid = '${C1}'; set role authenticated`); try { return await fn(); } finally { await db.exec('reset role'); } };
const row = (over = {}) => ({ name: '부산 10/3 코스', sido: '부산', course: JSON.stringify({ v: 1, stops: [{ name: '해운대' }] }), ...over });
const ins = (r = row()) => db.query('insert into saved_courses (couple_id, name, sido, course) values ($1, $2, $3, $4::jsonb) returning id', [C1, r.name, r.sido, r.course]);

test('SQL 을 두 번 실행해도 오류가 없다', async () => { await db.exec(sql); });

test('모임 사람은 코스를 저장하고 보고 지울 수 있다', async () => {
  const id = await asMe(async () => (await ins()).rows[0].id);
  const n = await asMe(async () => (await db.query('select count(*)::int as n from saved_courses')).rows[0].n);
  assert.equal(n, 1);
  await asMe(() => db.query('delete from saved_courses where id = $1', [id]));
  assert.equal((await db.query('select count(*)::int as n from saved_courses')).rows[0].n, 0);
});

test('다른 모임의 코스는 저장도 보기도 안 된다', async () => {
  await db.exec(`insert into couples values ('00000000-0000-0000-0000-0000000000c2')`);
  await assert.rejects(asMe(() => db.query(`insert into saved_courses (couple_id, name, sido, course) values ('00000000-0000-0000-0000-0000000000c2', 'x', '부산', '{}')`)), /row-level security|policy/);
});

test('이름이 비었거나 41자 넘으면 저장되지 않는다', async () => {
  await assert.rejects(asMe(() => ins(row({ name: '' }))));
  await assert.rejects(asMe(() => ins(row({ name: '가'.repeat(41) }))));
});

test('모임마다 100개까지만 저장된다', async () => {
  await db.exec(`insert into saved_courses (couple_id, user_id, name, sido, course) select '${C1}', '${U1}', 'c' || g, '부산', '{}' from generate_series(1, 100) g`);
  await assert.rejects(asMe(() => ins()), /row-level security|policy/);
  await db.exec('delete from saved_courses');
});

test('이용자가 삭제되면 그 사람이 저장한 코스도 같이 지워진다', async () => {
  await ins();
  await db.exec(`delete from auth.users where id = '${U1}'`);
  assert.equal((await db.query('select count(*)::int as n from saved_courses')).rows[0].n, 0);
});
