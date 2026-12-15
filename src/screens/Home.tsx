import { useState } from 'react';
import { IconCheck, IconChevron, IconPlay, IconPlus, IconShare } from '../components/Icons';
import { NewsCard, SessionSheet } from '../components/Social';
import { Avatar, GoalBar, TypeBadge, isIOS, isStandalone, useToast } from '../components/ui';
import { isDemoBuild } from '../lib/config';
import { addDays, longKo, todayStr, weekDays, weekStart, weekdayKo, dayNum } from '../lib/date';
import { currentStreak } from '../lib/stats';
import { markSeen, useActivity } from '../lib/social';
import { useMembers, useMySessions, useSessionsFrom, useSocial, useStore, useMyColor } from '../lib/store/context';
import { DEFAULT_WEEKLY_GOAL, TYPE_META, textFill, type Session } from '../lib/types';
import { getVideo, useVideos } from '../lib/videos/library';
import { AddSession } from './AddSession';
import { NotifyTip } from '../components/NotifySettings';
import { avatarSrc } from '../lib/characters';

const byTime = (a: Session, b: Session) => {
  const ta = a.plannedTime ?? '99:99';
  const tb = b.plannedTime ?? '99:99';
  return ta === tb ? a.createdAt - b.createdAt : ta.localeCompare(tb);
};

function dayLabel(d: string, today: string): string {
  if (d === today) return '오늘';
  if (d === addDays(today, 1)) return '내일';
  return longKo(d);
}

/** 오늘의 운동(남색 카드): 다음 예약의 시작·완료, 다 했으면 요약, 없으면 예약 안내 */
export function TodayHero({ onPlay, onAdd }: { onPlay: (videoId: string, sessionId?: string) => void; onAdd: () => void }) {
  const store = useStore();
  const toast = useToast();
  const mine = useMySessions();
  useVideos();
  const today = todayStr();
  const todays = mine.filter((s) => s.date === today && s.status !== 'skipped').sort(byTime);
  const next = todays.find((s) => s.status === 'planned') ?? null;
  const doneToday = todays.filter((s) => s.status === 'done');
  const streak = currentStreak(mine, today);
  const nextVideo = getVideo(next?.videoId);
  return (
    <section className="hero" aria-label="오늘의 운동">
      {next ? (
        <>
          <div className="hero-top">
            <span className="hero-kicker">TODAY&apos;S CLASS</span>
            {next.plannedTime && <span className="hero-time num">{next.plannedTime}</span>}
          </div>
          <TypeBadge type={next.type} />
          <h2 className="hero-title">{next.title}</h2>
          <p className="hero-sub">
            {next.durationMin ? `${next.durationMin}분` : '시간 자유'}
            {todays.length > 1 ? `, 오늘 ${todays.length}개 중 ${doneToday.length}개 완료` : ''}
          </p>
          <div className="hero-actions">
            {nextVideo ? (
              <button className="btn go" onClick={() => onPlay(nextVideo.id, next.id)}>
                <IconPlay /> 시작하기
              </button>
            ) : null}
            <button
              className={`btn ${nextVideo ? 'on-dark' : 'go'}`}
              onClick={() => {
                store.update(next.id, { status: 'done', completedAt: Date.now() });
                toast('수고했어요! 완료로 기록했어요');
              }}
            >
              <IconCheck /> 완료
            </button>
          </div>
        </>
      ) : doneToday.length ? (
        <>
          <span className="hero-kicker">TODAY&apos;S CLASS</span>
          <h2 className="hero-title">오늘 운동 완료</h2>
          <p className="hero-sub">
            {doneToday.length}개, {doneToday.reduce((a, s) => a + (s.durationMin ?? 0), 0)}분
            {streak > 1 ? `, ${streak}일 연속` : ''}
          </p>
          <div className="hero-actions">
            <button className="btn on-dark" onClick={onAdd}>
              <IconPlus /> 하나 더 추가
            </button>
          </div>
        </>
      ) : (
        <>
          <span className="hero-kicker">TODAY&apos;S CLASS</span>
          <h2 className="hero-title">아직 예약한 운동이 없어요</h2>
          <p className="hero-sub">오늘 할 운동을 예약하면 가족에게도 보여요.</p>
          <div className="hero-actions">
            <button className="btn go" onClick={onAdd}>
              <IconPlus /> 운동 예약하기
            </button>
          </div>
        </>
      )}
    </section>
  );
}

/** iPhone Safari에서 홈 화면에 추가하지 않았을 때 안내 */
export function InstallTip() {
  const [hide, setHide] = useState(false);
  if (hide || isDemoBuild || !isIOS() || isStandalone()) return null;
  return (
    <div className="install-tip">
      <IconShare />
      <p>
        Safari 아래쪽 <b>공유</b> 버튼 → <b>홈 화면에 추가</b>를 누르면 앱처럼 쓸 수 있고, 영상도 안정적으로 보관돼요.
      </p>
      <button className="link" onClick={() => setHide(true)}>
        닫기
      </button>
    </div>
  );
}

/** 홈 '새 소식': 내 기록에 온 리액션·코멘트 */
export function NewsSection({ onAll }: { onAll: () => void }) {
  const store = useStore();
  const mine = useMySessions();
  const members = useMembers();
  const social = useSocial();
  const { unread } = useActivity(social ?? { reactions: [], comments: [] }, store.me.uid);
  const [openSid, setOpenSid] = useState<string | null>(null);
  const openSession = openSid ? mine.find((s) => s.id === openSid) : undefined;
  if (!social) return null;
  return (
    <>
      {unread.length > 0 && (
        <NewsCard
          unread={unread}
          members={members}
          sessions={mine}
          onOpen={(s) => {
            markSeen(store.me.uid);
            setOpenSid(s.id);
          }}
          onAll={onAll}
        />
      )}
      {openSession && <SessionSheet s={openSession} data={social} members={members} onClose={() => setOpenSid(null)} />}
    </>
  );
}

