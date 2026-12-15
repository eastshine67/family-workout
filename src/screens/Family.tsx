import { useEffect, useMemo, useState } from 'react';
import { IconAward, IconChevron } from '../components/Icons';
import { ReactionBar, SessionSheet, memberOf } from '../components/Social';
import { Avatar, TypeBadge } from '../components/ui';
import { addDays, dayNum, shortKo, todayStr, weekDays, weekStart, weekdayKo } from '../lib/date';
import { getSeen, markSeen } from '../lib/social';
import { useMembers, useSessionsFrom, useSocial, useStore } from '../lib/store/context';
import { DEFAULT_WEEKLY_GOAL, textFill, type Session, TYPE_META } from '../lib/types';
import { avatarSrc } from '../lib/characters';

export function Family({ onOpenSettings }: { onOpenSettings: () => void }) {
  const store = useStore();
  const members = useMembers();
  const today = todayStr();
  const [ws, setWs] = useState(weekStart(today));
  const sessions = useSessionsFrom(ws);
  const days = weekDays(ws);
  const weekEnd = days[6];
  const isThisWeek = ws === weekStart(today);
  const social = useSocial();
  const me = store.me.uid;
  const [openId, setOpenId] = useState<string | null>(null);
  // 이 탭을 열기 전까지 본 시각: 그 뒤에 온 리액션·코멘트에 '새 소식' 표시. 탭을 열면 모두 읽음 처리
  const [seenBefore] = useState(() => getSeen(me));
  const hasSocial = social !== null;
  useEffect(() => {
    if (hasSocial) markSeen(me);
  }, [hasSocial, me]);

  // 이번 주를 볼 때는 최근 7일(월요일에도 지난 며칠의 기록에 반응할 수 있게), 지난 주는 그 주 기록
  const recentFrom = addDays(today, -6);
  const recent = useSessionsFrom(recentFrom);
  const feedFrom = isThisWeek ? recentFrom : ws;
  const feedTo = isThisWeek ? today : weekEnd;
  const feedSource = isThisWeek ? recent : sessions;
  const feed = useMemo(
    () =>
      feedSource
        .filter((s) => s.status === 'done' && s.date >= feedFrom && s.date <= feedTo)
        .sort((a, b) => (a.date === b.date ? (b.completedAt ?? b.createdAt) - (a.completedAt ?? a.createdAt) : b.date.localeCompare(a.date))),
    [feedSource, feedFrom, feedTo]
  );
  const openSession = openId ? feedSource.find((s) => s.id === openId) ?? sessions.find((s) => s.id === openId) : undefined;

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

  const rows = useMemo(
    () =>
      members
        .map((m) => {
          const done = sessions.filter((s) => s.uid === m.uid && s.status === 'done' && s.date <= weekEnd);
          const goal = m.weeklyGoal ?? DEFAULT_WEEKLY_GOAL;
          return {
            m,
            goal,
            count: done.length,
            minutes: done.reduce((a, s) => a + (s.durationMin ?? 0), 0),
            hit: done.length >= goal
          };
        })
        .sort((a, b) => b.count - a.count || b.minutes - a.minutes || (a.m.uid === store.me.uid ? -1 : 1)),
    [members, sessions, weekEnd, store.me.uid]
  );

  const teamCount = rows.reduce((a, r) => a + r.count, 0);
  const teamMin = rows.reduce((a, r) => a + r.minutes, 0);
  const teamGoal = rows.reduce((a, r) => a + r.goal, 0);
  const hitCount = rows.filter((r) => r.hit).length;
  const todayList = rows.map(({ m }) => ({ m, items: (grid.get(`${m.uid}|${today}`) ?? []).filter((s) => s.status !== 'skipped') }));
  const soloLocal = store.mode === 'local' && members.length <= 1;
  const demo = store.mode === 'local' && members.length > 1;

  return (
    <div className="screen family">
      <header className="screen-head sub-head">
        <h2>가족별 목표 달성</h2>
        <div className="week-nav">
          <button className="icon-btn" aria-label="이전 주" onClick={() => setWs(addDays(ws, -7))}>
            <IconChevron dir="left" />
          </button>
          <span>{isThisWeek ? '이번 주' : `${shortKo(ws)} – ${shortKo(weekEnd)}`}</span>
          <button className="icon-btn" aria-label="다음 주" disabled={isThisWeek} onClick={() => setWs(addDays(ws, 7))}>
            <IconChevron />
          </button>
        </div>
      </header>

      {demo && <p className="demo-note">미리보기용 예시 가족이에요. 실제 앱에서는 가족 계정으로 바뀝니다.</p>}

      <section className="team-total" aria-label="가족 합계">
        <div>
          <span className="num big">
            {teamCount}
            <small>/{teamGoal}</small>
          </span>
          <span className="lbl">가족 합계 횟수</span>
        </div>
        <div>
          <span className="num big">{teamMin}</span>
          <span className="lbl">운동한 분</span>
        </div>
        <div>
          <span className="num big">
            {hitCount}
            <small>/{rows.length}</small>
          </span>
          <span className="lbl">목표 달성</span>
        </div>
      </section>

      <ol className="leaderboard member-cards" aria-label="이번 주 순위">
        {rows.map((r, i) => (
          <li key={r.m.uid} className={`mcard ${r.m.uid === store.me.uid ? 'me' : ''}`}>
            <div className="mcard-top">
              <Avatar name={r.m.name} color={r.m.color} photo={avatarSrc(r.m)} size={56} />
              <span className="lb-main">
                <span className="lb-name">
                  {r.m.name}
                  {r.m.uid === store.me.uid ? <span className="lb-me">나</span> : null}
                  {r.hit ? <span className="lb-hit">목표 달성</span> : null}
                </span>
                <span className="lb-sub">
                  <span className="num">{i + 1}</span>위, {r.minutes}분 운동
                </span>
              </span>
              <span className="lb-figs">
                <span className="num lb-count">{r.count}</span>
                <span className="lb-of">/ {r.goal}회</span>
              </span>
            </div>
            <div className="mcard-bar" role="progressbar" aria-label={`${r.m.name} 주간 목표`} aria-valuemin={0} aria-valuemax={r.goal} aria-valuenow={Math.min(r.count, r.goal)}>
              <span style={{ width: `${Math.min(100, (r.count / Math.max(1, r.goal)) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ol>

      {social && (
        <section className="feed" aria-label="최근 완료된 클래스 기록">
          <h2>
            <IconAward className="feed-ico" />
            최근 완료된 클래스 기록 <span className="feed-range">{isThisWeek ? '최근 7일' : `${shortKo(ws)} – ${shortKo(weekEnd)}`}</span>
          </h2>
          {feed.length === 0 ? (
            <p className="hint">{isThisWeek ? '최근 7일 동안 완료한 운동이 아직 없어요.' : '이 주에 완료한 운동이 없어요.'}</p>
          ) : (
            <ul className="feed-list">
              {feed.map((s) => {
                const m = memberOf(members, s.uid);
                const nComments = social.comments.filter((c) => c.sid === s.id).length;
                const fresh =
                  s.uid === me &&
                  [...social.reactions, ...social.comments].some((x) => x.sid === s.id && x.uid !== me && x.at > seenBefore);
                return (
                  <li key={s.id} className={`feed-card ${fresh ? 'fresh' : ''}`}>
                    <button className="feed-open" onClick={() => setOpenId(s.id)} aria-label={`${s.uid === me ? '내' : `${m.name}님의`} ${s.title} 자세히 보기`}>
                      <Avatar name={m.name} color={m.color} photo={avatarSrc(m)} size={36} />
                      <span className="feed-main">
                        <span className="feed-line">
                          <b>{s.uid === me ? '나' : m.name}</b>
                          <span className="feed-when">{s.date === today ? '오늘' : s.date === addDays(today, -1) ? '어제' : shortKo(s.date)}</span>
                          {fresh && <span className="new-tag">새 소식</span>}
                        </span>
                        <span className="feed-title">{s.title}</span>
                        <span className="feed-meta">
                          <TypeBadge type={s.type} size="sm" />
                          {s.plannedTime ? <span className="num">{s.plannedTime}</span> : null}
                        </span>
                      </span>
                      {s.durationMin ? (
                        <span className="feed-min num" style={textFill(s.type ? TYPE_META[s.type].color : '#3661E2')}>
                          {s.durationMin} MIN
                        </span>
                      ) : null}
                    </button>
                    <div className="feed-actions">
                      <ReactionBar s={s} data={social} me={me} />
                      <button className="comment-btn" onClick={() => setOpenId(s.id)}>
                        코멘트{nComments ? <span className="num"> {nComments}</span> : null}
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      )}

      <div className="board" role="table" aria-label="가족별 요일 운동">
        <div className="board-row board-headrow" role="row">
          <span className="board-name" role="columnheader">
            요일별
          </span>
          {days.map((d) => (
            <span key={d} role="columnheader" className={`board-day ${d === today ? 'is-today' : ''}`}>
              <span className="wd">{weekdayKo(d)}</span>
              <span className="dn">{dayNum(d)}</span>
            </span>
          ))}
        </div>
        {rows.map(({ m }) => (
          <div key={m.uid} className="board-row" role="row">
            <span className="board-name" role="rowheader">
              <span className="nm">{m.name}</span>
            </span>
            {days.map((d) => {
              const items = grid.get(`${m.uid}|${d}`) ?? [];
              const done = items.filter((s) => s.status === 'done').length;
              const planned = items.some((s) => s.status === 'planned');
              const label = done ? `${done}회 완료` : planned ? '예약' : d > today ? '' : '쉼';
              return (
                <span
                  key={d}
                  role="cell"
                  aria-label={`${m.name} ${shortKo(d)} ${label}`}
                  className={`cell ${done ? 'done' : planned ? 'plan' : ''} ${d === today ? 'is-today' : ''} ${d > today ? 'future' : ''}`}
                  style={done ? textFill(m.color) : planned ? { borderColor: m.color } : undefined}
                >
                  {done > 1 ? done : ''}
                </span>
              );
            })}
          </div>
        ))}
      </div>

      {isThisWeek && (
        <section className="today-feed" aria-label="오늘 가족 운동">
          <h2>오늘 가족 운동</h2>
          <ul>
            {todayList.map(({ m, items }) => (
              <li key={m.uid}>
                <span className="feed-who">
                  <Avatar name={m.name} color={m.color} photo={avatarSrc(m)} size={24} />
                  {m.name}
                </span>
                <span className="feed-what">
                  {items.length === 0
                    ? '아직 예약 없음'
                    : items.map((s) => (
                        <span key={s.id} className={`feed-item ${s.status}`}>
                          {s.status === 'done' ? '✓ ' : ''}
                          {s.title}
                          {s.plannedTime && s.status !== 'done' ? ` ${s.plannedTime}` : ''}
                          <TypeBadge type={s.type} size="sm" />
                        </span>
                      ))}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {openSession && social && <SessionSheet s={openSession} data={social} members={members} onClose={() => setOpenId(null)} />}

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
