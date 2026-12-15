import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  getAuth,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut as fbSignOut,
  sendPasswordResetEmail,
  type Auth,
  type User
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  initializeFirestore,
  onSnapshot,
  persistentLocalCache,
  persistentSingleTabManager,
  query,
  setDoc,
  updateDoc,
  where,
  type Firestore
} from 'firebase/firestore';
import type { FirebaseWebConfig } from '../config';
import { DEFAULT_WEEKLY_GOAL, autoColor, withFamilyColors, type Member, type NewSession, type ProfilePatch, type Session } from '../types';
import { createFirebaseVideos } from '../videos/remote-firebase';
import { createCloudSocial } from './social-cloud';
import type { RemoteVideoService } from '../videos/remote';
import type { DataStore } from './types';

export interface Cloud {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

let cached: Cloud | null = null;

/** 이미 연결된 Firebase(알림 켜기·테스트 알림에서 씀). 연결 전이면 null */
export function currentCloud(): Cloud | null {
  return cached;
}

export function initCloud(config: FirebaseWebConfig): Cloud {
  if (cached) return cached;
  const app = initializeApp(config);
  const auth = getAuth(app);
  let db: Firestore;
  try {
    // 오프라인(헬스장 등)에서도 기록이 저장되고, 연결되면 자동 동기화
    db = initializeFirestore(app, {
      localCache: persistentLocalCache({ tabManager: persistentSingleTabManager(undefined) })
    });
  } catch {
    db = initializeFirestore(app, {});
  }
  cached = { app, auth, db };
  return cached;
}

export function watchAuth(cloud: Cloud, cb: (u: User | null) => void) {
  return onAuthStateChanged(cloud.auth, cb);
}

export async function login(cloud: Cloud, email: string, password: string) {
  await signInWithEmailAndPassword(cloud.auth, email.trim(), password);
}

export async function resetPassword(cloud: Cloud, email: string) {
  await sendPasswordResetEmail(cloud.auth, email.trim());
}

/** 초대 코드 표준화: 공백 제거, 대문자 */
export function normalizeCode(code: string): string {
  return code.replace(/\s+/g, '').toUpperCase();
}

export class InviteCodeError extends Error {}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'timeout' })), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}

/**
 * 가족 등록: members/{uid} 문서를 만든다.
 * 초대 코드가 맞는지는 Firestore 보안 규칙이 families/{코드} 문서가 있는지로 판단한다.
 */
export async function joinFamily(cloud: Cloud, uid: string, code: string) {
  const c = normalizeCode(code);
  if (!/^[A-Z0-9]{6,20}$/.test(c)) throw new InviteCodeError('format');
  try {
    await withTimeout(setDoc(doc(cloud.db, 'members', uid), { code: c, joinedAt: Date.now() }), 15000);
  } catch (e) {
    if ((e as { code?: string }).code === 'permission-denied') throw new InviteCodeError('denied');
    throw e;
  }
}

export interface SignUpInput {
  email: string;
  password: string;
  code: string;
  name: string;
  photo: string | null;
  character: string | null;
}

/** 가입 = 계정 생성 → 가족 등록(초대 코드) → 프로필 저장. 코드가 틀리면 방금 만든 계정을 지운다. */
export async function signUp(cloud: Cloud, input: SignUpInput) {
  const code = normalizeCode(input.code);
  if (!/^[A-Z0-9]{6,20}$/.test(code)) throw new InviteCodeError('format');
  const cred = await createUserWithEmailAndPassword(cloud.auth, input.email.trim(), input.password);
  try {
    await joinFamily(cloud, cred.user.uid, code);
  } catch (e) {
    await deleteUser(cred.user).catch(() => {});
    throw e;
  }
  await saveCloudProfile(cloud, cred.user.uid, {
    name: input.name,
    photo: input.photo,
    character: input.character,
    weeklyGoal: DEFAULT_WEEKLY_GOAL
  });
}

export type ProfileState = { kind: 'loading' } | { kind: 'missing' } | { kind: 'denied' } | { kind: 'ok'; member: Member };

export function watchProfile(cloud: Cloud, uid: string, cb: (p: ProfileState) => void) {
  return onSnapshot(
    doc(cloud.db, 'users', uid),
    (snap) => {
      if (!snap.exists()) return cb({ kind: 'missing' });
      const d = snap.data() as Partial<Member>;
      cb({
        kind: 'ok',
        member: { uid, name: d.name ?? '이름 없음', color: d.color ?? autoColor(uid), photo: d.photo ?? null, character: d.character ?? null, notify: d.notify ?? null, weeklyGoal: d.weeklyGoal }
      });
    },
    (err) => {
      if ((err as { code?: string }).code === 'permission-denied') cb({ kind: 'denied' });
      else cb({ kind: 'missing' });
    }
  );
}

