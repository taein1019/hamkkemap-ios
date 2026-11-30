// 0단계 실기기 진단: 사진에서 위치·촬영 시각이 읽히는지, 서버·지도가 앱 안에서 되는지 확인한다.
import exifr from 'exifr';
import { Capacitor } from '@capacitor/core';
import { FilePicker } from '@capawesome/capacitor-file-picker';

const SB_URL = 'https://mbxafdvuszxwtsulvagx.supabase.co';
const SB_KEY = 'sb_publishable_A644t9ZNHNrtf9qG5j9JDA_yLSYJwKY';   // 앱에 들어 있는 공개용 키
const sb = window.supabase && window.supabase.createClient(SB_URL, SB_KEY);
const $ = id => document.getElementById(id);
const log = m => { $('log').textContent += m + '\n'; };
const err = (tag, e) => log(`${tag} 오류: ${(e && (e.message || e.errorMessage)) || e}`);

async function describe(tag, file, extra = '') {
  try {
    const [gps, d] = await Promise.all([exifr.gps(file).catch(() => null), exifr.parse(file, ['DateTimeOriginal', 'CreateDate']).catch(() => null)]);
    const where = gps && gps.latitude != null ? `${gps.latitude.toFixed(4)}, ${gps.longitude.toFixed(4)}` : '없음';
    const when = d && (d.DateTimeOriginal || d.CreateDate);
    log(`${tag} ${file.name || ''} | ${file.type || '형식?'} | ${Math.round(file.size / 1024)}KB | 위치 ${where} | 촬영 ${when ? new Date(when).toISOString() : '없음'}${extra}`);
  } catch (e) { err(tag, e); }
}
async function web(input, tag) {
  log(`${tag}: ${input.files.length}장`);
  for (const f of input.files) await describe(tag, f);
}
async function plugin(tag, skipTranscoding) {
  try {
    const t = Date.now(), { files } = await FilePicker.pickImages({ limit: 0, skipTranscoding });
    log(`${tag}: ${files.length}장, ${Date.now() - t}ms`);
    for (const f of files) {
      try {
        const src = f.webPath || (f.path && Capacitor.convertFileSrc(f.path));
        const blob = f.blob || await (await fetch(src)).blob();
        const keys = Object.keys(f).filter(k => !['data', 'blob', 'path', 'webPath'].includes(k)).join(',');
        await describe(tag, new File([blob], f.name, { type: f.mimeType }), ` | 플러그인 항목 ${keys}`);
      } catch (e) { err(`${tag} ${f.name}`, e); }
    }
  } catch (e) { err(tag, e); }
}

$('webFile').onchange = e => web(e.target, '① 웹');
$('pickAuto').onclick = () => plugin('② 자동변환', false);
$('pickOrig').onclick = () => plugin('③ 원본', true);
$('net').onclick = async () => {
  try { const r = await fetch('https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=14&accept-language=ko&lat=35.1587&lon=129.1604'); log(`④ 장소 이름: HTTP ${r.status}`); } catch (e) { err('④ 장소 이름', e); }
  const img = new Image();
  img.onload = () => log('④ 지도 타일: 받음'); img.onerror = () => log('④ 지도 타일: 실패');
  img.src = 'https://tile.openstreetmap.de/7/109/50.png';
};
$('store').onclick = () => { localStorage.setItem('probeAt', new Date().toISOString()); log('⑤ 저장함. 앱을 완전히 끄고 다시 켜 주세요.'); };
$('login').onclick = async () => {
  const { data, error } = await sb.auth.signInWithPassword({ email: $('email').value.trim(), password: $('pw').value });
  $('pw').value = '';
  log(error ? `⑥ 로그인 실패: ${error.message}` : `⑥ 로그인 성공 (${data.session ? '세션 있음' : '세션 없음'})`);
};
$('upload').onclick = async () => {
  const f = $('upFile').files[0];
  if (!f) return log('⑦ 사진을 먼저 골라 주세요');
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return log('⑦ 먼저 로그인해 주세요');
    const { data: m, error: me } = await sb.from('members').select('couple_id').limit(1);
    if (me || !m || !m.length) return log(`⑦ 모임을 찾지 못함 ${me ? me.message : ''}`);
    const path = `${m[0].couple_id}/probe-${Date.now()}.jpg`;
    const up = await sb.storage.from('photos').upload(path, f, { contentType: f.type });
    if (up.error) return log(`⑦ 업로드 실패: ${up.error.message}`);
    const del = await sb.storage.from('photos').remove([path]);
    log(`⑦ 업로드 성공, 시험 파일 ${del.error ? '삭제 실패: ' + del.error.message : '삭제함'}`);
  } catch (e) { err('⑦', e); }
};
$('copy').onclick = async () => {
  try { await navigator.clipboard.writeText($('log').textContent); log('(복사했어요)'); } catch (e) { err('복사', e); }
};
window.addEventListener('error', e => log(`스크립트 오류: ${e.message}`));
log(`기기: ${navigator.userAgent}`);
log(`네이티브: ${Capacitor.isNativePlatform()} (${Capacitor.getPlatform()})`);
log(`⑤ 지난 저장: ${localStorage.getItem('probeAt') || '없음'}`);
if (sb) sb.auth.getSession().then(({ data }) => log(`로그인 유지: ${data.session ? '예' : '아니오'}`));
