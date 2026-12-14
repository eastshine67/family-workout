// 완료한 운동 기록에 보내는 리액션(한 사람당 하나)과 코멘트
import { useEffect, useMemo, useState } from 'react';
import type { Session } from './types';

export type ReactionKey = 'like' | 'heart' | 'fire' | 'clap' | 'muscle';

export const REACTIONS: { key: ReactionKey; emoji: string; label: string }[] = [
  { key: 'like', emoji: '👍', label: '따봉' },
  { key: 'heart', emoji: '❤️', label: '하트' },
  { key: 'fire', emoji: '🔥', label: '불꽃' },
  { key: 'clap', emoji: '👏', label: '박수' },
  { key: 'muscle', emoji: '💪', label: '근육' }
];

export const EMOJI: Record<ReactionKey, string> = Object.fromEntries(REACTIONS.map((r) => [r.key, r.emoji])) as Record<ReactionKey, string>;

export const COMMENT_MAX = 200;
/** 최근 이 기간의 리액션·코멘트만 불러온다 */
export const SOCIAL_DAYS = 45;

export interface Reaction {
  /** `${sid}_${uid}`: 기록 하나에 한 사람당 하나 */
  id: string;
  sid: string;
  /** 기록 주인 */
  owner: string;
  uid: string;
  emoji: ReactionKey;
  at: number;
}

export interface Comment {
  id: string;
  sid: string;
  owner: string;
  uid: string;
  text: string;
  at: number;
}

export interface SocialData {
  reactions: Reaction[];
  comments: Comment[];
}

export interface SocialService {
  subscribe(cb: (d: SocialData) => void): () => void;
  /** emoji가 null이면 내 리액션 취소 */
  react(s: Session, emoji: ReactionKey | null): Promise<void>;
  comment(s: Session, text: string): Promise<void>;
  removeComment(c: Comment): Promise<void>;
}

export const reactionId = (sid: string, uid: string) => `${sid}_${uid}`;

export function canReact(s: Session, me: string) {
  return s.status === 'done' && s.uid !== me;
}

export function canDeleteComment(c: Comment, me: string) {
  return c.uid === me || c.owner === me;
}

// ---------- 읽음 표시(이 기기에 저장) ----------

const seenKey = (uid: string) => `fw.social.seen.${uid}`;

export function getSeen(uid: string): number {
  try {
    return Number(localStorage.getItem(seenKey(uid)) ?? 0) || 0;
  } catch {
    return 0;
  }
}

const seenSubs = new Set<() => void>();

export function markSeen(uid: string, at = Date.now()) {
  try {
    if (at <= getSeen(uid)) return;
    localStorage.setItem(seenKey(uid), String(at));
  } catch {
    /* noop */
  }
  seenSubs.forEach((f) => f());
}

export function useSeen(uid: string): number {
  const [v, setV] = useState(() => getSeen(uid));
  useEffect(() => {
    const f = () => setV(getSeen(uid));
    seenSubs.add(f);
    f();
    return () => {
      seenSubs.delete(f);
    };
  }, [uid]);
  return v;
}

/** 내 기록에 다른 가족이 남긴 리액션·코멘트 중 아직 안 본 것(최신순) */
export type Activity =
  | { kind: 'reaction'; at: number; uid: string; sid: string; emoji: ReactionKey }
  | { kind: 'comment'; at: number; uid: string; sid: string; text: string };

export function useActivity(data: SocialData, me: string): { all: Activity[]; unread: Activity[] } {
  const seen = useSeen(me);
  return useMemo(() => {
    const all: Activity[] = [
      ...data.reactions
        .filter((r) => r.owner === me && r.uid !== me)
        .map((r) => ({ kind: 'reaction' as const, at: r.at, uid: r.uid, sid: r.sid, emoji: r.emoji })),
      ...data.comments
        .filter((c) => c.owner === me && c.uid !== me)
        .map((c) => ({ kind: 'comment' as const, at: c.at, uid: c.uid, sid: c.sid, text: c.text }))
    ].sort((a, b) => b.at - a.at);
    return { all, unread: all.filter((a) => a.at > seen) };
  }, [data, me, seen]);
}

/** "방금", "5분 전", "3시간 전", "어제", "12월 3일" */
export function timeAgo(at: number, now = Date.now()): string {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 60) return '방금';
  if (s < 3600) return `${Math.floor(s / 60)}분 전`;
  if (s < 86400) return `${Math.floor(s / 3600)}시간 전`;
  const d = new Date(at);
  const y = new Date(now);
  y.setDate(y.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return '어제';
  return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}
