import { useEffect, useMemo, useRef, useState } from 'react';
import { IconCheck, IconMore, IconPlay, IconPlus } from '../components/Icons';
import { Sheet, TypeBadge, TypePicker, useToast } from '../components/ui';
import { addDays, dayNum, longKo, todayStr, weekStart, weekdayKo, parseDateStr } from '../lib/date';
import { useMySessions, useStore, useMyColor } from '../lib/store/context';
import { TYPE_META, type Session, type WorkoutType } from '../lib/types';
import { getVideo, useVideos } from '../lib/videos/library';
import { AddSession } from './AddSession';

const STATUS_LABEL: Record<Session['status'], string> = { planned: '예약됨', done: '완료', skipped: '건너뜀' };

/** 그날 운동들의 유형이 하나로 모이면 '유산소 데이'처럼 표시 */
function dayType(items: Session[]): WorkoutType | null {
  const types = [...new Set(items.filter((s) => s.status !== 'skipped' && s.type).map((s) => s.type!))];
  return types.length === 1 ? types[0] : null;
}

export function Schedule({ onPlay }: { onPlay: (videoId: string, sessionId?: string) => void }) {
  const myColor = useMyColor();
  const mine = useMySessions();
  useVideos();
  const today = todayStr();
  const [selected, setSelected] = useState(today);
  const [adding, setAdding] = useState(false);
  const [menuFor, setMenuFor] = useState<Session | null>(null);
  const stripRef = useRef<HTMLOListElement>(null);

  // 지난주 월요일부터 4주
  const start = addDays(weekStart(today), -7);
  const days = Array.from({ length: 28 }, (_, i) => addDays(start, i));

  useEffect(() => {
    const el = stripRef.current?.querySelector<HTMLElement>('[data-today="1"]');
    el?.scrollIntoView({ inline: 'center', block: 'nearest' });
  }, []);

  const byDate = useMemo(() => {
    const m = new Map<string, Session[]>();
    for (const s of mine) {
      const arr = m.get(s.date) ?? [];
      arr.push(s);
      m.set(s.date, arr);
    }
    return m;
  }, [mine]);

  const list = (byDate.get(selected) ?? []).slice().sort((a, b) => {
    const ta = a.plannedTime ?? '99:99';
    const tb = b.plannedTime ?? '99:99';
    return ta === tb ? a.createdAt - b.createdAt : ta.localeCompare(tb);
  });
  const dt = dayType(list);
  const month = parseDateStr(selected).getMonth() + 1;

  return (
    <div className="screen schedule">
      <header className="screen-head">
        <h1>스케줄</h1>
        <span className="month-label">{month}월</span>
      </header>

      <ol className="date-scroller" ref={stripRef} aria-label="날짜 선택">
        {days.map((d) => {
          const items = byDate.get(d) ?? [];
          const done = items.filter((s) => s.status === 'done');
          const t = dayType(items);
          const planned = items.some((s) => s.status === 'planned');
          return (
            <li key={d}>
              <button
                className={`dchip ${d === selected ? 'sel' : ''} ${d === today ? 'is-today' : ''}`}
                data-today={d === today ? '1' : undefined}
                aria-current={d === selected ? 'date' : undefined}
                aria-label={`${longKo(d)}${done.length ? ', 운동함' : planned ? ', 예약 있음' : ''}`}
                onClick={() => setSelected(d)}
              >
                <span className="wd">{d === today ? '오늘' : weekdayKo(d)}</span>
                <span className="dn num">{dayNum(d)}</span>
                <span
                  className={`mark ${done.length ? 'done' : planned ? 'plan' : ''}`}
                  style={
                    done.length
                      ? { background: t ? TYPE_META[t].color : myColor }
                      : planned
                        ? { borderColor: t ? TYPE_META[t].color : myColor }
                        : undefined
                  }
                />
              </button>
            </li>
          );
        })}
      </ol>

      <div className="day-head">
        <h2>{selected === today ? `오늘, ${longKo(selected)}` : longKo(selected)}</h2>
        {dt && (
          <span className="day-type" style={{ ['--type' as string]: TYPE_META[dt].color }}>
            {TYPE_META[dt].day}
          </span>
        )}
      </div>

      <section className="classes" aria-label="예약한 운동">
        {list.length === 0 ? (
          <div className="empty">
            <p>{selected < today ? '이날은 기록이 없어요.' : '아직 예약한 운동이 없어요.'}</p>
          </div>
        ) : (
          list.map((s) => <ClassCard key={s.id} s={s} onPlay={onPlay} onMore={() => setMenuFor(s)} />)
        )}
      </section>

      <button className="btn primary block" onClick={() => setAdding(true)}>
        <IconPlus /> {selected < today ? '지난 운동 기록하기' : '운동 예약'}
      </button>

      {adding && <AddSession date={selected} onClose={() => setAdding(false)} />}
      {menuFor && <SessionMenu s={menuFor} onClose={() => setMenuFor(null)} />}
    </div>
  );
}

