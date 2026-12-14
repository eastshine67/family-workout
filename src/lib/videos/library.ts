import { useSyncExternalStore } from 'react';
import type { WorkoutType } from '../types';
import { deleteVideoFile, requestPersist, saveVideoFile, storageInfo, type Backend } from './storage';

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

const KEY = 'fw.videos';
const RKEY = (id: string) => `fw.resume.${id}`;

function load(): VideoMeta[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as VideoMeta[];
  } catch {
    return [];
  }
}

let videos: VideoMeta[] = load();
const listeners = new Set<() => void>();

function commit(next: VideoMeta[]) {
  videos = next;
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
  listeners.forEach((l) => l());
}

export function useVideos(): VideoMeta[] {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => videos
  );
}

export function getVideo(id: string | null | undefined): VideoMeta | undefined {
  return id ? videos.find((v) => v.id === id) : undefined;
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

export function deriveId(name: string): string {
  const slug = name
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9가-힣]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || `video-${Date.now()}`;
}

/** 길이와 썸네일을 기기에서 직접 추출(서버 전송 없음). 실패해도 가져오기는 계속 진행 */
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

export async function importVideo(file: File, onProgress: (p: number) => void): Promise<VideoMeta> {
  const info = await storageInfo();
  if (info.quota && info.quota - info.usage < file.size * 1.05) {
    throw new NotEnoughSpaceError(`저장 공간 부족: ${(file.size / 1e6).toFixed(0)}MB 필요`);
  }
  await requestPersist();
  const id = deriveId(file.name);
  const existing = getVideo(id);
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
  commit([...videos.filter((v) => v.id !== id), meta].sort((a, b) => a.title.localeCompare(b.title)));
  return meta;
}

export async function removeVideo(id: string) {
  const v = getVideo(id);
  if (v) await deleteVideoFile(id, v.backend);
  try {
    localStorage.removeItem(RKEY(id));
  } catch {
    /* noop */
  }
  commit(videos.filter((x) => x.id !== id));
}

export function renameVideo(id: string, title: string) {
  commit(videos.map((v) => (v.id === id ? { ...v, title } : v)));
}

export function setVideoType(id: string, type: WorkoutType | null) {
  commit(videos.map((v) => (v.id === id ? { ...v, type } : v)));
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

export function durationMin(v: VideoMeta | undefined): number | null {
  return v?.durationSec ? Math.round(v.durationSec / 60) : null;
}
