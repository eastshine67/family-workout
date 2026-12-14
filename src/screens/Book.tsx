import { useMemo, useState } from 'react';
import { IconChevron, IconPlus } from '../components/Icons';
import { SLOT_HOURS, hhmm, hourKo } from '../components/ui';
import { addDays, dayNum, longKo, parseDateStr, todayStr, weekDays, weekStart, weekdayKo } from '../lib/date';
import { useMySessions, useStore } from '../lib/store/context';
import { TYPE_META, WORKOUT_TYPES, type Session } from '../lib/types';
import { useVideos } from '../lib/videos/library';
import { AddSession } from './AddSession';
import { InstallTip, NewsSection, TodayHero, UpcomingCard } from './Home';
import { ClassCard, SessionMenu, dayType } from './Schedule';

const byTime = (a: Session, b: Session) => {
  const ta = a.plannedTime ?? '99:99';
  const tb = b.plannedTime ?? '99:99';
  return ta === tb ? a.createdAt - b.createdAt : ta.localeCompare(tb);
};

const hourOf = (t: string | null | undefined) => (t ? Number(t.slice(0, 2)) : NaN);

/** "2026년 12월 14일 (월)" */
function fullKo(d: string): string {
  const x = parseDateStr(d);
  return `${x.getFullYear()}년 ${x.getMonth() + 1}월 ${x.getDate()}일 (${weekdayKo(d)})`;
}

/** "12월 14일 - 12월 20일" (연도는 위 제목에 있다) */
function rangeKo(a: string, b: string): string {
  const x = parseDateStr(a);
  const y = parseDateStr(b);
  return `${x.getMonth() + 1}월 ${x.getDate()}일 - ${y.getMonth() + 1}월 ${y.getDate()}일`;
}

