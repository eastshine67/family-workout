// 가족 서버(Firebase Storage)에 올린 영상. 목록 정보는 Firestore videos/{id} 문서에 있다.
import type { WorkoutType } from '../types';

export interface RemoteVideo {
  id: string;
  title: string;
  series?: string;
  fileName: string;
  size: number;
  contentType: string;
  durationSec?: number | null;
  thumb?: string | null;
  type: WorkoutType | null;
  /** Storage 경로: videos/{올린 사람 uid}/{id}.mp4 */
  path: string;
  uploadedBy: string;
  uploadedAt: number;
}

/** 올릴 때 앱이 채우는 정보(경로·올린 사람·시각은 서비스가 채움) */
export type RemoteVideoInput = Omit<RemoteVideo, 'path' | 'uploadedBy' | 'uploadedAt'>;

export interface RemoteVideoService {
  /** 지금 로그인한 사람 */
  uid: string;
  /** 무료로 쓸 수 있는 저장 용량(바이트). 화면 안내용 */
  freeBytes: number;
  subscribe(cb: (list: RemoteVideo[]) => void): () => void;
  upload(meta: RemoteVideoInput, blob: Blob, onProgress: (p: number) => void, signal: AbortSignal): Promise<void>;
  /** 재생·내려받기에 쓰는 주소 */
  url(v: RemoteVideo): Promise<string>;
  update(id: string, patch: { title?: string; type?: WorkoutType | null }): Promise<void>;
  /** 올린 사람만 가능(보안 규칙으로도 막음) */
  remove(v: RemoteVideo): Promise<void>;
}

export class AlreadyOnServerError extends Error {}
export class UploadCanceledError extends Error {}
export class TooLargeError extends Error {}

/** 보안 규칙과 같은 한도: 영상 하나 1GiB 미만 */
export const MAX_UPLOAD_BYTES = 1024 ** 3;

/** Firebase Storage(미국 리전) 무료 저장 용량. 실제 한도(5GiB)보다 조금 낮은 5GB로 잡아 미리 알린다 */
export const FREE_STORAGE_BYTES = 5e9;
