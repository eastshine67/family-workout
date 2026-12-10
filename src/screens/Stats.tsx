import { useMemo, useState } from 'react';
import { IconChevron } from '../components/Icons';
import { addDays, longKo, parseDateStr, shortKo, toDateStr, todayStr, weekStart } from '../lib/date';
import { bestStreak, currentStreak, doneDates, recentWeeks, weekSummary } from '../lib/stats';
import { useMySessions, useStore } from '../lib/store/context';

export function Stats() {
  const store = useStore();
  const mine = useMySessions();
  const today = todayStr();
  const color = store.me.color;

  const streak = currentStreak(mine, today);
  const best = bestStreak(mine);
  const week = weekSummary(mine, weekStart(today));
  const weeks = recentWeeks(mine, 12, today);
  const maxCount = Math.max(3, ...weeks.map((w) => w.count));
  const done = useMemo(() => doneDates(mine), [mine]);
  const recent = mine
    .filter((s) => s.status === 'done')
    .sort((a, b) => (a.date === b.date ? (b.completedAt ?? 0) - (a.completedAt ?? 0) : b.date.localeCompare(a.date)))
    .slice(0, 12);

  return (
    <div className="screen stats" style={{ ['--member' as string]: color }}>
      <header className="screen-head">
        <h1>내 기록</h1>
      </header>

      <section className="streak">
        <div className="streak-main">
          <span className="big num">{streak}</span>
          <span className="unit">일 연속</span>
        </div>
        <p className="streak-sub">
          {streak === 0 ? '오늘 운동하면 연속 기록이 시작돼요' : done.has(today) ? '오늘도 해냈어요' : '오늘 하면 이어져요'}
          <span className="best">최고 {best}일</span>
        </p>
      </section>

      <section className="week-figures" aria-label="이번 주">
        <div>
          <span className="num mid">{week.count}</span>
          <span className="lbl">이번 주 횟수</span>
        </div>
        <div>
          <span className="num mid">{week.minutes}</span>
          <span className="lbl">운동한 분</span>
        </div>
        <div>
          <span className="num mid">{week.activeDays}</span>
          <span className="lbl">운동한 날</span>
        </div>
      </section>

      <section className="chart" aria-label="최근 12주 주간 운동 횟수">
        <h2>최근 12주</h2>
        <div className="bars">
          {weeks.map((w, i) => {
            const isNow = i === weeks.length - 1;
            return (
              <div key={w.start} className="bar-col" aria-label={`${shortKo(w.start)} 주 ${w.count}회`}>
                <span className="bar-val num">{w.count || ''}</span>
                <span className={`bar-fill ${isNow ? 'now' : ''}`} style={{ height: `${(w.count / maxCount) * 100}%` }} />
                <span className="bar-lbl">{i % 3 === 0 || isNow ? shortKo(w.start) : ''}</span>
              </div>
            );
          })}
        </div>
      </section>

      <MonthCalendar done={done} today={today} />

      <section className="recent">
        <h2>최근 완료</h2>
        {recent.length === 0 ? (
          <p className="hint">완료한 운동이 여기에 쌓여요.</p>
        ) : (
          <ul>
            {recent.map((s) => (
              <li key={s.id}>
                <span className="r-date">{longKo(s.date)}</span>
                <span className="r-title">{s.title}</span>
                <span className="r-min num">{s.durationMin ? `${s.durationMin}분` : ''}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function MonthCalendar({ done, today }: { done: Set<string>; today: string }) {
  const t = parseDateStr(today);
  const [ym, setYm] = useState({ y: t.getFullYear(), m: t.getMonth() });
  const first = toDateStr(new Date(ym.y, ym.m, 1));
  const gridStart = weekStart(first);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const inMonth = (d: string) => parseDateStr(d).getMonth() === ym.m;
  const lastRowNeeded = cells.slice(35).some(inMonth);
  const shown = lastRowNeeded ? cells : cells.slice(0, 35);
  const count = shown.filter((d) => inMonth(d) && done.has(d)).length;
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
        {shown.map((d) => (
          <span
            key={d}
            className={`mc ${inMonth(d) ? '' : 'out'} ${done.has(d) ? 'done' : ''} ${d === today ? 'is-today' : ''}`}
            aria-label={`${longKo(d)}${done.has(d) ? ' 운동함' : ''}`}
          >
            {parseDateStr(d).getDate()}
          </span>
        ))}
      </div>
    </section>
  );
}