export async function saveCloudProfile(cloud: Cloud, uid: string, patch: ProfilePatch) {
  const data: Record<string, unknown> = { color: autoColor(uid), updatedAt: Date.now() };
  if (patch.name !== undefined) data.name = patch.name;
  if (patch.photo !== undefined) data.photo = patch.photo;
  if (patch.character !== undefined) data.character = patch.character;
  if (patch.notify !== undefined) data.notify = patch.notify;
  if (typeof patch.weeklyGoal === 'number') data.weeklyGoal = patch.weeklyGoal;
  await withTimeout(setDoc(doc(cloud.db, 'users', uid), data, { merge: true }), 15000);
}

function toSession(id: string, d: Record<string, unknown>): Session {
  return {
    id,
    uid: String(d.uid ?? ''),
    date: String(d.date ?? ''),
    title: String(d.title ?? ''),
    videoId: (d.videoId as string | null) ?? null,
    type: (d.type as Session['type']) ?? null,
    plannedTime: (d.plannedTime as string | null) ?? null,
    status: (d.status as Session['status']) ?? 'planned',
    durationMin: (d.durationMin as number | null) ?? null,
    note: (d.note as string) ?? '',
    createdAt: Number(d.createdAt ?? 0),
    completedAt: (d.completedAt as number | null) ?? null
  };
}

/** undefined 필드는 Firestore가 거부하므로 제거 */
function clean<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

/** 가족 서버 영상 서비스. Firebase 설정에 storageBucket이 없으면 만들지 않는다(영상은 기기 저장만). */
export function createCloudVideos(cloud: Cloud, uid: string): RemoteVideoService | undefined {
  if (!cloud.app.options.storageBucket) return undefined;
  return createFirebaseVideos(cloud.app, cloud.db, uid);
}

export function createCloudStore(cloud: Cloud, user: User, me: Member, videos?: RemoteVideoService): DataStore {
  const col = collection(cloud.db, 'sessions');
  return {
    mode: 'cloud',
    me,
    email: user.email,
    videos,
    social: createCloudSocial(cloud.db, user.uid),
    subscribeMine(cb) {
      // 단일 필드 조건만 사용 → 복합 색인 설정 불필요
      return onSnapshot(query(col, where('uid', '==', user.uid)), (snap) =>
        cb(snap.docs.map((d) => toSession(d.id, d.data())))
      , (e) => console.warn('mine', e));
    },
    subscribeFrom(fromDate, cb) {
      return onSnapshot(query(col, where('date', '>=', fromDate)), (snap) =>
        cb(snap.docs.map((d) => toSession(d.id, d.data())))
      , (e) => console.warn('range', e));
    },
    subscribeMembers(cb) {
      return onSnapshot(collection(cloud.db, 'users'), (snap) =>
        cb(
          withFamilyColors(
            snap.docs.map((d) => {
              const x = d.data() as Partial<Member>;
              return { uid: d.id, name: x.name ?? '가족', color: autoColor(d.id), photo: x.photo ?? null, character: x.character ?? null, weeklyGoal: x.weeklyGoal };
            })
          )
        )
      , (e) => console.warn('members', e));
    },
    async add(s: NewSession) {
      // 오프라인이면 로컬 캐시에 먼저 쓰고 나중에 동기화(await 하지 않음)
      void addDoc(col, clean({ ...s, uid: user.uid, createdAt: Date.now() })).catch((e) => console.warn(e));
    },
    async update(id, patch) {
      void updateDoc(doc(cloud.db, 'sessions', id), clean(patch)).catch((e) => console.warn(e));
    },
    async remove(id) {
      void deleteDoc(doc(cloud.db, 'sessions', id)).catch((e) => console.warn(e));
    },
    async saveProfile(patch) {
      await saveCloudProfile(cloud, user.uid, patch);
      if (patch.name !== undefined) me.name = patch.name;
      if (patch.photo !== undefined) me.photo = patch.photo;
      if (patch.character !== undefined) me.character = patch.character;
      if (patch.notify !== undefined) me.notify = patch.notify;
      if (typeof patch.weeklyGoal === 'number') me.weeklyGoal = patch.weeklyGoal;
    },
    async getInviteCode() {
      try {
        const snap = await getDoc(doc(cloud.db, 'members', user.uid));
        return (snap.data()?.code as string | undefined) ?? null;
      } catch {
        return null;
      }
    },
    async signOut() {
      await fbSignOut(cloud.auth);
    }
  };
}

export async function cloudSignOut(cloud: Cloud) {
  await fbSignOut(cloud.auth);
}

