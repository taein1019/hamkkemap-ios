// 웹의 이용 규칙·개인정보 처리방침에서 아이폰 앱용 사본을 만든다.
//  <!--ios:remove--> … <!--/ios:remove-->  : 아이폰 사본에서 뺀다
//  <!--ios:only … -->                      : 아이폰 사본에만 넣는다 (웹에서는 주석이라 안 보여요)
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export function makeIosLegal(html) {
  const out = html.replace(/<!--ios:remove-->[\s\S]*?<!--\/ios:remove-->\r?\n?/g, '');
  if (/<!--\/?ios:remove-->/.test(out)) throw new Error('ios:remove 표시의 짝이 맞지 않아요');
  return out
    .replace(/<!--ios:only ([\s\S]*?)-->/g, '$1')
    .replace("fetch('biz.json'", "fetch('../biz.json'")
    .replaceAll('href="account-delete.html"', 'href="../account-delete.html"');
}

export async function writeIosLegal(root, outDir) {
  await mkdir(outDir, { recursive: true });
  for (const name of ['terms.html', 'privacy.html']) await writeFile(join(outDir, name), makeIosLegal(await readFile(join(root, name), 'utf8')));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const root = fileURLToPath(new URL('../..', import.meta.url));
  await writeIosLegal(root, resolve(process.argv[2] || join(root, 'deploy', 'ios')));
  console.log('iOS용 안내 문서를 만들었어요');
}
