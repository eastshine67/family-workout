import { addDays, todayStr, weekStart, weekDays } from './date';
import type { Session } from './types';

export function doneDates(sessions: Session[]): Set<string> {
  return new Set(sessions.filter((s) => s.status === 'done').map((s) => s.date));
}

/** 오늘(또는 오늘 미완료면 어제)부터 거슬러 올라간 연속 운동 일수 */
export function currentStreak(sessions: Session[], today = todayStr()): number {
  const days = doneDates(sessions);
  let cursor = days.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (days.has(cursor)) {
    n++;
    cursor = addDays(cursor, -1);
  }
  return n;
}

export function bestStreak(sessions: Session[]): number {
  const sorted = [...doneDates(sessions)].sort();
  let best = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of sorted) {
    run = prev && addDays(prev, 1) === d ? run + 1 : 1;
    best = Math.max(best, run);
    prev = d;
  }
  return best;
}

export interface WeekSummary {
  start: string;
  count: number;
  minutes: number;
  activeDays: number;
}

export function weekSummary(sessions: Session[], start: string): WeekSummary {
  const days = new Set(weekDays(start));
  const done = sessions.filter((s) => s.status === 'done' && days.has(s.date));
  return {
    start,
    count: done.length,
    minutes: done.reduce((a, s) => a + (s.durationMin ?? 0), 0),
    activeDays: new Set(done.map((s) => s.date)).size
  };
}

/** 최근 n주 요약(오래된 주 → 이번 주) */
export function recentWeeks(sessions: Session[], n: number, today = todayStr()): WeekSummary[] {
  const thisWeek = weekStart(today);
  return Array.from({ length: n }, (_, i) => weekSummary(sessions, addDays(thisWeek, -7 * (n - 1 - i))));
}
