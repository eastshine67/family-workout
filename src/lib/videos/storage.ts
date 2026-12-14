// 이 기기의 영상 파일 저장소: 1순위 OPFS(앱 내부 파일 저장소), 실패 시 IndexedDB.
// 가족 서버로 올리는 일은 remote-*.ts가 맡고, 여기는 기기 안 저장만 다룬다.

export type Backend = 'opfs' | 'idb';

const DIR = 'videos';
const CHUNK = 8 * 1024 * 1024;

const fileName = (id: string) => `${id}.mp4`;

async function opfsDir(): Promise<FileSystemDirectoryHandle | null> {
  try {
    if (!navigator.storage?.getDirectory) return null;
    const root = await navigator.storage.getDirectory();
    return await root.getDirectoryHandle(DIR, { create: true });
  } catch {
    return null;
  }
}

type WritableHandle = FileSystemFileHandle & {
  createWritable?: () => Promise<{ write(d: Blob): Promise<void>; close(): Promise<void>; abort?(): Promise<void> }>;
};

async function writeWithWritable(fh: WritableHandle, file: File, onProgress: (p: number) => void) {
  const w = await fh.createWritable!();
  try {
    for (let off = 0; off < file.size; off += CHUNK) {
      await w.write(file.slice(off, Math.min(off + CHUNK, file.size)));
      onProgress(Math.min(1, (off + CHUNK) / file.size));
    }
    await w.close();
  } catch (e) {
    try {
      await w.abort?.();
    } catch {
      /* noop */
    }
    throw e;
  }
}

function writeWithWorker(name: string, file: File, onProgress: (p: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    let worker: Worker;
    try {
      worker = new Worker(new URL('./opfs-worker.ts', import.meta.url), { type: 'module' });
    } catch (e) {
      reject(e);
      return;
    }
    worker.onmessage = (e: MessageEvent<{ type: string; value?: number; message?: string }>) => {
      if (e.data.type === 'progress') onProgress(e.data.value ?? 0);
      else if (e.data.type === 'done') {
        worker.terminate();
        resolve();
      } else if (e.data.type === 'error') {
        worker.terminate();
        reject(new Error(e.data.message));
      }
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(new Error(e.message || 'worker error'));
    };
    worker.postMessage({ name, file });
  });
}

// ---------- IndexedDB 폴백 ----------
const IDB_NAME = 'fw-videos';
const IDB_STORE = 'files';

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(IDB_STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbOp<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  const db = await idb();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, mode);
    const req = fn(tx.objectStore(IDB_STORE));
    tx.oncomplete = () => resolve(req.result as T);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

// ---------- 공개 API ----------

export async function saveVideoFile(id: string, file: File, onProgress: (p: number) => void): Promise<Backend> {
  const dir = await opfsDir();
  if (dir) {
    const name = fileName(id);
    try {
      const fh = (await dir.getFileHandle(name, { create: true })) as WritableHandle;
      if (typeof fh.createWritable === 'function') await writeWithWritable(fh, file, onProgress);
      else await writeWithWorker(name, file, onProgress);
      const saved = await fh.getFile();
      if (saved.size !== file.size) throw new Error(`size mismatch ${saved.size} != ${file.size}`);
      return 'opfs';
    } catch (e) {
      console.warn('OPFS 저장 실패, IndexedDB로 전환', e);
      try {
        await dir.removeEntry(name);
      } catch {
        /* noop */
      }
    }
  }
  await idbOp('readwrite', (s) => s.put(file, id));
  onProgress(1);
  return 'idb';
}

// ---------- 내려받는 데이터를 조각으로 저장 ----------

interface ChunkWriter {
  backend: Backend;
  write(chunk: Uint8Array<ArrayBuffer>): Promise<void>;
  close(): Promise<void>;
  abort(): Promise<void>;
}

