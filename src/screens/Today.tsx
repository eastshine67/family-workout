import { useMemo, useState } from 'react';
import { IconCheck, IconChevron, IconMore, IconPlay, IconPlus, IconShare } from '../components/Icons';
import { Sheet, isIOS, isStandalone, useToast } from '../components/ui';
import { isDemoBuild } from '../lib/config';
import { addDays, dayNum, longKo, todayStr, weekDays, weekStart, weekdayKo } from '../lib/date';
import { useMySessions, useStore } from '../lib/store/context';
import type { Session } from '../lib/types';
import { getVideo, useVideos } from '../lib/videos/library';
import { AddSession } from './AddSession';

export function Today({ onPlay }: { onPlay: (videoId: string, sessionId?: string) => void }) {
  const store = useStore();
  const mine = useMySessions();
  useVideos(); // 영상 목록 변경 시 다시 그리기
  const today = todayStr();
  const [selected, setSelected] = useState(today);
  const [adding, setAdding] = useState(false);
  const [menuFor, setMenuFor] = useState<Session | null>(null);
  const [hideInstall, setHideInstall] = useState(false);

  const week = weekDays(weekStart(selected));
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
  const doneCount = list.filter((s) => s.status === 'done').length;
  const isToday = selected === today;
  const showInstall = !hideInstall && !isDemoBuild && isIOS() && !isStandalone();

  return (
    <div className="screen today">
      <header className="today-head">
        <p className="greet">{store.me.name}님의 운동</p>
        <h1 className="today-date">{isToday ? '오늘' : longKo(selected)}</h1>
        <p className="today-sub">
          {list.length === 0
            ? isToday
              ? '아직 오늘 계획이 없어요'
              : '이날은 기록이 없어요'
            : `${list.length}개 중 ${doneCount}개 완료`}
        </p>
      </header>

      {showInstall && (
        <div className="install-tip">
          <IconShare />
          <p>
            Safari 아래쪽 <b>공유</b> 버튼 → <b>홈 화면에 추가</b>를 누르면 앱처럼 쓸 수 있고, 영상도 안정적으로 보관돼요.
          </p>
          <button className="link" onClick={() => setHideInstall(true)}>
            닫기
          </button>
        </div>
      )}

      <nav className="week-strip" aria-label="날짜 선택">
        <button className="icon-btn" aria-label="이전 주" onClick={() => setSelected(addDays(selected, -7))}>
          <IconChevron dir="left" />
        </button>
        <ol>
          {week.map((d) => {
            const items = byDate.get(d) ?? [];
            const hasDone = items.some((s) => s.status === 'done');
            const hasPlan = items.some((s) => s.status === 'planned');
            return (
              <li key={d}>
                <button
                  className={`day ${d === selected ? 'sel' : ''} ${d === today ? 'is-today' : ''}`}
                  aria-current={d === selected ? 'date' : undefined}
                  aria-label={`${longKo(d)}${hasDone ? ', 운동함' : hasPlan ? ', 계획 있음' : ''}`}
                  onClick={() => setSelected(d)}
                >
                  <span className="wd">{weekdayKo(d)}</span>
                  <span className="dn">{dayNum(d)}</span>
                  <span
                    className={`mark ${hasDone ? 'done' : hasPlan ? 'plan' : ''}`}
                    style={hasDone ? { background: store.me.color } : hasPlan ? { borderColor: store.me.color } : undefined}
                  />
                </button>
              </li>
            );
          })}
        </ol>
        <button className="icon-btn" aria-label="다음 주" onClick={() => setSelected(addDays(selected, 7))}>
          <IconChevron />
        </button>
      </nav>

      {!isToday && (
        <button className="link back-today" onClick={() => setSelected(today)}>
          오늘로 돌아가기
        </button>
      )}

      <section className="sessions" aria-label="운동 목록">
        {list.length === 0 ? (
          <div className="empty">
            <p>{isToday ? '오늘 할 운동을 정해 두면 가족에게도 보여요.' : '이날 할 운동을 미리 계획할 수 있어요.'}</p>
          </div>
        ) : (
          list.map((s) => <SessionCard key={s.id} s={s} color={store.me.color} onPlay={onPlay} onMore={() => setMenuFor(s)} />)
        )}
      </section>

      <button className="btn primary block add-btn" onClick={() => setAdding(true)}>
        <IconPlus /> 운동 추가
      </button>

      {adding && <AddSession date={selected} onClose={() => setAdding(false)} />}
      {menuFor && <SessionMenu s={menuFor} onClose={() => setMenuFor(null)} />}
    </div>
  );
}

function SessionCard({ s, color, onPlay, onMore }: { s: Session; color: string; onPlay: (v: string, sid?: string) => void; onMore: () => void }) {
  const store = useStore();
  const toast = useToast();
  const video = getVideo(s.videoId);
  const done = s.status === 'done';

  function toggleDone() {
    const next = done ? 'planned' : 'done';
    store.update(s.id, { status: next, completedAt: next === 'done' ? Date.now() : null });
    if (next === 'done') toast('수고했어요! 완료로 기록했어요');
  }

  return (
    <article className={`session ${s.status}`} style={{ ['--member' as string]: color }}>
      <div className="session-main">
        <div className="session-chips">
          {s.plannedTime && <span className="chip time">{s.plannedTime}</span>}
          {s.durationMin ? <span className="chip">{s.durationMin}분</span> : null}
          {s.status === 'skipped' && <span className="chip warn">건너뜀</span>}
          {s.videoId && !video && <span className="chip warn">영상 없음</span>}
        </div>
        <h3 className="session-title">{s.title}</h3>
        {s.note ? <p className="session-note">{s.note}</p> : null}
      </div>
      <div className="session-actions">
        {video && (
          <button className="btn play" onClick={() => onPlay(video.id, s.id)} aria-label={`${s.title} 영상 재생`}>
            <IconPlay /> 재생
          </button>
        )}
        <button className={`check ${done ? 'on' : ''}`} aria-pressed={done} aria-label={done ? '완료 취소' : '완료로 표시'} onClick={toggleDone}>
          <IconCheck />
        </button>
        <button className="icon-btn" aria-label="더 보기" onClick={onMore}>
          <IconMore />
        </button>
      </div>
    </article>
  );
}

function SessionMenu({ s, onClose }: { s: Session; onClose: () => void }) {
  const store = useStore();
  const toast = useToast();
  const [note, setNote] = useState(s.note ?? '');
  const [confirmDel, setConfirmDel] = useState(false);
  return (
    <Sheet title={s.title} onClose={onClose}>
      <label className="field">
        <span>메모</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={80} placeholder="예: 덤벨 5kg" />
      </label>
      <button
        className="btn block"
        onClick={() => {
          store.update(s.id, { note: note.trim() });
          toast('메모를 저장했어요');
          onClose();
        }}
      >
        메모 저장
      </button>
      {s.status !== 'skipped' ? (
        <button
          className="btn block"
          onClick={() => {
            store.update(s.id, { status: 'skipped', completedAt: null });
            onClose();
          }}
        >
          오늘은 건너뜀으로 표시
        </button>
      ) : (
        <button
          className="btn block"
          onClick={() => {
            store.update(s.id, { status: 'planned' });
            onClose();
          }}
        >
          다시 계획으로 되돌리기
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