function ClassCard({ s, onPlay, onMore }: { s: Session; onPlay: (v: string, sid?: string) => void; onMore: () => void }) {
  const store = useStore();
  const myColor = useMyColor();
  const toast = useToast();
  const video = getVideo(s.videoId);
  const done = s.status === 'done';
  const color = s.type ? TYPE_META[s.type].color : myColor;

  function toggleDone() {
    const next = done ? 'planned' : 'done';
    store.update(s.id, { status: next, completedAt: next === 'done' ? Date.now() : null });
    if (next === 'done') toast('수고했어요! 완료로 기록했어요');
  }

  return (
    <article className={`class-card ${s.status}`} style={{ ['--type' as string]: color }}>
      <div className="cc-time">
        <span className="num">{s.plannedTime ?? '자유'}</span>
        {s.durationMin ? <span className="cc-dur">{s.durationMin}분</span> : null}
      </div>
      <div className="cc-body">
        <div className="cc-tags">
          <TypeBadge type={s.type} size="sm" />
          <span className={`status-pill ${s.status}`}>{STATUS_LABEL[s.status]}</span>
          {s.videoId && !video && <span className="status-pill warn">영상 없음</span>}
        </div>
        <h3 className="cc-title">{s.title}</h3>
        {s.note ? <p className="cc-note">{s.note}</p> : null}
        <div className="cc-actions">
          {video && s.status !== 'skipped' && (
            <button className="btn play" onClick={() => onPlay(video.id, s.id)} aria-label={`${s.title} 영상 재생`}>
              <IconPlay /> 시작
            </button>
          )}
          <button className={`check ${done ? 'on' : ''}`} aria-pressed={done} aria-label={done ? '완료 취소' : '완료로 표시'} onClick={toggleDone}>
            <IconCheck />
          </button>
          <button className="icon-btn" aria-label="더 보기" onClick={onMore}>
            <IconMore />
          </button>
        </div>
      </div>
    </article>
  );
}

function SessionMenu({ s, onClose }: { s: Session; onClose: () => void }) {
  const store = useStore();
  const toast = useToast();
  const [note, setNote] = useState(s.note ?? '');
  const [type, setType] = useState<WorkoutType | null>(s.type ?? null);
  const [time, setTime] = useState(s.plannedTime ?? '');
  const [confirmDel, setConfirmDel] = useState(false);
  return (
    <Sheet title={s.title} onClose={onClose}>
      <div className="field">
        <span>운동 유형</span>
        <TypePicker value={type} onChange={setType} />
      </div>
      <div className="field-row">
        <label className="field grow">
          <span>시작 시각</span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
      </div>
      <label className="field">
        <span>메모</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={80} placeholder="예: 덤벨 5kg" />
      </label>
      <button
        className="btn primary block"
        onClick={() => {
          store.update(s.id, { note: note.trim(), type, plannedTime: time || null });
          toast('변경 내용을 저장했어요');
          onClose();
        }}
      >
        저장
      </button>
      {s.status !== 'skipped' ? (
        <button
          className="btn block"
          onClick={() => {
            store.update(s.id, { status: 'skipped', completedAt: null });
            onClose();
          }}
        >
          건너뜀으로 표시
        </button>
      ) : (
        <button
          className="btn block"
          onClick={() => {
            store.update(s.id, { status: 'planned' });
            onClose();
          }}
        >
          다시 예약으로 되돌리기
        </button>
      )}
      {confirmDel ? (
        <button
          className="btn danger block"
          onClick={() => {
            store.remove(s.id);
            toast('삭제했어요');
            onClose();
          }}
        >
          정말 삭제
        </button>
      ) : (
        <button className="btn ghost-danger block" onClick={() => setConfirmDel(true)}>
          삭제
        </button>
      )}
    </Sheet>
  );
}
