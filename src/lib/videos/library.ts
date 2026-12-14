import { useSyncExternalStore } from 'react';
import type { WorkoutType } from '../types';
import { AlreadyOnServerError, MAX_UPLOAD_BYTES, TooLargeError, UploadCanceledError, type RemoteVideo, type RemoteVideoInput, type RemoteVideoService } from './remote';
import { deleteVideoFile, getVideoFile, requestPersist, saveVideoFile, saveVideoStream, storageInfo, type Backend } from './storage';
import { addTransfer, dismissTransfer, finishTransfer, isBusy, patchTransfer } from './transfers';

/** 이 기기에 저장된 영상 사본 */
export interface VideoMeta {
  id: string;
  title: string;
  series?: string;
  fileName: string;
  size: number;
  durationSec?: number;
  importedAt: number;
  backend: Backend;
  thumb?: string;
  type?: WorkoutType | null;
}

/** 화면에 보이는 영상 하나: 가족 서버에 있거나, 이 기기에 있거나, 둘 다 */
export interface VideoItem {
  id: string;
  title: string;
  series?: string;
  fileName: string;
  size: number;
  durationSec?: number;
  thumb?: string;
  type?: WorkoutType | null;
  local?: VideoMeta;
  remote?: RemoteVideo;
}

const KEY = 'fw.videos';
const RKEY = (id: string) => `fw.resume.${id}`;

function load(): VideoMeta[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as VideoMeta[];
  } catch {
    return [];
  }
}

let localList: VideoMeta[] = load();
let remoteList: RemoteVideo[] = [];
let service: RemoteVideoService | null = null;
let merged: VideoItem[] = [];
const listeners = new Set<() => void>();

function rebuild() {
  const byId = new Map<string, VideoItem>();
  for (const r of remoteList) {
    byId.set(r.id, {
      id: r.id,
      title: r.title,
      series: r.series,
      fileName: r.fileName,
      size: r.size,
      durationSec: r.durationSec ?? undefined,
      thumb: r.thumb ?? undefined,
      type: r.type,
      remote: r
    });
  }
  for (const l of localList) {
    const e = byId.get(l.id);
    if (e) {
      // 제목·유형은 가족이 함께 보는 서버 정보를 따른다
      e.local = l;
      e.thumb ??= l.thumb;
      e.durationSec ??= l.durationSec;
    } else {
      byId.set(l.id, { ...l, local: l });
    }
  }
  merged = [...byId.values()].sort((a, b) => a.title.localeCompare(b.title, 'ko'));
  listeners.forEach((l) => l());
}
rebuild();

function commitLocal(next: VideoMeta[]) {
  localList = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // 썸네일 때문에 용량이 넘치면 썸네일 없이 저장
    try {
      localStorage.setItem(KEY, JSON.stringify(next.map(({ thumb: _t, ...v }) => v)));
    } catch {
      /* noop */
    }
  }
  rebuild();
}

/** 가족 서버 연결. 화면 틀(Shell)이 로그인한 사람의 서비스로 한 번 연결한다. */
export function attachRemote(s: RemoteVideoService | null): () => void {
  service = s;
  remoteList = [];
  rebuild();
  if (!s) return () => {};
  const unsub = s.subscribe((l) => {
    if (service !== s) return;
    remoteList = l;
    rebuild();
  });
  return () => {
    unsub();
    if (service === s) {
      service = null;
      remoteList = [];
      rebuild();
    }
  };
}

export function getRemoteService(): RemoteVideoService | null {
  return service;
}

export function useVideos(): VideoItem[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => merged
  );
}

export function getVideo(id: string | null | undefined): VideoItem | undefined {
  return id ? merged.find((v) => v.id === id) : undefined;
}

export function serverBytes(): number {
  return remoteList.reduce((a, v) => a + (v.size || 0), 0);
}