/** 클래스 예약: 날짜(주) 고르기 + 오늘의 운동 + 시간대 슬롯 / 예약 목록 */
export function Book({ onPlay, onOpenTrack }: { onPlay: (videoId: string, sessionId?: string) => void; onOpenTrack: () => void }) {
  const store = useStore();
  const mine = useMySessions();
  useVideos();
  const today = todayStr();
  const [selected, setSelected] = useState(today);
  const [view, setView] = useState<'slots' | 'list'>('slots');
  const [adding, setAdding] = useState<{ time: string } | null>(null);
  const [menuFor, setMenuFor] = useState<Session | null>(null);

  const ws = weekStart(selected);
  const days = weekDays(ws);
  const isPastDay = selected < today;

  const byDate = useMemo(() => {
    const m = new Map<string, Session[]>();
    for (const s of mine) {
      const arr = m.get(s.date) ?? [];
      arr.push(s);
      m.set(s.date, arr);
    }
    return m;
  }, [mine]);

  const list = (byDate.get(selected) ?? []).slice().sort(byTime);
  const dt = dayType(list);
  const weekItems = days.flatMap((d) => byDate.get(d) ?? []);
  const plannedCount = weekItems.filter((s) => s.status === 'planned').length;
  const doneCount = weekItems.filter((s) => s.status === 'done').length;
  const unslotted = list.filter((s) => !(hourOf(s.plannedTime) >= 8 && hourOf(s.plannedTime) <= 22));

  const add = (time = '') => setAdding({ time });

  return (
    <div className="screen book">
      <section className="book-head" aria-label="날짜 고르기">
        <div className="bh-title">
          <p className="eyebrow">
            TODAY <span aria-hidden="true">·</span> {store.me.name}
          </p>
          <h1 className="bh-date">{fullKo(selected)}</h1>
        </div>
        <div className="bh-row">
          <p className="bh-range">
            <span>{rangeKo(ws, days[6])}</span>
            <span className="bh-count">
              예약 {plannedCount}건, 완료 {doneCount}건
            </span>
          </p>
          <div className="bh-nav">
            <button className="pill-btn" aria-label="오늘로 이동" onClick={() => setSelected(today)}>
              오늘
            </button>
            <button className="round-btn" aria-label="이전 주" onClick={() => setSelected(addDays(selected, -7))}>
              <IconChevron dir="left" />
            </button>
            <button className="round-btn" aria-label="다음 주" onClick={() => setSelected(addDays(selected, 7))}>
              <IconChevron />
            </button>
          </div>
        </div>
        <ol className="week-tiles" aria-label="요일 선택">
          {days.map((d) => {
            const items = byDate.get(d) ?? [];
            const has = items.some((s) => s.status !== 'skipped');
            return (
              <li key={d}>
                <button
                  className={`wtile ${d === selected ? 'sel' : ''} ${d === today ? 'is-today' : ''}`}
                  aria-current={d === selected ? 'date' : undefined}
                  aria-label={`${longKo(d)}${d === today ? ', 오늘' : ''}${has ? ', 예약 있음' : ''}`}
                  onClick={() => setSelected(d)}
                >
                  <span className="wd">{weekdayKo(d)}</span>
                  <span className="dn num">{dayNum(d)}</span>
                  <span className={`wmark ${has ? 'on' : ''}`} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ol>
      </section>

      <InstallTip />
      <NewsSection onAll={onOpenTrack} />
      {selected === today && <TodayHero onPlay={onPlay} onAdd={() => add()} />}

      <section className="card legend-card" aria-label="운동 유형과 예약">
        <ul className="type-legend">
          {WORKOUT_TYPES.map((t) => (
            <li key={t} style={{ ['--type' as string]: TYPE_META[t].color }}>
              <span className="type-dot" aria-hidden="true" />
              {TYPE_META[t].label} ({TYPE_META[t].en})
            </li>
          ))}
        </ul>
        <div className="legend-foot">
          {dt && <span className="day-type" style={{ ['--type' as string]: TYPE_META[dt].color }}>{TYPE_META[dt].day}</span>}
          <button className="btn primary pill" onClick={() => add()}>
            <IconPlus /> {isPastDay ? '지난 운동 기록' : '클래스 예약'}
          </button>
        </div>
      </section>

      <div className="seg view-seg" role="tablist" aria-label="보기 방식">
        <button role="tab" aria-selected={view === 'slots'} className={view === 'slots' ? 'on' : ''} onClick={() => setView('slots')}>
          시간대 슬롯 (08~22시)
        </button>
        <button role="tab" aria-selected={view === 'list'} className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>
          예약 목록
        </button>
      </div>

      <p className="count-label">
        <span className="num">{list.length}</span> {list.length === 1 ? 'CLASS' : 'CLASSES'}
      </p>

      {view === 'slots' ? (
        <>
          {unslotted.length > 0 && (
            <section className="slot-extra" aria-label="시간 미정 또는 다른 시간">
              <h3>시간 미정·다른 시간</h3>
              {unslotted.map((s) => (
                <ClassCard key={s.id} s={s} onPlay={onPlay} onMore={() => setMenuFor(s)} />
              ))}
            </section>
          )}
          <ol className="slots" aria-label="시간대 슬롯">
            {SLOT_HOURS.map((h) => {
              const here = list.filter((s) => hourOf(s.plannedTime) === h);
              return (
                <li key={h} className={`slot ${here.length ? 'booked' : ''}`}>
                  <div className="slot-time">
                    <span className="num">{hhmm(h)}</span>
                    <span>{hourKo(h)}</span>
                  </div>
                  {here.length ? (
                    <div className="slot-sessions">
                      {here.map((s) => (
                        <ClassCard key={s.id} s={s} onPlay={onPlay} onMore={() => setMenuFor(s)} hideTime />
                      ))}
                    </div>
                  ) : (
                    <>
                      <div className="slot-open">
                        <b>오픈 클래스 슬롯</b>
                        <span>{isPastDay ? '이 시간에 한 운동을 기록하세요' : '내 계정으로 운동을 예약하세요'}</span>
                      </div>
                      <button className="btn outline pill slot-btn" aria-label={`${hourKo(h)} ${isPastDay ? '기록하기' : '예약하기'}`} onClick={() => add(hhmm(h))}>
                        {isPastDay ? '기록하기' : '예약하기'}
                      </button>
                    </>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      ) : (
        <section className="classes" aria-label="예약한 운동">
          {list.length === 0 ? (
            <div className="empty">
              <p>{isPastDay ? '이날은 기록이 없어요.' : '아직 예약한 운동이 없어요.'}</p>
            </div>
          ) : (
            list.map((s) => <ClassCard key={s.id} s={s} onPlay={onPlay} onMore={() => setMenuFor(s)} />)
          )}
        </section>
      )}

      <UpcomingCard />

      {adding && <AddSession date={selected} initialTime={adding.time} onClose={() => setAdding(null)} />}
      {menuFor && <SessionMenu s={menuFor} onClose={() => setMenuFor(null)} />}
    </div>
  );
}
