import { useMemo, useState } from 'react';
import { IconChevron, IconPlus } from '../components/Icons';
import { Avatar, SLOT_HOURS, hhmm, hourKo } from '../components/ui';
import { addDays, dayNum, longKo, parseDateStr, todayStr, weekDays, weekStart, weekdayKo } from '../lib/date';
import { useMembers, useMySessions, useSessionsFrom, useStore } from '../lib/store/context';
import { TYPE_META, WORKOUT_TYPES, type Member, type Session } from '../lib/types';
import { useVideos } from '../lib/videos/library';
import { AddSession } from './AddSession';
import { ClassCard, SessionMenu, dayType } from './Schedule';
import { avatarSrc } from '../lib/characters';

const byTime = (a: Session, b: Session) => {
  const ta = a.plannedTime ?? '99:99';
  const tb = b.plannedTime ?? '99:99';
  return ta === tb ? a.createdAt - b.createdAt : ta.localeCompare(tb);
};

const hourOf = (t: string | null | undefined) => (t ? Number(t.slice(0, 2)) : NaN);
const inSlots = (s: Session) => hourOf(s.plannedTime) >= 8 && hourOf(s.plannedTime) <= 22;

/** "2026년 12월 14일 (월)" */
function fullKo(d: string): string {
  const x = parseDateStr(d);
  return `${x.getFullYear()}년 ${x.getMonth() + 1}월 ${x.getDate()}일 (${weekdayKo(d)})`;
}

/** "2026년 12월 14일 - 12월 20일" */
function rangeKo(a: string, b: string): string {
  const x = parseDateStr(a);
  const y = parseDateStr(b);
  return `${x.getFullYear()}년 ${x.getMonth() + 1}월 ${x.getDate()}일 - ${y.getMonth() + 1}월 ${y.getDate()}일`;
}

/** 다른 가족의 예약 한 줄(보기만, 고칠 수 없음) */
function OtherRow({ s, m, withTime = false }: { s: Session; m: Member; withTime?: boolean }) {
  const t = s.type ? TYPE_META[s.type] : null;
  return (
    <li className={`other-row ${s.status}`}>
      {withTime && <span className="or-time num">{s.plannedTime ?? '시간 미정'}</span>}
      <Avatar name={m.name} color={m.color} photo={avatarSrc(m)} size={30} />
      <span className="or-main">
        <b>
          {m.name}
          {s.status === 'done' ? <span className="or-done">완료</span> : null}
        </b>
        <span className="or-title">
          {t && <span className="type-dot" style={{ ['--type' as string]: t.color }} aria-hidden="true" />}
          {s.title}
          {t ? <span className="sr-only">, {t.label}</span> : null}
        </span>
      </span>
    </li>
  );
}

/**
 * 슬롯 안 다른 가족 예약: 빈 슬롯과 같은 크기를 지키도록 얼굴 + 두 줄만.
 * 한 명 = 얼굴 '엄마 예약' / '근력 · 42분', 여러 명 = 얼굴들 '2명 예약' / '엄마·동생'.
 * 운동 이름은 '예약 목록' 보기와 시간 고르기 안내에서 보여 준다(화면 읽기에는 여기서도 읽어 줌).
 */
function SlotFamily({ list, memberOf, hourLabel }: { list: Session[]; memberOf: Map<string, Member>; hourLabel: string }) {
  const people = [...new Map(list.map((s) => [s.uid, memberOf.get(s.uid)!])).values()];
  const allDone = list.every((s) => s.status === 'done');
  const verb = allDone ? '완료' : '예약';
  const one = list[0];
  const line1 = people.length === 1 ? `${people[0].name} ${verb}` : `${people.length}명 ${verb}`;
  const names = people.length <= 3 ? people.map((p) => p.name).join('·') : `${people[0].name}·${people[1].name} 외 ${people.length - 2}명`;
  const line2 =
    people.length === 1
      ? [one.type ? TYPE_META[one.type].label : '', one.durationMin ? `${one.durationMin}분` : ''].filter(Boolean).join(' · ') || '직접 입력한 운동'
      : names;
  const spoken = list
    .map((s) => `${memberOf.get(s.uid)!.name} ${s.status === 'done' ? '완료' : '예약'}, ${s.title}${s.type ? `, ${TYPE_META[s.type].label}` : ''}${s.durationMin ? `, ${s.durationMin}분` : ''}`)
    .join('; ');
  return (
    <div className="slot-family" role="group" aria-label={`${hourLabel} 가족 ${spoken}`}>
      <b className="sf-line1" aria-hidden="true">
        <span className="sf-faces">
          {people.slice(0, 2).map((m) => (
            <Avatar key={m.uid} name={m.name} color={m.color} photo={avatarSrc(m)} size={people.length > 1 ? 20 : 24} />
          ))}
        </span>
        {line1}
      </b>
      <span className="sf-line2" aria-hidden="true">
        {line2}
      </span>
    </div>
  );
}

