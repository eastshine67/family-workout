import { useMemo } from 'react';
import { useMembers, useSessionsFrom, useStore } from './store/context';
import type { Member, Session } from './types';
import { avatarSrc } from './characters';

/** 같은 시간에 예약한 다른 가족 한 명 */
export interface FamilyBooking {
  uid: string;
  name: string;
  color: string;
  photo?: string | null;
  title: string;
  session: Session;
}

/** 'HH:mm' → 그 시간대 키 'HH:00' */
export const hourKey = (t: string | null | undefined) => (t ? `${t.slice(0, 2)}:00` : '');

/**
 * 그날 다른 가족의 예약을 시간대별로 모은다.
 * 가족 기록은 서버에서 실시간 구독(onSnapshot)으로 들어오므로, 누가 예약하면 화면이 바로 바뀐다.
 * 건너뛴 예약은 뺀다. excludeId = 지금 고치는 내 예약.
 */
export function useFamilyBookings(date: string, excludeId?: string): Map<string, FamilyBooking[]> {
  const store = useStore();
  const members = useMembers();
  const sessions = useSessionsFrom(date);
  return useMemo(() => byHour(sessions, members, store.me.uid, date, excludeId), [sessions, members, store.me.uid, date, excludeId]);
}

export function byHour(sessions: Session[], members: Member[], myUid: string, date: string, excludeId?: string) {
  const m = new Map<string, FamilyBooking[]>();
  const who = new Map(members.map((x) => [x.uid, x]));
  for (const s of sessions) {
    if (s.date !== date || s.uid === myUid || s.id === excludeId || s.status === 'skipped' || !s.plannedTime) continue;
    const p = who.get(s.uid);
    if (!p) continue;
    const k = hourKey(s.plannedTime);
    const arr = m.get(k) ?? [];
    arr.push({ uid: s.uid, name: p.name, color: p.color, photo: avatarSrc(p), title: s.title, session: s });
    m.set(k, arr);
  }
  return m;
}

/** "엄마님(Romans), 아빠님(걷기)" */
export function whoText(list: FamilyBooking[]): string {
  return list.map((b) => `${b.name}님(${b.title})`).join(', ');
}
