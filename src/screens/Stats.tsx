import { useMemo, useState } from 'react';
import { IconChevron } from '../components/Icons';
import { TypeBadge } from '../components/ui';
import { addDays, longKo, parseDateStr, shortKo, toDateStr, todayStr, weekStart } from '../lib/date';
import { bestStreak, currentStreak, recentWeeks, weekSummary } from '../lib/stats';
import { useMySessions, useStore, useMyColor } from '../lib/store/context';
import { DEFAULT_WEEKLY_GOAL, TYPE_META, WORKOUT_TYPES, textFill, type Session, type WorkoutType } from '../lib/types';

export function Stats() {
  const store = useStore();
  const myColor = useMyColor();
  const mine = useMySessions();
  const today = todayStr();
  const color = myColor;
  const goal = store.me.weeklyGoal ?? DEFAULT_WEEKLY_GOAL;

  const streak = currentStreak(mine, today);
  const best = bestStreak(mine);
  const week = weekSummary(mine, weekStart(today));
  const weeks = recentWeeks(mine, 12, today);
  const maxCount = Math.max(goal + 1, ...weeks.map((w) => w.count));
  const doneList = useMemo(() => mine.filter((s) => s.status === 'done'), [mine]);

  const monthPrefix = today.slice(0, 7);
  const monthDone = doneList.filter((s) => s.date.startsWith(monthPrefix));
  const typeCounts = WORKOUT_TYPES.map((t) => ({ t, n: monthDone.filter((s) => s.type === t).length })).filter((x) => x.n > 0);
  const untyped = monthDone.filter((s) => !s.type).length;

  const recent = doneList
    .slice()
    .sort((a, b) => (a.date === b.date ? (b.completedAt ?? 0) - (a.completedAt ?? 0) : b.date.localeCompare(a.date)))
    .slice(0, 12);

  return (
    <div className="screen stats" style={{ ['--member' as string]: color }}>
      <section className="intro-card" aria-label="내 운동 기록">
        <p className="eyebrow">MY RECORDS</p>
        <h1>내 운동 기록</h1>
        <p className="intro-sub">연속 기록, 이번 주 운동량, 유형별 비율과 지난 기록을 확인합니다.</p>
      </section>

      <section className="streak">
        <div className="streak-main">
          <span className="big num">{streak}</span>
          <span className="unit">일 연속</span>
        </div>
        <p className="streak-sub">
          {streak === 0 ? '오늘 운동하면 연속 기록이 시작돼요' : doneList.some((s) => s.date === today) ? '오늘도 해냈어요' : '오늘 하면 이어져요'}
          <span className="best">최고 {best}일</span>
        </p>
      </section>

      <section className="week-figures" aria-label="이번 주">
        <div>
          <span className="num mid">
            {week.count}
            <small>/{goal}</small>
          </span>
          <span className="lbl">이번 주 횟수</span>
        </div>
        <div>
          <span className="num mid">{week.minutes}</span>
          <span className="lbl">이번 주 분</span>
        </div>
        <div>
          <span className="num mid">{new Set(monthDone.map((s) => s.date)).size}</span>
          <span className="lbl">이번 달 운동일</span>
        </div>
      </section>

      <section className="card type-mix" aria-label="이번 달 운동 유형">
        <div className="card-head">
          <h2>이번 달 운동 유형</h2>
          <span className="hint">{monthDone.length}회</span>
        </div>
        {monthDone.length === 0 ? (
          <p className="hint">이번 달 완료한 운동이 쌓이면 유형별 비율이 보여요.</p>
        ) : (
          <>
            <div className="mix-bar" role="img" aria-label={typeCounts.map((x) => `${TYPE_META[x.t].label} ${x.n}회`).join(', ')}>
              {typeCounts.map(({ t, n }) => (
                <span key={t} style={{ flex: n, background: TYPE_META[t].color }} />
              ))}
              {untyped > 0 && <span style={{ flex: untyped }} className="mix-none" />}
            </div>
            <ul className="mix-legend">
              {typeCounts.map(({ t, n }) => (
                <li key={t}>
                  <span className="type-dot" style={{ ['--type' as string]: TYPE_META[t].color }} />
                  {TYPE_META[t].label}
                  <span className="num">{n}</span>
                </li>
              ))}
              {untyped > 0 && (
                <li>
                  <span className="type-dot none" />
                  미지정
                  <span className="num">{untyped}</span>
                </li>
              )}
            </ul>
          </>
        )}
      </section>

      <section className="chart" aria-label="최근 12주 주간 운동 횟수">
        <div className="card-head">
          <h2>최근 12주</h2>
          <span className="hint">점선은 주간 목표 {goal}회</span>
        </div>
        <div className="bars">
          <span className="goal-line" style={{ bottom: `${17 + (goal / maxCount) * 100}px` }} aria-hidden="true" />
          {weeks.map((w, i) => {
            const isNow = i === weeks.length - 1;
            return (
              <div key={w.start} className="bar-col" aria-label={`${shortKo(w.start)} 주 ${w.count}회`}>
                <span className="bar-val num">{w.count || ''}</span>
                <span className={`bar-fill ${isNow ? 'now' : ''} ${w.count >= goal ? 'hit' : ''}`} style={{ height: `${(w.count / maxCount) * 100}px` }} />
                <span className="bar-lbl">{i % 3 === 0 || isNow ? shortKo(w.start) : ''}</span>
              </div>
            );
          })}
        </div>
      </section>

      <MonthCalendar sessions={doneList} today={today} color={color} />

      <section className="recent">
        <h2>운동 결과</h2>
        {recent.length === 0 ? (
          <p className="hint">완료한 운동이 여기에 쌓여요.</p>
        ) : (
          <ul>
            {recent.map((s) => (
              <li key={s.id}>
                <span className="r-date">{longKo(s.date)}</span>
                <span className="r-title">
                  {s.title}
                  <TypeBadge type={s.type} size="sm" />
                </span>
                <span className="r-min num">{s.durationMin ? `${s.durationMin}분` : ''}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function MonthCalendar({ sessions, today, color }: { sessions: Session[]; today: string; color: string }) {
  const t = parseDateStr(today);
  const [ym, setYm] = useState({ y: t.getFullYear(), m: t.getMonth() });
  const first = toDateStr(new Date(ym.y, ym.m, 1));
  const gridStart = weekStart(first);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const inMonth = (d: string) => parseDateStr(d).getMonth() === ym.m;
  const shown = cells.slice(35).some(inMonth) ? cells : cells.slice(0, 35);
  const typeOf = useMemo(() => {
    const m = new Map<string, WorkoutType | null>();
    for (const s of sessions) if (!m.get(s.date)) m.set(s.date, s.type ?? m.get(s.date) ?? null);
    return m;
  }, [sessions]);
  const count = shown.filter((d) => inMonth(d) && typeOf.has(d)).length;
  const isCurrent = ym.y === t.getFullYear() && ym.m === t.getMonth();

  const move = (delta: number) => {
    const d = new Date(ym.y, ym.m + delta, 1);
    setYm({ y: d.getFullYear(), m: d.getMonth() });
  };

  return (
    <section className="month" aria-label="월간 달력">
      <div className="month-head">
        <button className="icon-btn" aria-label="이전 달" onClick={() => move(-1)}>
          <IconChevron dir="left" />
        </button>
        <h2>
          {ym.y}년 {ym.m + 1}월 <span className="month-count">{count}일 운동</span>
        </h2>
        <button className="icon-btn" aria-label="다음 달" disabled={isCurrent} onClick={() => move(1)}>
          <IconChevron />
        </button>
      </div>
      <div className="month-grid">
        {['월', '화', '수', '목', '금', '토', '일'].map((w) => (
          <span key={w} className="mw">
            {w}
          </span>
        ))}
        {shown.map((d) => {
          const has = typeOf.has(d);
          const ty = typeOf.get(d);
          return (
            <span
              key={d}
              className={`mc ${inMonth(d) ? '' : 'out'} ${has ? 'done' : ''} ${d === today ? 'is-today' : ''}`}
              style={has ? textFill(ty ? TYPE_META[ty].color : color) : undefined}
              aria-label={`${longKo(d)}${has ? ` 운동함${ty ? `, ${TYPE_META[ty].label}` : ''}` : ''}`}
            >
              {parseDateStr(d).getDate()}
            </span>
          );
        })}
      </div>
    </section>
  );
}