/** "F45-At-Home-Miami-Nights.MP4" → "Miami Nights" */
export function deriveTitle(name: string): { title: string; series?: string } {
  const base = name.replace(/\.[^.]+$/, '');
  const isF45 = /^F45[-_ ]*At[-_ ]*Home/i.test(base);
  const title = base
    .replace(/^F45[-_ ]*At[-_ ]*Home[-_ ]*/i, '')
    .replace(/_\d+$/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { title: title || base, series: isF45 ? 'F45 At Home' : undefined };
}

/**
 * 알려진 F45 At Home 영상의 운동 유형(F45 공식·대학 체육시설 안내 기준).
 * 목록에 없으면 null — 사용자가 영상 메뉴에서 직접 지정.
 */
const KNOWN_TYPES: [RegExp, WorkoutType][] = [
  [/athletica|foxtrot|gravity/i, 'cardio'],
  [/romans|panthers/i, 'strength'],
  [/miami\s*nights/i, 'hybrid']
];

export function guessType(title: string): WorkoutType | null {
  for (const [re, t] of KNOWN_TYPES) if (re.test(title)) return t;
  return null;
}

/** 같은 파일 이름이면 가족 모두 같은 id → 서버 영상과 각자 기기의 사본이 하나로 묶인다 */
export function deriveId(name: string): string {
  const slug = name
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || `video-${Date.now()}`;
}

/** 길이와 썸네일을 기기에서 직접 추출. 실패해도 가져오기는 계속 진행 */
export function probeVideo(blob: Blob, timeoutMs = 12000): Promise<{ durationSec?: number; thumb?: string }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const v = document.createElement('video');
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';
    let finished = false;
    const finish = (r: { durationSec?: number; thumb?: string }) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      v.pause();
      v.removeAttribute('src');
      v.load();
      URL.revokeObjectURL(url);
      resolve(r);
    };
    const dur = () => (isFinite(v.duration) && v.duration > 0 ? v.duration : undefined);
    const timer = setTimeout(() => finish({ durationSec: dur() }), timeoutMs);
    v.addEventListener('loadedmetadata', () => {
      const d = dur() ?? 0;
      v.currentTime = Math.min(150, d * 0.2);
    });
    v.addEventListener('seeked', () => {
      try {
        const w = 360;
        const h = v.videoWidth ? Math.round((w * v.videoHeight) / v.videoWidth) : 203;
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d')!.drawImage(v, 0, 0, w, h);
        finish({ durationSec: dur(), thumb: c.toDataURL('image/jpeg', 0.7) });
      } catch {
        finish({ durationSec: dur() });
      }
    });
    v.addEventListener('error', () => finish({}));
    v.src = url;
  });
}

export class NotEnoughSpaceError extends Error {}

async function ensureSpace(bytes: number) {
  const info = await storageInfo();
  if (info.quota && info.quota - info.usage < bytes * 1.05) {
    throw new NotEnoughSpaceError(`저장 공간 부족: ${(bytes / 1e6).toFixed(0)}MB 필요`);
  }
  await requestPersist();
}

/** 이 기기에만 저장(가족 서버 없이 쓰는 모드) */
export async function importVideo(file: File, onProgress: (p: number) => void): Promise<VideoMeta> {
  await ensureSpace(file.size);
  const id = deriveId(file.name);
  const existing = localList.find((v) => v.id === id);
  if (existing) await deleteVideoFile(id, existing.backend);
  const backend = await saveVideoFile(id, file, onProgress);
  const probe = await probeVideo(file);
  const { title, series } = deriveTitle(file.name);
  const meta: VideoMeta = {
    id,
    title: existing?.title ?? title,
    series,
    fileName: file.name,
    size: file.size,
    durationSec: probe.durationSec,
    importedAt: Date.now(),
    backend,
    thumb: probe.thumb,
    type: existing?.type ?? guessType(title)
  };
  commitLocal([...localList.filter((v) => v.id !== id), meta]);
  return meta;
}

/** 가져오기 여러 개를 진행 목록에 올려 차례로 처리 */
export async function importFiles(files: File[]): Promise<number> {
  const jobs = files.map((f) => ({ f, key: addTransfer({ kind: 'import', videoId: deriveId(f.name), name: deriveTitle(f.name).title }) }));
  let ok = 0;
  for (const { f, key } of jobs) {
    patchTransfer(key, { state: 'running' });
    try {
      await importVideo(f, (p) => patchTransfer(key, { progress: p }));
      finishTransfer(key);
      ok++;
    } catch (e) {
      console.error(e);
      finishTransfer(key, errorText(e, 'import'));
    }
  }
  return ok;
}

// ---------- 가족 서버 ----------