/** 스케줄: 초록 날짜 머리 + 유형 안내 + 가족 전체/내 예약만 + 시간대 슬롯/예약 목록 */
export function ScheduleScreen({ onPlay, initialDate }: { onPlay: (videoId: string, sessionId?: string) => void; initialDate?: string }) {
  const store = useStore();
  const mine = useMySessions();
  const members = useMembers();
  useVideos();
  const today = todayStr();
  const [selected, setSelected] = useState(initialDate ?? today);
  const [view, setView] = useState<'slots' | 'list'>('slots');
  const [scope, setScope] = useState<'family' | 'mine'>('family');
  const [adding, setAdding] = useState<{ time: string } | null>(null);
  const [menuFor, setMenuFor] = useState<Session | null>(null);

  const ws = weekStart(selected);
  const days = weekDays(ws);
  const isPastDay = selected < today;
  // 가족 예약은 서버 실시간 구독으로 들어온다 → 누가 예약하면 바로 보인다
  const familyFrom = useSessionsFrom(ws);
  const hasFamily = members.length > 1;
  const showOthers = hasFamily && scope === 'family';
  const memberOf = useMemo(() => new Map(members.map((m) => [m.uid, m])), [members]);

  const byDate = useMemo(() => {
    const m = new Map<string, Session[]>();
    for (const s of mine) {
      const arr = m.get(s.date) ?? [];
      arr.push(s);
      m.set(s.date, arr);
    }
    return m;
  }, [mine]);

  const othersByDate = useMemo(() => {
    const m = new Map<string, Session[]>();
    for (const s of familyFrom) {
      if (s.uid === store.me.uid || s.status === 'skipped' || !memberOf.has(s.uid)) continue;
      const arr = m.get(s.date) ?? [];
      arr.push(s);
      m.set(s.date, arr);
    }
    return m;
  }, [familyFrom, store.me.uid, memberOf]);

  const list = (byDate.get(selected) ?? []).slice().sort(byTime);
  const others = showOthers ? (othersByDate.get(selected) ?? []).slice().sort(byTime) : [];
  const dt = dayType(list);
  const weekItems = days.flatMap((d) => byDate.get(d) ?? []);
  const plannedCount = weekItems.filter((s) => s.status === 'planned').length;
  const doneCount = weekItems.filter((s) => s.status === 'done').length;
  const unslotted = list.filter((s) => !inSlots(s));
  const othersUnslotted = others.filter((s) => !inSlots(s));
  const total = list.length + others.length;

  const add = (time = '') => setAdding({ time });

  return (
    <div className="screen book">
      <section className="book-head" aria-label="날짜 고르기">
        <p className="eyebrow">
          CLASS SCHEDULE <span aria-hidden="true">·</span> {store.me.name}
        </p>
        <div className="bh-row">
          <h1 className="bh-date">{fullKo(selected)}</h1>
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
        <p className="bh-range">
          <span>{rangeKo(ws, days[6])}</span>
          <span className="bh-count">
            예약 {plannedCount}건 <span aria-hidden="true">·</span> 완료 {doneCount}건
          </span>
        </p>
        <ol className="week-tiles" aria-label="요일 선택">
          {days.map((d) => {
            const has = (byDate.get(d) ?? []).some((s) => s.status !== 'skipped');
            return (
              <li key={d}>
                <button
                  className={`wtile ${d === selected ? 'sel' : ''} ${d === today ? 'is-today' : ''}`}
                  aria-current={d === selected ? 'date' : undefined}
                  aria-label={`${longKo(d)}${d === today ? ', 오늘' : ''}${has ? ', 내 예약 있음' : ''}`}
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
          {dt && (
            <span className="day-type" style={{ ['--type' as string]: TYPE_META[dt].color }}>
              {TYPE_META[dt].day}
            </span>
          )}
          <button className="btn primary pill" onClick={() => add()}>
            <IconPlus /> {isPastDay ? '지난 운동 기록' : '클래스 예약'}
          </button>
        </div>
      </section>

      <div className="seg-stack">
        {hasFamily && (
          <div className="seg scope-seg" role="tablist" aria-label="누구의 예약을 볼지">
            <button role="tab" aria-selected={scope === 'family'} className={scope === 'family' ? 'on' : ''} onClick={() => setScope('family')}>
              가족 전체
            </button>
            <button role="tab" aria-selected={scope === 'mine'} className={scope === 'mine' ? 'on' : ''} onClick={() => setScope('mine')}>
              내 예약만
            </button>
          </div>
        )}
        <div className="seg view-seg" role="tablist" aria-label="보기 방식">
          <button role="tab" aria-selected={view === 'slots'} className={view === 'slots' ? 'on' : ''} onClick={() => setView('slots')}>
            시간대 슬롯 (08~22시)
          </button>
          <button role="tab" aria-selected={view === 'list'} className={view === 'list' ? 'on' : ''} onClick={() => setView('list')}>
            예약 목록
          </button>
        </div>
      </div>

      <p className="count-label">
        <span className="num">{total}</span> {total === 1 ? 'CLASS' : 'CLASSES'}
        {others.length > 0 ? <span className="count-sub"> (가족 {others.length}건 포함)</span> : null}
      </p>

      {view === 'slots' ? (
        <>
          {(unslotted.length > 0 || othersUnslotted.length > 0) && (
            <section className="slot-extra" aria-label="시간 미정 또는 다른 시간">
              <h3>시간 미정·다른 시간</h3>
              {unslotted.map((s) => (
                <ClassCard key={s.id} s={s} onPlay={onPlay} onMore={() => setMenuFor(s)} />
              ))}
              {othersUnslotted.length > 0 && (
                <ul className="slot-others card">
                  {othersUnslotted.map((s) => (
                    <OtherRow key={s.id} s={s} m={memberOf.get(s.uid)!} withTime />
                  ))}
                </ul>
              )}
            </section>
          )}
          <ol className="slots" aria-label="시간대 슬롯">
            {SLOT_HOURS.map((h) => {
              const here = list.filter((s) => hourOf(s.plannedTime) === h);
              const theirs = others.filter((s) => hourOf(s.plannedTime) === h);
              const label = isPastDay ? '기록하기' : '예약하기';
              return (
                <li key={h} className={`slot ${here.length ? 'mine' : ''} ${theirs.length ? 'shared' : ''}`}>
                  <div className="slot-time">
                    <span className="num">{hhmm(h)}</span>
                    <span>{hourKo(h)}</span>
                  </div>
                  <div className="slot-body">
                    {here.map((s) => (
                      <ClassCard key={s.id} s={s} onPlay={onPlay} onMore={() => setMenuFor(s)} hideTime />
                    ))}
                    {theirs.length > 0 && <SlotFamily list={theirs} memberOf={memberOf} hourLabel={hourKo(h)} />}
                    {!here.length && !theirs.length && (
                      <div className="slot-open">
                        <b>오픈 클래스 슬롯</b>
                        <span>{isPastDay ? '이 시간에 한 운동을 기록하세요' : '내 계정으로 운동을 예약하세요'}</span>
                      </div>
                    )}
                  </div>
                  {!here.length && (
                    <button className="btn outline pill slot-btn" aria-label={`${hourKo(h)} ${label}`} onClick={() => add(hhmm(h))}>
                      {label}
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        </>
      ) : (
        <section className="classes" aria-label="예약한 운동">
          {total === 0 ? (
            <div className="empty">
              <p>{isPastDay ? '이날은 기록이 없어요.' : '아직 예약한 운동이 없어요.'}</p>
            </div>
          ) : (
            <>
              {list.map((s) => (
                <ClassCard key={s.id} s={s} onPlay={onPlay} onMore={() => setMenuFor(s)} />
              ))}
              {others.length > 0 && (
                <ul className="slot-others card" aria-label="가족 예약">
                  {others.map((s) => (
                    <OtherRow key={s.id} s={s} m={memberOf.get(s.uid)!} withTime />
                  ))}
                </ul>
              )}
            </>
          )}
        </section>
      )}

      {adding && <AddSession date={selected} initialTime={adding.time} onClose={() => setAdding(null)} />}
      {menuFor && <SessionMenu s={menuFor} onClose={() => setMenuFor(null)} />}
    </div>
  );
}