/** 다가오는 예약 3개 */
export function UpcomingCard({ onOpen }: { onOpen?: () => void }) {
  const mine = useMySessions();
  const today = todayStr();
  const upcoming = mine
    .filter((s) => s.date > today && s.status === 'planned')
    .sort((a, b) => (a.date === b.date ? byTime(a, b) : a.date.localeCompare(b.date)))
    .slice(0, 3);
  return (
    <section className="card" aria-label="다가오는 운동">
      <div className="card-head">
        <h2>다가오는 운동</h2>
        {onOpen && (
          <button className="link" onClick={onOpen}>
            스케줄 보기
          </button>
        )}
      </div>
      {upcoming.length === 0 ? (
        <p className="hint">예약한 운동이 없어요. 스케줄에서 날짜와 시간을 골라 미리 예약해 두세요.</p>
      ) : (
        <ul className="up-list">
          {upcoming.map((s) => (
            <li key={s.id}>
              <span className="up-when">
                <span className="up-day">{dayLabel(s.date, today)}</span>
                <span className="up-time num">{s.plannedTime ?? ''}</span>
              </span>
              <span className="up-what">
                <span className="up-title">{s.title}</span>
                <TypeBadge type={s.type} size="sm" />
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** 이번 주 내 목표와 요일별 완료 */
export function WeekGoalCard() {
  const store = useStore();
  const myColor = useMyColor();
  const mine = useMySessions();
  const today = todayStr();
  const ws = weekStart(today);
  const week = weekDays(ws);
  const goal = store.me.weeklyGoal ?? DEFAULT_WEEKLY_GOAL;
  const weekDone = mine.filter((s) => s.status === 'done' && s.date >= ws && s.date <= week[6]);
  return (
    <section className="card week-goal" aria-label="이번 주 목표">
      <div className="card-head">
        <h2>이번 주 목표</h2>
        <span className="goal-count">
          <span className="num">{weekDone.length}</span>
          <span className="of">/ {goal}회</span>
        </span>
      </div>
      <GoalBar done={weekDone.length} goal={goal} color={myColor} />
      <ol className="week-dots" aria-label="요일별 운동">
        {week.map((d) => {
          const done = weekDone.filter((s) => s.date === d);
          const t = done.find((s) => s.type)?.type;
          const planned = mine.some((s) => s.date === d && s.status === 'planned');
          return (
            <li key={d} className={d === today ? 'is-today' : ''}>
              <span className="wd">{weekdayKo(d)}</span>
              <span
                className={`wdot ${done.length ? 'done' : planned ? 'plan' : ''}`}
                style={done.length ? textFill(t ? TYPE_META[t].color : myColor) : undefined}
              >
                {done.length ? <IconCheck /> : dayNum(d)}
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** 가족 팀 이번 주 한눈에 */
export function TeamMini({ onOpen }: { onOpen: () => void }) {
  const members = useMembers();
  const today = todayStr();
  const ws = weekStart(today);
  const week = weekDays(ws);
  const familyWeek = useSessionsFrom(ws);
  const team = members
    .map((m) => ({ m, count: familyWeek.filter((s) => s.uid === m.uid && s.status === 'done' && s.date <= week[6]).length }))
    .sort((a, b) => b.count - a.count);
  if (members.length < 2) return null;
  return (
    <button className="card team-mini" onClick={onOpen} aria-label="가족 팀 순위 보기">
      <div className="card-head">
        <h2>가족 팀 이번 주</h2>
        <IconChevron />
      </div>
      <ul>
        {team.slice(0, 4).map(({ m, count }) => (
          <li key={m.uid}>
            <Avatar name={m.name} color={m.color} photo={avatarSrc(m)} size={28} />
            <span className="tm-name">{m.name}</span>
            <span className="mcard-bar tm-bar" aria-hidden="true">
              <span style={{ width: `${Math.min(100, (count / Math.max(1, m.weeklyGoal ?? DEFAULT_WEEKLY_GOAL)) * 100)}%` }} />
            </span>
            <span className="tm-count num">
              {count}/{m.weeklyGoal ?? DEFAULT_WEEKLY_GOAL}
            </span>
          </li>
        ))}
      </ul>
    </button>
  );
}

/** 홈: 인사 · 오늘의 운동 · 새 소식 · 이번 주 목표 · 다가오는 운동 · 가족 팀 */
export function Home({ onPlay, goTab }: { onPlay: (videoId: string, sessionId?: string) => void; goTab: (t: 'schedule' | 'team') => void }) {
  const store = useStore();
  const today = todayStr();
  const [adding, setAdding] = useState(false);
  return (
    <div className="screen home">
      <header className="home-head">
        <p className="eyebrow">TODAY</p>
        <h1>{store.me.name}님, 오늘도 움직여 볼까요?</h1>
        <p className="greet">{longKo(today)}</p>
      </header>
      <InstallTip />
      <NotifyTip />
      <TodayHero onPlay={onPlay} onAdd={() => setAdding(true)} />
      <NewsSection onAll={() => goTab('team')} />
      <WeekGoalCard />
      <UpcomingCard onOpen={() => goTab('schedule')} />
      <TeamMini onOpen={() => goTab('team')} />
      {adding && <AddSession date={today} onClose={() => setAdding(false)} />}
    </div>
  );
}