export function errorText(e: unknown, kind: 'upload' | 'download' | 'import'): string {
  if (e instanceof AlreadyOnServerError) return '이미 가족 서버에 있어요';
  if (e instanceof TooLargeError) return '1GB가 넘는 영상은 올릴 수 없어요';
  if (e instanceof NotEnoughSpaceError) return 'iPhone 저장 공간이 부족해요';
  const code = (e as { code?: string })?.code ?? '';
  if (code === 'storage/unauthorized' || code === 'permission-denied')
    return kind === 'upload' ? '올릴 권한이 없어요. 같은 영상이 이미 있거나 서버 설정이 필요해요' : '볼 권한이 없어요. 가족 등록을 확인해 주세요';
  if (code === 'storage/quota-exceeded') return '서버 용량이나 요금제 한도를 넘었어요';
  if (code === 'storage/retry-limit-exceeded' || code === 'unavailable') return '인터넷 연결이 끊겨 멈췄어요. 다시 시도해 주세요';
  if (code === 'storage/object-not-found') return '서버에서 영상을 찾을 수 없어요';
  if (kind === 'upload') return '올리지 못했어요. 다시 시도해 주세요';
  if (kind === 'download') return '내려받지 못했어요. 인터넷 연결이나 서버 설정(CORS)을 확인해 주세요';
  return '저장하지 못했어요. 다시 시도해 주세요';
}

const isCancel = (e: unknown) => e instanceof UploadCanceledError || (e as { name?: string })?.name === 'AbortError';

/** 한 번에 하나씩 올린다(휴대폰 회선·메모리 부담을 줄임) */
let queue: Promise<void> = Promise.resolve();
function enqueue(task: () => Promise<void>) {
  queue = queue.then(task, task);
  return queue;
}

function startJob(kind: 'upload' | 'download', videoId: string, name: string) {
  const ac = new AbortController();
  const key = addTransfer({ kind, videoId, name, cancel: () => ac.abort() });
  return { key, ac };
}

async function runJob(key: string, ac: AbortController, kind: 'upload' | 'download', work: () => Promise<void>) {
  if (ac.signal.aborted) return dismissTransfer(key);
  patchTransfer(key, { state: 'running' });
  try {
    await work();
    finishTransfer(key);
  } catch (e) {
    if (isCancel(e) || ac.signal.aborted) dismissTransfer(key);
    else {
      console.error(e);
      finishTransfer(key, errorText(e, kind));
    }
  }
}

/** 고른 파일을 가족 서버에 올린다. keepLocal이면 이 iPhone에도 사본을 둔다. */
export function uploadFiles(files: File[], keepLocal: boolean) {
  const s = service;
  if (!s) return;
  for (const file of files) {
    const id = deriveId(file.name);
    const name = deriveTitle(file.name).title;
    const { key, ac } = startJob('upload', id, name);
    void enqueue(() =>
      runJob(key, ac, 'upload', async () => {
        if (remoteList.some((v) => v.id === id)) throw new AlreadyOnServerError();
        if (file.size >= MAX_UPLOAD_BYTES) throw new TooLargeError();
        const existing = localList.find((v) => v.id === id);
        const saveLocal = keepLocal && !existing;
        if (saveLocal) await ensureSpace(file.size);
        const probe = await probeVideo(file);
        const { title, series } = deriveTitle(file.name);
        const meta: RemoteVideoInput = {
          id,
          title: existing?.title ?? title,
          series,
          fileName: file.name,
          size: file.size,
          contentType: file.type || 'video/mp4',
          durationSec: probe.durationSec ?? existing?.durationSec ?? null,
          thumb: probe.thumb ?? existing?.thumb ?? null,
          type: existing?.type ?? guessType(title)
        };
        const share = saveLocal ? 0.85 : 1;
        await s.upload(meta, file, (p) => patchTransfer(key, { progress: p * share }), ac.signal);
        if (saveLocal) {
          const backend = await saveVideoFile(id, file, (p) => patchTransfer(key, { progress: share + (1 - share) * p }));
          commitLocal([
            ...localList.filter((v) => v.id !== id),
            {
              id,
              title: meta.title,
              series,
              fileName: file.name,
              size: file.size,
              durationSec: meta.durationSec ?? undefined,
              importedAt: Date.now(),
              backend,
              thumb: meta.thumb ?? undefined,
              type: meta.type
            }
          ]);
        }
      })
    );
  }
}