/** iOS 16.4~18: 워커에 4MB씩 모아 보내고, 쓰기가 끝났다는 응답을 받은 뒤 다음 조각을 보낸다. */
function workerWriter(name: string): Promise<ChunkWriter> {
  const worker = new Worker(new URL('./opfs-worker.ts', import.meta.url), { type: 'module' });
  let pending: { resolve: () => void; reject: (e: Error) => void } | null = null;
  worker.onmessage = (e: MessageEvent<{ type: string; message?: string }>) => {
    const p = pending;
    pending = null;
    if (!p) return;
    if (e.data.type === 'error') p.reject(new Error(e.data.message));
    else p.resolve();
  };
  worker.onerror = (e) => {
    pending?.reject(new Error(e.message || 'worker error'));
    pending = null;
  };
  const send = (msg: unknown, transfer: Transferable[] = []) =>
    new Promise<void>((resolve, reject) => {
      pending = { resolve, reject };
      worker.postMessage(msg, transfer);
    });
  let parts: Uint8Array<ArrayBuffer>[] = [];
  let partBytes = 0;
  const flush = async () => {
    if (!partBytes) return;
    const buf = new Uint8Array(partBytes);
    let o = 0;
    for (const p of parts) {
      buf.set(p, o);
      o += p.length;
    }
    parts = [];
    partBytes = 0;
    await send({ op: 'chunk', buf: buf.buffer }, [buf.buffer]);
  };
  return send({ op: 'open', name }).then(() => ({
    backend: 'opfs' as const,
    async write(chunk) {
      parts.push(chunk);
      partBytes += chunk.length;
      if (partBytes >= 4 * 1024 * 1024) await flush();
    },
    async close() {
      await flush();
      await send({ op: 'close' });
      worker.terminate();
    },
    async abort() {
      try {
        await send({ op: 'abort' });
      } finally {
        worker.terminate();
      }
    }
  }));
}

async function openWriter(id: string): Promise<ChunkWriter> {
  const dir = await opfsDir();
  if (dir) {
    const name = fileName(id);
    try {
      const fh = (await dir.getFileHandle(name, { create: true })) as WritableHandle;
      if (typeof fh.createWritable === 'function') {
        const w = await fh.createWritable();
        return {
          backend: 'opfs',
          write: (c) => w.write(new Blob([c])),
          close: () => w.close(),
          abort: async () => {
            await w.abort?.();
          }
        };
      }
      return await workerWriter(name);
    } catch (e) {
      console.warn('OPFS를 쓸 수 없어 IndexedDB로 저장', e);
    }
  }
  // 마지막 수단: 메모리에 모았다가 IndexedDB에 한 번에 저장
  const parts: Uint8Array<ArrayBuffer>[] = [];
  return {
    backend: 'idb',
    async write(c) {
      parts.push(c);
    },
    async close() {
      await idbOp('readwrite', (s) => s.put(new Blob(parts, { type: 'video/mp4' }), id));
    },
    async abort() {
      parts.length = 0;
    }
  };
}

/** 서버에서 받은 영상을 이 기기에 저장. 크기가 맞지 않거나 중간에 멈추면 저장한 조각을 지운다. */
export async function saveVideoStream(
  id: string,
  body: ReadableStream<Uint8Array<ArrayBuffer>>,
  size: number,
  onProgress: (p: number) => void,
  signal: AbortSignal
): Promise<Backend> {
  const writer = await openWriter(id);
  const reader = body.getReader();
  let got = 0;
  try {
    for (;;) {
      if (signal.aborted) throw new DOMException('canceled', 'AbortError');
      const { done, value } = await reader.read();
      if (done) break;
      if (!value?.length) continue;
      await writer.write(value);
      got += value.length;
      if (size) onProgress(Math.min(1, got / size));
    }
    if (size && got !== size) throw new Error(`size mismatch ${got} != ${size}`);
    await writer.close();
    onProgress(1);
    return writer.backend;
  } catch (e) {
    try {
      await reader.cancel();
    } catch {
      /* noop */
    }
    await writer.abort().catch(() => {});
    await deleteVideoFile(id, writer.backend);
    throw e;
  }
}

export async function getVideoFile(id: string, backend: Backend): Promise<Blob | null> {
  try {
    if (backend === 'opfs') {
      const dir = await opfsDir();
      if (!dir) return null;
      const fh = await dir.getFileHandle(fileName(id));
      return await fh.getFile();
    }
    return (await idbOp<Blob | undefined>('readonly', (s) => s.get(id))) ?? null;
  } catch {
    return null;
  }
}

export async function deleteVideoFile(id: string, backend: Backend) {
  try {
    if (backend === 'opfs') {
      const dir = await opfsDir();
      await dir?.removeEntry(fileName(id));
    } else {
      await idbOp('readwrite', (s) => s.delete(id));
    }
  } catch {
    /* 이미 없음 */
  }
}

export interface StorageInfo {
  usage: number;
  quota: number;
  persisted: boolean | null;
}

export async function storageInfo(): Promise<StorageInfo> {
  let usage = 0;
  let quota = 0;
  let persisted: boolean | null = null;
  try {
    const est = await navigator.storage?.estimate?.();
    usage = est?.usage ?? 0;
    quota = est?.quota ?? 0;
  } catch {
    /* noop */
  }
  try {
    persisted = (await navigator.storage?.persisted?.()) ?? null;
  } catch {
    /* noop */
  }
  return { usage, quota, persisted };
}

export async function requestPersist(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
