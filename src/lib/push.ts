/**
 * 알림(웹 푸시) 켜기·끄기·테스트.
 * iPhone은 홈 화면에 추가한 앱에서, 버튼을 누른 그 순간에만 허용 창을 띄울 수 있다(iOS 16.4 이상).
 */
import { deleteDoc, doc, setDoc } from 'firebase/firestore';
import { currentCloud } from './store/cloud';

export type PushSupport = 'ok' | 'not-standalone' | 'unsupported';

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

export function pushSupport(): PushSupport {
  if (isIOS() && !standalone()) return 'not-standalone';
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
  return 'ok';
}

export function permission(): NotificationPermission | 'unsupported' {
  return 'Notification' in window ? Notification.permission : 'unsupported';
}

async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

/** 이 기기에 알림 구독이 있는지 */
export async function isSubscribed(): Promise<boolean> {
  const reg = await registration();
  return !!(await reg?.pushManager.getSubscription());
}

function b64ToBytes(b64: string): Uint8Array {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function subId(uid: string, endpoint: string): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint));
  const hex = [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${uid}_${hex.slice(0, 24)}`;
}

export type EnableResult = 'ok' | 'denied' | 'no-server' | 'failed';

/** 반드시 버튼 누름 안에서 부를 것(첫 줄에서 허용 창을 띄움) */
export async function enablePush(uid: string): Promise<EnableResult> {
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return 'denied';
  const cloud = currentCloud();
  if (!cloud) return 'no-server';
  try {
    const reg = (await registration()) ?? (await navigator.serviceWorker.ready);
    const res = await fetch('/api/push-key');
    if (!res.ok) return 'no-server';
    const { publicKey } = (await res.json()) as { publicKey: string };
    const sub = (await reg.pushManager.getSubscription()) ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) as BufferSource }));
    const j = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
    await setDoc(doc(cloud.db, 'pushSubs', await subId(uid, j.endpoint)), {
      uid,
      endpoint: j.endpoint,
      keys: { p256dh: j.keys.p256dh, auth: j.keys.auth },
      ua: navigator.userAgent.slice(0, 200),
      at: Date.now()
    });
    return 'ok';
  } catch (e) {
    console.warn(e);
    return 'failed';
  }
}

/** 이 기기 알림 끄기(다른 기기는 그대로) */
export async function disablePush(uid: string): Promise<void> {
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  if (!sub) return;
  const cloud = currentCloud();
  if (cloud) await deleteDoc(doc(cloud.db, 'pushSubs', await subId(uid, sub.endpoint))).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}

/** 내 기기로 테스트 알림. 보낸 기기 수 */
export async function sendTestPush(): Promise<number> {
  const cloud = currentCloud();
  const token = await cloud?.auth.currentUser?.getIdToken();
  if (!token) throw new Error('로그인이 필요해요');
  const res = await fetch('/api/push-test', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(String(res.status));
  return ((await res.json()) as { sent: number }).sent;
}
