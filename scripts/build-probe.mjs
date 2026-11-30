// 진단용 www 를 만든다: probe 화면 + supabase + 묶은 probe.js
import { rm, mkdir, copyFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { build } from 'esbuild';

const app = fileURLToPath(new URL('..', import.meta.url)), www = join(app, 'www');
await rm(www, { recursive: true, force: true });
await mkdir(join(www, 'vendor'), { recursive: true });
await copyFile(join(app, 'probe', 'index.html'), join(www, 'index.html'));
await copyFile(join(app, 'probe', 'vendor', 'supabase-2.119.2.js'), join(www, 'vendor', 'supabase-2.119.2.js'));
await build({ entryPoints: [join(app, 'src', 'probe.js')], bundle: true, format: 'iife', outfile: join(www, 'probe.js'), logLevel: 'warning' });
console.log('진단용 www 준비 완료');
