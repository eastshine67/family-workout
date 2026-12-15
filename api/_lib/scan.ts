/** 2분마다 실행: 새 예약·리액션·코멘트·30분 전 예약을 찾아 알림을 보낸다 */
import { db, sendTo } from './server.js';
import { kstDate, plan, type CommentDoc, type Person, type ReactionDoc, type SessionDoc } from './notify-core.js';

const OVERLAP = 3 * 60 * 1000; // 기기 시계 차이·늦게 도착한 기록을 위해 3분 겹쳐 본다
const MAX_BACK = 30 * 60 * 1000; // 서버가 오래 멈췄다 켜져도 최근 30분 것만
const KEEP_SENT = 3 * 24 * 60 * 60 * 1000;

export async function runScan(now = Date.now()) {
  const store = db();
  const stateRef = store.doc('pushState/scan');
  const state = await stateRef.get();
  const lastAt = Number(state.data()?.lastAt ?? 0);
  const since = Math.max(lastAt || now - 5 * 60 * 1000, now - MAX_BACK);
  const from = since - OVERLAP;
  const today = kstDate(now);
  const tomorrow = kstDate(now + 24 * 60 * 60 * 1000);

  const [ns, rs, cs, soon] = await Promise.all([
    store.collection('sessions').where('createdAt', '>', from).get(),
    store.collection('reactions').where('at', '>', from).get(),
    store.collection('comments').where('at', '>', from).get(),
    store.collection('sessions').where('date', 'in', [today, tomorrow]).get()
  ]);
  const asSession = (d: FirebaseFirestore.QueryDocumentSnapshot): SessionDoc => ({ id: d.id, ...(d.data() as Omit<SessionDoc, 'id'>) });
  const newSessions = ns.docs.map(asSession);
  const reactions = rs.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ReactionDoc, 'id'>) }));
  const comments = cs.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<CommentDoc, 'id'>) }));
  const soonSessions = soon.docs.map(asSession);

  let sent = 0;
  let planned = 0;
  if (newSessions.length || reactions.length || comments.length || soonSessions.length) {
    const users = await store.collection('users').get();
    const people: Person[] = users.docs.map((d) => ({ uid: d.id, name: String(d.data().name ?? '가족'), notify: d.data().notify ?? null }));
    // 리액션·코멘트가 달린 기록의 운동 이름
    const sids = [...new Set([...reactions, ...comments].map((x) => x.sid))];
    const titles = new Map<string, string>();
    if (sids.length) {
      const snaps = await store.getAll(...sids.map((id) => store.doc(`sessions/${id}`)));
      for (const s of snaps) if (s.exists) titles.set(s.id, String(s.data()?.title ?? '운동 기록'));
    }
    // 1차: 이미 보낸 표시 없이 계산해 후보 표시를 얻고, 그 표시들만 읽어 확인
    const first = plan({ now, since, people, newSessions, reactions, comments, soonSessions, titles, sent: new Set() });
    const sentSet = new Set<string>();
    if (first.keys.length) {
      const marks = await store.getAll(...first.keys.map((k) => store.doc(`pushSent/${k}`)));
      for (const m of marks) if (m.exists) sentSet.add(m.id);
    }
    const { keys, out } = plan({ now, since, people, newSessions, reactions, comments, soonSessions, titles, sent: sentSet });
    planned = out.length;
    if (out.length) {
      const subs = await store.collection('pushSubs').get();
      const byUid = new Map<string, FirebaseFirestore.QueryDocumentSnapshot[]>();
      for (const d of subs.docs) {
        const u = String(d.data().uid);
        byUid.set(u, [...(byUid.get(u) ?? []), d]);
      }
      for (const o of out) sent += await sendTo(o.to, { title: o.title, body: o.body, url: o.url, tag: o.tag }, byUid);
    }
    // 이번에 살펴본 표시는 모두 '보냄'으로(받을 기기가 없어도 다시 보내지 않게)
    const fresh = keys.filter((k) => !sentSet.has(k));
    for (let i = 0; i < fresh.length; i += 400) {
      const batch = store.batch();
      for (const k of fresh.slice(i, i + 400)) batch.set(store.doc(`pushSent/${k}`), { at: now });
      await batch.commit();
    }
  }
  await stateRef.set({ lastAt: now }, { merge: true });

  // 오래된 '보냄' 표시 정리
  const old = await store.collection('pushSent').where('at', '<', now - KEEP_SENT).limit(100).get();
  if (!old.empty) {
    const batch = store.batch();
    old.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  }
  return { planned, sent, checked: { sessions: newSessions.length, reactions: reactions.length, comments: comments.length, soon: soonSessions.length } };
}
