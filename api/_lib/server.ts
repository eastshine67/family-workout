/**
 * 알림 서버 공통: Firebase Admin(서비스 계정), 웹 푸시 키(VAPID), 보내기.
 * Vercel 환경 변수 FIREBASE_SERVICE_ACCOUNT = Firebase 콘솔에서 받은 서비스 계정 JSON 전체.
 */
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import webpush from 'web-push';

export function adminApp() {
  if (getApps().length) return getApps()[0];
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT 환경 변수가 없어요');
  return initializeApp({ credential: cert(JSON.parse(raw)) });
}

export function db(): Firestore {
  return getFirestore(adminApp());
}

export function adminAuth() {
  return getAuth(adminApp());
}

/** 웹 푸시 키: 처음 한 번 서버가 만들어 Firestore pushConfig/vapid 에 보관(가족 앱은 읽을 수 없음) */
export async function vapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const ref = db().doc('pushConfig/vapid');
  const snap = await ref.get();
  if (snap.exists) return snap.data() as { publicKey: string; privateKey: string };
  const keys = webpush.generateVAPIDKeys();
  try {
    await ref.create({ ...keys, createdAt: Date.now() });
    return keys;
  } catch {
    // 동시에 두 번 만들려 한 경우: 먼저 만든 키를 쓴다
    return (await ref.get()).data() as { publicKey: string; privateKey: string };
  }
}

export interface PushPayload {
  title: string;
  body: string;
  url: string;
  tag: string;
}

/** 한 사람의 모든 기기로 보내기. 사라진 구독(만료·알림 끔)은 지운다. 보낸 기기 수를 돌려준다 */
export async function sendTo(uid: string, payload: PushPayload, subsByUid?: Map<string, FirebaseFirestore.QueryDocumentSnapshot[]>): Promise<number> {
  const { publicKey, privateKey } = await vapidKeys();
  const subject = process.env.VAPID_SUBJECT || 'https://family-workout-nine.vercel.app';
  const docs = subsByUid?.get(uid) ?? (await db().collection('pushSubs').where('uid', '==', uid).get()).docs;
  let ok = 0;
  for (const d of docs) {
    const s = d.data() as { endpoint: string; keys: { p256dh: string; auth: string } };
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, JSON.stringify(payload), {
        TTL: 60 * 60,
        urgency: 'high',
        vapidDetails: { subject, publicKey, privateKey }
      });
      ok++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await d.ref.delete().catch(() => {});
      else console.warn('push failed', code, (e as Error).message);
    }
  }
  return ok;
}