/** 이 기기에만 있던 영상을 가족 서버에 올린다 */
export function uploadLocal(id: string) {
  const s = service;
  const l = localList.find((v) => v.id === id);
  if (!s || !l || isBusy(id)) return;
  const { key, ac } = startJob('upload', id, l.title);
  void enqueue(() =>
    runJob(key, ac, 'upload', async () => {
      if (remoteList.some((v) => v.id === id)) throw new AlreadyOnServerError();
      const blob = await getVideoFile(l.id, l.backend);
      if (!blob) throw Object.assign(new Error('missing'), { code: 'storage/object-not-found' });
      if (blob.size >= MAX_UPLOAD_BYTES) throw new TooLargeError();
      const meta: RemoteVideoInput = {
        id,
        title: l.title,
        series: l.series,
        fileName: l.fileName,
        size: blob.size,
        contentType: /\.mov$/i.test(l.fileName) ? 'video/quicktime' : 'video/mp4',
        durationSec: l.durationSec ?? null,
        thumb: l.thumb ?? null,
        type: l.type ?? null
      };
      await s.upload(meta, blob, (p) => patchTransfer(key, { progress: p }), ac.signal);
    })
  );
}

/** 가족 서버 영상을 이 iPhone에 내려받아 인터넷 없이 볼 수 있게 한다 */
export function saveToDevice(id: string) {
  const s = service;
  const r = remoteList.find((v) => v.id === id);
  if (!s || !r || isBusy(id)) return;
  const { key, ac } = startJob('download', id, r.title);
  void runJob(key, ac, 'download', async () => {
    await ensureSpace(r.size);
    const url = await s.url(r);
    const res = await fetch(url, { signal: ac.signal });
    if (!res.ok || !res.body) throw Object.assign(new Error(`HTTP ${res.status}`), { code: res.status === 403 ? 'storage/unauthorized' : '' });
    const size = Number(res.headers.get('content-length')) || r.size;
    const backend = await saveVideoStream(id, res.body, size, (p) => patchTransfer(key, { progress: p }), ac.signal);
    commitLocal([
      ...localList.filter((v) => v.id !== id),
      {
        id,
        title: r.title,
        series: r.series,
        fileName: r.fileName,
        size,
        durationSec: r.durationSec ?? undefined,
        importedAt: Date.now(),
        backend,
        thumb: r.thumb ?? undefined,
        type: r.type
      }
    ]);
  });
}

/** 재생 주소: 이 기기 사본이 있으면 그 파일, 없으면 가족 서버 */
export async function remoteUrl(r: RemoteVideo): Promise<string> {
  if (!service) throw new Error('no service');
  return service.url(r);
}

export async function removeFromServer(id: string) {
  const r = remoteList.find((v) => v.id === id);
  if (!service || !r) return;
  await service.remove(r);
}

/** 이 기기의 사본만 지운다. 서버에 남아 있으면 이어보기 위치도 남긴다 */
export async function removeFromDevice(id: string) {
  const v = localList.find((x) => x.id === id);
  if (v) await deleteVideoFile(id, v.backend);
  if (!remoteList.some((r) => r.id === id)) {
    try {
      localStorage.removeItem(RKEY(id));
    } catch {
      /* noop */
    }
  }
  commitLocal(localList.filter((x) => x.id !== id));
}

/** 이름·유형 바꾸기. 서버 영상이면 가족 모두에게 반영 */
export async function updateVideo(id: string, patch: { title: string; type: WorkoutType | null }) {
  const r = remoteList.find((v) => v.id === id);
  if (r && service) await service.update(id, patch);
  if (localList.some((v) => v.id === id)) commitLocal(localList.map((v) => (v.id === id ? { ...v, ...patch } : v)));
}

export function getResume(id: string): number {
  try {
    return Number(localStorage.getItem(RKEY(id)) ?? 0) || 0;
  } catch {
    return 0;
  }
}

export function setResume(id: string, sec: number) {
  try {
    localStorage.setItem(RKEY(id), String(Math.floor(sec)));
  } catch {
    /* noop */
  }
  listeners.forEach((l) => l());
}

export function durationMin(v: { durationSec?: number | null } | undefined): number | null {
  return v?.durationSec ? Math.round(v.durationSec / 60) : null;
}
