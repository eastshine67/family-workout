// 올리기·내려받기·가져오기 진행 상황. 영상 탭을 벗어나도 계속 진행되고, 돌아오면 그대로 보인다.
import { useSyncExternalStore } from 'react';

export type TransferKind = 'upload' | 'download' | 'import';

export interface Transfer {
  key: string;
  kind: TransferKind;
  videoId: string;
  name: string;
  progress: number;
  state: 'waiting' | 'running' | 'done' | 'error';
  error?: string;
  cancel?: () => void;
}

let list: Transfer[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function useTransfers(): Transfer[] {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => list
  );
}

let seq = 0;

export function addTransfer(t: Omit<Transfer, 'key' | 'progress' | 'state'>): string {
  const key = `t${++seq}`;
  list = [...list, { ...t, key, progress: 0, state: 'waiting' }];
  emit();
  syncWakeLock();
  return key;
}

export function patchTransfer(key: string, patch: Partial<Transfer>) {
  list = list.map((t) => (t.key === key ? { ...t, ...patch } : t));
  emit();
  if (patch.state) syncWakeLock();
}

export function finishTransfer(key: string, error?: string) {
  patchTransfer(key, error ? { state: 'error', error, cancel: undefined } : { state: 'done', progress: 1, cancel: undefined });
  if (!error) setTimeout(() => dismissTransfer(key), 2500);
}

export function dismissTransfer(key: string) {
  list = list.filter((t) => t.key !== key);
  emit();
  syncWakeLock();
}

export function isBusy(videoId: string, kind?: TransferKind): boolean {
  return list.some((t) => t.videoId === videoId && (t.state === 'running' || t.state === 'waiting') && (!kind || t.kind === kind));
}

// 올리거나 내려받는 동안 화면이 꺼지지 않게(지원하는 기기에서만)
type Sentinel = { release(): Promise<void> };
let lock: Sentinel | null = null;
let asking = false;

function syncWakeLock() {
  const active = list.some((t) => t.state === 'running' || t.state === 'waiting');
  const wl = (navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<Sentinel> } }).wakeLock;
  if (active && !lock && !asking && wl) {
    asking = true;
    wl.request('screen')
      .then((s) => {
        lock = s;
        if (!list.some((t) => t.state === 'running' || t.state === 'waiting')) void releaseLock();
      })
      .catch(() => {})
      .finally(() => (asking = false));
  } else if (!active && lock) {
    void releaseLock();
  }
}

async function releaseLock() {
  const l = lock;
  lock = null;
  try {
    await l?.release();
  } catch {
    /* noop */
  }
}

// 화면을 다시 켜면 잠금이 풀리므로 다시 요청
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      lock = null;
      syncWakeLock();
    }
  });
}
