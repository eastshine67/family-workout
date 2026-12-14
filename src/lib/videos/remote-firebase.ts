// Firebase Storage에 영상을 올리고, Firestore videos 컬렉션에 목록 정보를 둔다.
// firebase/storage는 처음 올리거나 재생할 때만 불러온다(첫 화면 용량 절약).
import type { FirebaseApp } from 'firebase/app';
import { collection, deleteDoc, doc, onSnapshot, setDoc, updateDoc, type Firestore } from 'firebase/firestore';
import { FREE_STORAGE_BYTES, UploadCanceledError, type RemoteVideo, type RemoteVideoService } from './remote';

type StorageMod = typeof import('firebase/storage');

function toRemote(id: string, d: Record<string, unknown>): RemoteVideo {
  return {
    id,
    title: String(d.title ?? id),
    series: (d.series as string | undefined) ?? undefined,
    fileName: String(d.fileName ?? ''),
    size: Number(d.size ?? 0),
    contentType: String(d.contentType ?? 'video/mp4'),
    durationSec: (d.durationSec as number | null | undefined) ?? null,
    thumb: (d.thumb as string | null | undefined) ?? null,
    type: (d.type as RemoteVideo['type']) ?? null,
    path: String(d.path ?? ''),
    uploadedBy: String(d.uploadedBy ?? ''),
    uploadedAt: Number(d.uploadedAt ?? 0)
  };
}

export function createFirebaseVideos(app: FirebaseApp, db: Firestore, uid: string): RemoteVideoService {
  let modP: Promise<{ mod: StorageMod; storage: ReturnType<StorageMod['getStorage']> }> | null = null;
  const load = () =>
    (modP ??= import('firebase/storage').then((mod) => ({ mod, storage: mod.getStorage(app) })).catch((e) => {
      modP = null;
      throw e;
    }));
  const urls = new Map<string, string>();

  return {
    uid,
    freeBytes: FREE_STORAGE_BYTES,

    subscribe(cb) {
      return onSnapshot(
        collection(db, 'videos'),
        (snap) => cb(snap.docs.map((d) => toRemote(d.id, d.data()))),
        (e) => console.warn('videos', e)
      );
    },

    async upload(meta, blob, onProgress, signal) {
      const { mod, storage } = await load();
      if (signal.aborted) throw new UploadCanceledError();
      const path = `videos/${uid}/${meta.id}.mp4`;
      const r = mod.ref(storage, path);
      const task = mod.uploadBytesResumable(r, blob, { contentType: meta.contentType || 'video/mp4' });
      const onAbort = () => task.cancel();
      signal.addEventListener('abort', onAbort);
      try {
        await new Promise<void>((resolve, reject) => {
          task.on(
            'state_changed',
            (s) => onProgress(s.totalBytes ? s.bytesTransferred / s.totalBytes : 0),
            (err) => reject((err as { code?: string }).code === 'storage/canceled' ? new UploadCanceledError() : err),
            () => resolve()
          );
        });
      } finally {
        signal.removeEventListener('abort', onAbort);
      }
      // 파일이 다 올라간 뒤 목록에 등록. 실패하면(같은 영상을 다른 가족이 먼저 등록 등) 올린 파일을 지운다.
      // 보안 규칙의 길이 제한에 맞춘다(제목 60자, 파일 이름 200자, 썸네일 15만 자)
      const data: Record<string, unknown> = {
        title: meta.title.slice(0, 60),
        fileName: meta.fileName.slice(0, 200),
        size: meta.size,
        contentType: meta.contentType || 'video/mp4',
        durationSec: meta.durationSec ?? null,
        thumb: meta.thumb && meta.thumb.length <= 140000 ? meta.thumb : null,
        type: meta.type ?? null,
        path,
        uploadedBy: uid,
        uploadedAt: Date.now()
      };
      if (meta.series) data.series = meta.series;
      try {
        await setDoc(doc(db, 'videos', meta.id), data);
      } catch (e) {
        await mod.deleteObject(r).catch(() => {});
        throw e;
      }
    },

    async url(v) {
      const hit = urls.get(v.path);
      if (hit) return hit;
      const { mod, storage } = await load();
      const u = await mod.getDownloadURL(mod.ref(storage, v.path));
      urls.set(v.path, u);
      return u;
    },

    async update(id, patch) {
      const data: Record<string, unknown> = { updatedAt: Date.now() };
      if (patch.title !== undefined) data.title = patch.title.slice(0, 60);
      if (patch.type !== undefined) data.type = patch.type;
      await updateDoc(doc(db, 'videos', id), data);
    },

    async remove(v) {
      const { mod, storage } = await load();
      try {
        await mod.deleteObject(mod.ref(storage, v.path));
      } catch (e) {
        if ((e as { code?: string }).code !== 'storage/object-not-found') throw e;
      }
      urls.delete(v.path);
      await deleteDoc(doc(db, 'videos', v.id));
    }
  };
}
