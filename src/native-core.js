// 아이폰 전용 기능의 알맹이. 플러그인을 밖에서 넣어 줘서 PC 에서도 시험할 수 있어요.
const CHUNK = 3 * 256 * 1024;   // 3의 배수라야 조각마다 만든 base64 가 이어져요

const base64 = bytes => {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

// 큰 파일(백업 ZIP)도 한 번에 메모리에 올리지 않고 나눠서 쓴다
export async function writeBlobInChunks(fs, blob, path, chunk = CHUNK, directory = 'CACHE') {
  for (let at = 0; at === 0 || at < blob.size; at += chunk) {
    const data = base64(new Uint8Array(await blob.slice(at, at + chunk).arrayBuffer()));
    await (at === 0 ? fs.writeFile({ path, data, directory }) : fs.appendFile({ path, data, directory }));
  }
}

// 홈 화면 위젯: 지도 그림을 앱 그룹 폴더에 저장·삭제 (아이폰 HomeWidget 플러그인)
export function makeWidget(plugin) {
  return {
    async save(blobs) {
      const images = [];
      for (const b of blobs) images.push(base64(new Uint8Array(await b.arrayBuffer())));
      await plugin.save({ images });
    },
    async count() { return (await plugin.count()).count; },
    async clear() { await plugin.clear(); },
    async setInfo(info) { await plugin.setInfo(info); }   // D-day: 시작한 날짜, 이름표, 색
  };
}

const canceled = e => /cancel/i.test(String((e && e.message) || e));

export function makeNative({ fs, share, browser }) {
  const send = async options => {
    try { await share.share(options); return 'shared'; } catch (e) { if (canceled(e)) return 'cancel'; throw e; }
  };
  let saving = false;   // 같은 임시 파일을 두 번 동시에 쓰면 파일이 섞여요
  return {
    shareText: text => send({ text }),
    async shareBlob(blob, name) {
      if (saving) return 'cancel';
      saving = true;
      const path = String(name).replace(/[\\/]/g, '_');
      try {
        await writeBlobInChunks(fs, blob, path);
        const { uri } = await fs.getUri({ path, directory: 'CACHE' });
        return await send({ files: [uri] });
      } finally {
        try { await fs.deleteFile({ path, directory: 'CACHE' }); } catch (e) { /* 없으면 그만 */ }
        saving = false;
      }
    },
    openExternal: async url => { await browser.open({ url }); }
  };
}
