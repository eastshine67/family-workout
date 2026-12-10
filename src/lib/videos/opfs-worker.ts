/// <reference lib="webworker" />
// iOS 16.4~18 Safari는 메인 스레드의 createWritable()을 지원하지 않으므로
// 워커의 createSyncAccessHandle()로 OPFS에 나눠 쓴다.
// 구버전 Safari는 SyncAccessHandle 메서드가 Promise를 돌려주므로 모두 await 한다.

type SyncHandle = {
  write(buf: Uint8Array, opts: { at: number }): number | Promise<number>;
  truncate(n: number): void | Promise<void>;
  flush(): void | Promise<void>;
  close(): void | Promise<void>;
};

const CHUNK = 4 * 1024 * 1024;

self.onmessage = async (e: MessageEvent<{ name: string; file: File }>) => {
  const { name, file } = e.data;
  try {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle('videos', { create: true });
    const fh = await dir.getFileHandle(name, { create: true });
    const handle = (await (fh as unknown as { createSyncAccessHandle(): Promise<SyncHandle> }).createSyncAccessHandle());
    try {
      await handle.truncate(0);
      let off = 0;
      while (off < file.size) {
        const buf = new Uint8Array(await file.slice(off, off + CHUNK).arrayBuffer());
        let written = 0;
        while (written < buf.length) {
          const n = await handle.write(buf.subarray(written), { at: off + written });
          if (!n) throw new Error('write returned 0');
          written += n;
        }
        off += buf.length;
        (self as unknown as Worker).postMessage({ type: 'progress', value: off / file.size });
      }
      await handle.flush();
    } finally {
      await handle.close();
    }
    (self as unknown as Worker).postMessage({ type: 'done' });
  } catch (err) {
    (self as unknown as Worker).postMessage({ type: 'error', message: String(err) });
  }
};
