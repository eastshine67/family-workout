import { useMemo, useState } from 'react';
import { IconChevron } from '../components/Icons';
import { Dot } from '../components/ui';
import { addDays, dayNum, shortKo, todayStr, weekDays, weekStart, weekdayKo } from '../lib/date';
import { useMembers, useSessionsFrom, useStore } from '../lib/store/context';
import type { Session } from '../lib/types';

export function Family({ onOpenSettings }: { onOpenSettings: () => void }) {
  const store = useStore();
  const members = useMembers();
  const today = todayStr();
  const [ws, setWs] = useState(weekStart(today));
  const sessions = useSessionsFrom(ws);
  const days = weekDays(ws);
  const weekEnd = days[6];

  const ordered = useMemo(() => {
    const me = members.find((m) => m.uid === store.me.uid);
    return [...(me ? [me] : []), ...members.filter((m) => m.uid !== store.me.uid)];
  }, [members, store.me.uid]);

  const grid = useMemo(() => {
    const m = new Map<string, Session[]>();
    for (const s of sessions) {
      if (s.date > weekEnd) continue;
      const k = `${s.uid}|${s.date}`;
      const arr = m.get(k) ?? [];
      arr.push(s);
      m.set(k, arr);
    }
    return m;
  }, [sessions, weekEnd]);

  const totals = (uid: string) => {
    let count = 0;
    let minutes = 0;
    for (const d of days) {
      for (const s of grid.get(`${uid}|${d}`) ?? []) {
        if (s.status === 'done') {
          count++;
          minutes += s.durationMin ?? 0;
        }
      }
    }
    return { count, minutes };
  };

  const isThisWeek = ws === weekStart(today);
  const todayList = ordered.map((m) => ({ m, items: (grid.get(`${m.uid}|${today}`) ?? []).sort((a, b) => a.createdAt - b.createdAt) }));
  const soloLocal = store.mode === 'local' && ordered.length <= 1;
  const demo = store.mode === 'local' && ordered.length > 1;

  return (
    <div className="screen family">
      <header className="screen-head">
        <h1>가족 현황</h1>
        <div className="week-nav">
          <button className="icon-btn" aria-label="이전 주" onClick={() => setWs(addDays(ws, -7))}>
            <IconChevron dir="left" />
          </button>
          <span>
            {isThisWeek ? '이번 주' : `${shortKo(ws)} – ${shortKo(weekEnd)}`}
          </span>
          <button className="icon-btn" aria-label="다음 주" disabled={isThisWeek} onClick={() => setWs(addDays(ws, 7))}>
            <IconChevron />
          </button>
        </div>
      </header>

      {demo && <p className="demo-note">미리보기용 예시 가족이에요. 실제 앱에서는 가족 계정으로 바뀝니다.</p>}

      <div className="board" role="table" aria-label="가족별 이번 주 운동">
        <div className="board-row board-headrow" role="row">
          <span className="board-name" role="columnheader">
            가족
          </span>
          {days.map((d) => (
            <span key={d} role="columnheader" className={`board-day ${d === today ? 'is-today' : ''}`}>
              <span className="wd">{weekdayKo(d)}</span>
              <span className="dn">{dayNum(d)}</span>
            </span>
          ))}
          <span className="board-total" role="columnheader">
            회
          </span>
        </div>
        {ordered.map((m) => {
          const t = totals(m.uid);
          return (
            <div key={m.uid} className="board-row" role="row">
              <span className="board-name" role="rowheader">
                <Dot color={m.color} />
                <span className="nm">{m.name}</span>
              </span>
              {days.map((d) => {
                const items = grid.get(`${m.uid}|${d}`) ?? [];
                const done = items.filter((s) => s.status === 'done').length;
                const planned = items.some((s) => s.status === 'planned');
                const label = done ? `${done}회 완료` : planned ? '계획' : d > today ? '' : '쉼';
                return (
                  <span
                    key={d}
                    role="cell"
                    aria-label={`${m.name} ${shortKo(d)} ${label}`}
                    className={`cell ${done ? 'done' : planned ? 'plan' : ''} ${d === today ? 'is-today' : ''} ${d > today ? 'future' : ''}`}
                    style={done ? { background: m.color } : planned ? { borderColor: m.color } : undefined}
                  >
                    {done > 1 ? done : ''}
                  </span>
                );
              })}
              <span className="board-total num" role="cell">
                {t.count}
              </span>
            </div>
          );
        })}
      </div>
      <p className="board-legend">
        <span className="lg done" /> 운동함 <span className="lg plan" /> 계획만 있음
      </p>

      {isThisWeek && (
        <section className="today-feed" aria-label="오늘 가족 운동">
          <h2>오늘</h2>
          <ul>
            {todayList.map(({ m, items }) => (
              <li key={m.uid}>
                <span className="feed-who">
                  <Dot color={m.color} size={12} />
                  {m.name}
                </span>
                <span className="feed-what">
                  {items.length === 0
                    ? '아직 계획 없음'
                    : items.map((s) => (
                        <span key={s.id} className={`feed-item ${s.status}`}>
                          {s.status === 'done' ? '✓ ' : ''}
                          {s.title}
                          {s.plannedTime && s.status !== 'done' ? ` ${s.plannedTime}` : ''}
                        </span>
                      ))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {soloLocal && (
        <div className="callout">
          <p>지금은 이 기기에만 저장하는 모드예요. 가족 기록을 함께 보려면 가족 공유(Firebase)를 연결하세요.</p>
          <button className="btn block" onClick={onOpenSettings}>
            연결 방법 보기
          </button>
        </div>
      )}
    </div>
  );
}
