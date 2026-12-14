import { initializeApp, type FirebaseApp } from 'firebase/app';
import {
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
import type { Member, NewSession, Session } from '../types';
import type { DataStore } from './types';

interface Cloud {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

let cached: Cloud | null = null;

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

export type ProfileState = { kind: 'loading' } | { kind: 'missing' } | { kind: 'denied' } | { kind: 'ok'; member: Member };

export function watchProfile(cloud: Cloud, uid: string, cb: (p: ProfileState) => void) {
  return onSnapshot(
    doc(cloud.db, 'users', uid),
    (snap) => {
      if (!snap.exists()) return cb({ kind: 'missing' });
      const d = snap.data() as Partial<Member>;
      cb({ kind: 'ok', member: { uid, name: d.name ?? '이름 없음', color: d.color ?? '#2A9D8F', weeklyGoal: d.weeklyGoal } });
    },
    (err) => {
      if ((err as { code?: string }).code === 'permission-denied') cb({ kind: 'denied' });
      else cb({ kind: 'missing' });
    }
  );
}

export async function saveCloudProfile(cloud: Cloud, uid: string, name: string, color: string, weeklyGoal?: number) {
  const data: Record<string, unknown> = { name, color, updatedAt: Date.now() };
  if (typeof weeklyGoal === 'number') data.weeklyGoal = weeklyGoal;
  await setDoc(doc(cloud.db, 'users', uid), data, { merge: true });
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

export function createCloudStore(cloud: Cloud, user: User, me: Member): DataStore {
  const col = collection(cloud.db, 'sessions');
  return {
    mode: 'cloud',
    me,
    email: user.email,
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
          snap.docs.map((d) => {
            const x = d.data() as Partial<Member>;
            return { uid: d.id, name: x.name ?? '가족', color: x.color ?? '#2A9D8F', weeklyGoal: x.weeklyGoal };
          })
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
    async saveProfile(name, color, weeklyGoal) {
      await saveCloudProfile(cloud, user.uid, name, color, weeklyGoal);
      me.name = name;
      me.color = color;
      if (typeof weeklyGoal === 'number') me.weeklyGoal = weeklyGoal;
    },
    async signOut() {
      await fbSignOut(cloud.auth);
    }
  };
}

export async function cloudSignOut(cloud: Cloud) {
  await fbSignOut(cloud.auth);
}

export type { Cloud };
