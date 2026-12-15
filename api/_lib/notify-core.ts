/**
 * 알림 판단 로직(순수 함수): 누구에게, 무엇을, 한 번만 보낼지 정한다.
 * Firestore·웹 푸시와 떨어뜨려 두어 자동 테스트로 확인한다.
 */
export type Kind = 'remind' | 'booking' | 'reaction' | 'comment';
export type Prefs = Record<Kind, boolean>;

export interface Person {
  uid: string;
  name: string;
  notify?: Partial<Prefs> | null;
}

export interface SessionDoc {
  id: string;
  uid: string;
  date: string;
  plannedTime?: string | null;
  title: string;
  status: string;
  createdAt?: number;
}

export interface ReactionDoc {
  id: string;
  sid: string;
  owner: string;
  uid: string;
  emoji: string;
  at: number;
}

export interface CommentDoc {
  id: string;
  sid: string;
  owner: string;
  uid: string;
  text: string;
  at: number;
}

export interface Outgoing {
  /** 한 번만 보내기 위한 표시(같은 표시가 이미 있으면 보내지 않음) */
  key: string;
  to: string;
  kind: Kind;
  title: string;
  body: string;
  url: string;
  tag: string;
}

export const REMIND_MIN = 30;
/** 저장된 리액션 이름 → 이모지(앱과 같은 다섯 가지) */
export const EMOJI: Record<string, string> = { like: '👍', heart: '❤️', fire: '🔥', clap: '👏', muscle: '💪' };
const KST = 9 * 60 * 60 * 1000;
const WEEK = ['일', '월', '화', '수', '목', '금', '토'];

/** 한국 시간 기준 'YYYY-MM-DD' */
export function kstDate(ms: number): string {
  return new Date(ms + KST).toISOString().slice(0, 10);
}

/** 한국 시간 날짜·시각 → 실제 시각(ms) */
export function kstToMs(date: string, time: string): number {
  return Date.parse(`${date}T${time}:00+09:00`);
}

/** '19:30' → '오후 7시 30분', '12:00' → '오후 12시' */
export function timeKo(t: string): string {
  const h = Number(t.slice(0, 2));
  const m = Number(t.slice(3, 5));
  const ap = h < 12 ? '오전' : '오후';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${ap} ${hh}시${m ? ` ${m}분` : ''}`;
}

/** '2026-12-16' → '12월 16일(수)' */
export function dateKo(d: string): string {
  const [y, m, day] = d.split('-').map(Number);
  const w = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
  return `${m}월 ${day}일(${WEEK[w]})`;
}

export function prefsOf(p: Person | undefined): Prefs {
  const n = p?.notify ?? {};
  return {
    remind: n.remind !== false,
    booking: n.booking !== false,
    reaction: n.reaction !== false,
    comment: n.comment !== false
  };
}

export interface PlanInput {
  now: number;
  /** 이 시각 이후에 생긴 예약·리액션·코멘트만 본다 */
  since: number;
  people: Person[];
  newSessions: SessionDoc[];
  reactions: ReactionDoc[];
  comments: CommentDoc[];
  /** 오늘·내일(한국 시간) 예약 */
  soonSessions: SessionDoc[];
  /** 리액션·코멘트가 달린 기록의 운동 이름 */
  titles: Map<string, string>;
  /** 이미 보낸 표시 */
  sent: Set<string>;
}

/** 이번에 살펴볼 표시 전부(보냈든 아니든)와 실제로 보낼 알림 */
export function plan(input: PlanInput): { keys: string[]; out: Outgoing[] } {
  const { now, since, people, sent } = input;
  const who = new Map(people.map((p) => [p.uid, p]));
  const keys: string[] = [];
  const out: Outgoing[] = [];
  const today = kstDate(now);
  const push = (key: string, to: string, kind: Kind, title: string, body: string, url: string, tag: string) => {
    if (!keys.includes(key)) keys.push(key);
    if (sent.has(key) || !who.has(to) || !prefsOf(who.get(to))[kind]) return;
    out.push({ key, to, kind, title, body, url, tag });
  };

  // 1) 가족 새 예약 → 예약한 사람을 뺀 가족 모두(지난 날짜에 남긴 기록은 예약이 아니므로 뺌)
  for (const s of input.newSessions) {
    if ((s.createdAt ?? 0) <= since || s.status !== 'planned' || s.date < today) continue;
    const name = who.get(s.uid)?.name ?? '가족';
    const when = `${dateKo(s.date)}${s.plannedTime ? ` ${timeKo(s.plannedTime)}` : ''}`;
    for (const p of people) {
      if (p.uid === s.uid) continue;
      push(`b_${s.id}`, p.uid, 'booking', `${name}님이 운동을 예약했어요`, `${when}, ${s.title}`, `/?tab=schedule&date=${s.date}`, `booking-${s.id}`);
    }
  }

  // 2) 내 기록에 리액션 → 기록 주인(내가 내 기록에 남긴 건 빼기). 이모지를 바꾸면 한 번 더
  for (const r of input.reactions) {
    if (r.at <= since || r.uid === r.owner) continue;
    const name = who.get(r.uid)?.name ?? '가족';
    const t = input.titles.get(r.sid) ?? '운동 기록';
    push(`r_${r.id}_${r.at}`, r.owner, 'reaction', `${name}님이 ${EMOJI[r.emoji] ?? r.emoji} 반응을 남겼어요`, `내 기록: ${t}`, '/?tab=team', `reaction-${r.sid}`);
  }

  // 3) 내 기록에 코멘트 → 기록 주인
  for (const c of input.comments) {
    if (c.at <= since || c.uid === c.owner) continue;
    const name = who.get(c.uid)?.name ?? '가족';
    const t = input.titles.get(c.sid) ?? '운동 기록';
    push(`c_${c.id}`, c.owner, 'comment', `${name}님이 코멘트를 남겼어요`, `${t}: ${c.text}`, '/?tab=team', `comment-${c.id}`);
  }

  // 4) 예약 30분 전 → 예약한 사람(시작 전 30분 안으로 들어오면 한 번). 시간을 바꾸면 새로 계산
  for (const s of input.soonSessions) {
    if (s.status !== 'planned' || !s.plannedTime) continue;
    const left = kstToMs(s.date, s.plannedTime) - now;
    if (left <= 0 || left > REMIND_MIN * 60 * 1000) continue;
    const min = Math.max(1, Math.round(left / 60000));
    push(
      `m_${s.id}_${s.date}_${s.plannedTime}`,
      s.uid,
      'remind',
      '곧 운동 시간이에요',
      `${timeKo(s.plannedTime)} ${s.title} 시작까지 ${min >= REMIND_MIN - 1 ? REMIND_MIN : min}분 남았어요`,
      '/?tab=home',
      `remind-${s.id}`
    );
  }
  return { keys, out };
}
