// 아이폰 앱에 담을 www 를 만든다. 허용 목록에 적은 파일만 담는다. (원본은 상위 폴더, 결과물은 저장소에 함께 올린다)
import { rm, mkdir, copyFile, readFile, writeFile, cp } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { writeIosLegal } from './make-ios-legal.mjs';

const APP = fileURLToPath(new URL('..', import.meta.url));
const ROOT_FILES = ['index.html', 'geo.js', 'lbl.js', 'demo-data.js', 'trip-plan.js', 'manifest.json', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'favicon.ico', 'icon.svg', 'account-delete.html', 'tour.json', 'emd.json', 'biz.json', 'food.json', 'onb-1.webp', 'onb-2.webp', 'onb-3.webp'];
const ROOT_VENDOR = ['leaflet-1.9.4.min.js', 'topojson-3.0.2.min.js', 'supabase-2.119.2.js'];
const NPM_VENDOR = [
  ['jszip/dist/jszip.min.js', 'jszip.min.js'], ['jszip/LICENSE.markdown', 'licenses/jszip.txt'],
  ['exifr/dist/full.umd.js', 'exifr.full.umd.js'],
  ['leaflet/dist/leaflet.css', 'leaflet.css'], ['leaflet/LICENSE', 'licenses/leaflet.txt'],
  ['@fontsource/jua/LICENSE', 'licenses/jua.txt'], ['@fontsource/gowun-dodum/LICENSE', 'licenses/gowun-dodum.txt']
];

// 원격에서 받던 것을 앱에 든 파일로 바꾼다. 바꿀 곳을 못 찾으면 원본이 바뀐 것이니 멈춘다.
export function buildIosHtml(html) {
  const swap = (s, from, to) => {
    const out = s.replace(from, () => to);
    if (out === s) throw new Error('바꿀 곳을 찾지 못했어요: ' + from);
    return out;
  };
  let s = html;
  s = swap(s, /<link[^>]+href="https:\/\/cdnjs\.cloudflare\.com\/[^"]*leaflet[^"]*\.css"[^>]*>/, '<link rel="stylesheet" href="vendor/leaflet.css">');
  s = swap(s, /<link rel="preconnect" href="https:\/\/fonts\.googleapis\.com">.*$/m, '<link rel="stylesheet" href="vendor/fonts.css">');
  s = swap(s, /<link href="https:\/\/fonts\.googleapis\.com\/[^\n]*\r?\n/, '');
  s = swap(s, /<noscript><link href="https:\/\/fonts\.googleapis\.com\/[^\n]*\r?\n/, '');
  s = swap(s, /const LIB_ZIP = '[^']*';/, "const LIB_ZIP = 'vendor/jszip.min.js';");
  s = swap(s, /const LIB_EXIF = '[^']*';/, "const LIB_EXIF = 'vendor/exifr.full.umd.js';");
  s = swap(s, '<script src="vendor/leaflet-1.9.4.min.js"></script>', '<script src="ios-native.js"></script>\n<script src="vendor/leaflet-1.9.4.min.js"></script>');
  for (const name of ['terms.html', 'privacy.html']) s = swap(s, new RegExp(`href="${name.replace('.', '\\.')}"`), `href="ios/${name}"`).replaceAll(`href="${name}"`, `href="ios/${name}"`);
  return s;
}

async function fontsCss(out) {
  let css = '';
  for (const name of ['gowun-dodum', 'jua']) {
    const dir = join(APP, 'node_modules', '@fontsource', name), src = await readFile(join(dir, '400.css'), 'utf8');
    for (const m of src.matchAll(/url\(\.\/files\/([^)]+\.woff2)\)/g)) await copyFile(join(dir, 'files', m[1]), join(out, 'vendor', 'files', m[1]));
    css += src.replace(/,\s*url\([^)]+\.woff\)\s*format\('woff'\)/g, '');   // 아이폰은 woff2 만 있으면 돼요
  }
  await writeFile(join(out, 'vendor', 'fonts.css'), css);
}

export async function buildWww({ root = resolve(APP, '..'), out = join(APP, 'www') } = {}) {
  const index = await readFile(join(root, 'index.html'), 'utf8');   // 원본이 없으면 기존 www 를 지우기 전에 멈춘다
  const html = buildIosHtml(index);
  await rm(out, { recursive: true, force: true });
  for (const d of ['vendor/licenses', 'vendor/files']) await mkdir(join(out, d), { recursive: true });
  for (const f of ROOT_FILES) if (f !== 'index.html') await copyFile(join(root, f), join(out, f));
  await writeFile(join(out, 'index.html'), html);
  for (const f of ROOT_VENDOR) await copyFile(join(root, 'vendor', f), join(out, 'vendor', f));
  for (const [from, to] of NPM_VENDOR) await copyFile(join(APP, 'node_modules', from), join(out, 'vendor', to));
  await cp(join(APP, 'node_modules', 'leaflet', 'dist', 'images'), join(out, 'vendor', 'images'), { recursive: true });
  await fontsCss(out);
  await writeIosLegal(root, join(out, 'ios'));
  await build({ entryPoints: [join(APP, 'src', 'native.js')], bundle: true, format: 'iife', outfile: join(out, 'ios-native.js'), logLevel: 'warning' });
  return out;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) console.log('앱 묶음 준비 완료:', await buildWww());
