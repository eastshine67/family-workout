/// <reference lib="webworker" />
// iOS 16.4~18 Safari는 메인 스레드의 createWritable()을 지원하지 않으므로
// 워커의 createSyncAccessHandle()로 OPFS에 나눠 쓴다.
// 구버전 Safari는 SyncAccessHandle 메서드가 Promise를 돌려주므로 모두 await 한다.
//
// 메시지 두 가지
// 1) { name, file }                        파일 하나를 통째로 저장(영상 가져오기)
// 2) { op: 'open' | 'chunk' | 'close' | 'abort', ... }  내려받는 데이터를 조각으로 저장(서버 영상 저장)

type SyncHandle = {
  write(buf: Uint8Array, opts: { at: number }): number | Promise<number>;
  truncate(n: number): void | Promise<void>;
  flush(): void | Promise<void>;
  close(): void | Promise<void>;
};

const CHUNK = 4 * 1024 * 1024;
const post = (m: unknown) => (self as unknown as Worker).postMessage(m);

async function openHandle(name: string): Promise<SyncHandle> {
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle('videos', { create: true });
  const fh = await dir.getFileHandle(name, { create: true });
  const handle = await (fh as unknown as { createSyncAccessHandle(): Promise<SyncHandle> }).createSyncAccessHandle();
  await handle.truncate(0);
  return handle;
}

async function writeAll(handle: SyncHandle, buf: Uint8Array, at: number) {
  let written = 0;
  while (written < buf.length) {
    const n = await handle.write(buf.subarray(written), { at: at + written });
    if (!n) throw new Error('write returned 0');
    written += n;
  }
}

let stream: { handle: SyncHandle; off: number; name: string } | null = null;

type Msg =
  | { name: string; file: File; op?: undefined }
  | { op: 'open'; name: string }
  | { op: 'chunk'; buf: ArrayBuffer }
  | { op: 'close' }
  | { op: 'abort' };

self.onmessage = async (e: MessageEvent<Msg>) => {
  const m = e.data;
  try {
    if (m.op === undefined) {
      const { name, file } = m;
      const handle = await openHandle(name);
      try {
        let off = 0;
        while (off < file.size) {
          const buf = new Uint8Array(await file.slice(off, off + CHUNK).arrayBuffer());
          await writeAll(handle, buf, off);
          off += buf.length;
          post({ type: 'progress', value: off / file.size });
        }
        await handle.flush();
      } finally {
        await handle.close();
      }
      post({ type: 'done' });
      return;
    }
    if (m.op === 'open') {
      stream = { handle: await openHandle(m.name), off: 0, name: m.name };
      post({ type: 'ack' });
    } else if (m.op === 'chunk') {
      if (!stream) throw new Error('not open');
      const buf = new Uint8Array(m.buf);
      await writeAll(stream.handle, buf, stream.off);
      stream.off += buf.length;
      post({ type: 'ack' });
    } else if (m.op === 'close') {
      if (!stream) throw new Error('not open');
      await stream.handle.flush();
      await stream.handle.close();
      stream = null;
      post({ type: 'done' });
    } else if (m.op === 'abort') {
      if (stream) {
        try {
          await stream.handle.close();
        } catch {
          /* noop */
        }
        stream = null;
      }
      post({ type: 'done' });
    }
  } catch (err) {
    post({ type: 'error', message: String(err) });
  }
};
