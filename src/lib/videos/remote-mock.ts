// 미리보기·테스트 빌드 전용 가짜 가족 서버. 영상은 이 화면의 메모리에만 있고 새로고침하면 사라진다.
// 샘플 영상(demo/demo-sample.mp4)은 미리보기 빌드 폴더에 따로 복사한다(실제 앱에는 포함하지 않음).
import { FREE_STORAGE_BYTES, UploadCanceledError, type RemoteVideo, type RemoteVideoService } from './remote';

export function createMockVideos(uid: string): RemoteVideoService {
  let list: RemoteVideo[] = [
    {
      id: 'demo-sample-stretch',
      title: '아침 스트레칭(샘플)',
      fileName: 'Morning-Stretch.mp4',
      size: 897951,
      contentType: 'video/mp4',
      durationSec: 40,
      thumb: null,
      type: 'recovery',
      path: 'videos/demo-mom/demo-sample-stretch.mp4',
      uploadedBy: 'demo-mom',
      uploadedAt: Date.now() - 86400000 * 2
    }
  ];
  const blobs = new Map<string, Blob>();
  const urls = new Map<string, string>();
  const subs = new Set<(l: RemoteVideo[]) => void>();
  const emit = () => subs.forEach((cb) => cb(list));
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

  return {
    uid,
    freeBytes: FREE_STORAGE_BYTES,
    subscribe(cb) {
      subs.add(cb);
      setTimeout(() => cb(list), 0);
      return () => subs.delete(cb);
    },
    async upload(meta, blob, onProgress, signal) {
      // 실제 전송 대신 진행률만 흉내 낸다(약 2초)
      for (let i = 1; i <= 20; i++) {
        if (signal.aborted) throw new UploadCanceledError();
        await wait(100);
        onProgress(i / 20);
      }
      if (list.some((v) => v.id === meta.id)) throw Object.assign(new Error('exists'), { code: 'permission-denied' });
      const path = `videos/${uid}/${meta.id}.mp4`;
      blobs.set(path, blob);
      list = [...list, { ...meta, path, uploadedBy: uid, uploadedAt: Date.now() }];
      emit();
    },
    async url(v) {
      if (v.path.startsWith('videos/demo-mom/')) return new URL('demo-sample.mp4', location.href).href;
      const hit = urls.get(v.path);
      if (hit) return hit;
      const b = blobs.get(v.path);
      if (!b) throw new Error('not found');
      const u = URL.createObjectURL(b);
      urls.set(v.path, u);
      return u;
    },
    async update(id, patch) {
      list = list.map((v) => (v.id === id ? { ...v, ...patch } : v));
      emit();
    },
    async remove(v) {
      if (v.uploadedBy !== uid) throw Object.assign(new Error('denied'), { code: 'permission-denied' });
      blobs.delete(v.path);
      const u = urls.get(v.path);
      if (u) URL.revokeObjectURL(u);
      urls.delete(v.path);
      list = list.filter((x) => x.id !== v.id);
      emit();
    }
  };
}
