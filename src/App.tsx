import type { User } from 'firebase/auth';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { IconCalendar, IconChevron, IconCloud, IconFamily, IconHome, IconPhone, IconStats, IconVideo } from './components/Icons';
import { Avatar, ToastProvider } from './components/ui';
import { getFirebaseConfig, isDemoBuild, type FirebaseWebConfig } from './lib/config';
import {
  cloudSignOut,
  createCloudStore,
  createCloudVideos,
  initCloud,
  saveCloudProfile,
  watchAuth,
  watchProfile,
  type Cloud,
  type ProfileState
} from './lib/store/cloud';
import { useActivity } from './lib/social';
import { StoreProvider, useSocial, useStore, useMyColor } from './lib/store/context';
import { createLocalStore, getLocalProfile, saveLocalProfile, seedDemo } from './lib/store/local';
import { type Member } from './lib/types';
import { attachRemote } from './lib/videos/library';
import { APP_NAME, AuthScreen, JoinFamily, ProfileSetup, Splash } from './screens/Auth';
import { ScheduleScreen } from './screens/Book';
import { Home } from './screens/Home';
import { Player } from './screens/Player';
import { Settings } from './screens/Settings';
import { Stats } from './screens/Stats';
import { TeamScreen } from './screens/Track';
import { Videos } from './screens/Videos';
import { avatarSrc } from './lib/characters';

export default function App() {
  const config = useMemo(getFirebaseConfig, []);
  return <ToastProvider>{config ? <CloudRoot config={config} /> : <LocalRoot />}</ToastProvider>;
}

/* ---------- 로컬 모드: 이 기기에만 저장 ---------- */
function LocalRoot() {
  const [profile, setProfile] = useState<Member | null>(getLocalProfile);
  if (!profile)
    return (
      <ProfileSetup
        uid="local-me"
        sub="이름을 정하고 원하면 프로필 캐릭터나 사진도 골라 주세요."
        onSave={(name, photo, character) => {
          const m = saveLocalProfile({ name, photo, character });
          if (isDemoBuild) seedDemo(m);
          setProfile(m);
        }}
      />
    );
  return <LocalShell profile={profile} />;
}

function LocalShell({ profile }: { profile: Member }) {
  const store = useMemo(() => createLocalStore({ ...profile }), [profile]);
  return (
    <StoreProvider value={store}>
      <Shell />
    </StoreProvider>
  );
}

/* ---------- 가족 공유 모드(Firebase) ---------- */
function CloudRoot({ config }: { config: FirebaseWebConfig }) {
  const cloud = useMemo(() => initCloud(config), [config]);
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [signingUp, setSigningUp] = useState(false);
  useEffect(() => watchAuth(cloud, setUser), [cloud]);
  if (user === undefined) return <Splash />;
  // 가입 처리 중에는 계정이 먼저 생겨도 가입 화면을 유지(오류 안내가 사라지지 않게)
  if (!user || signingUp) return <AuthScreen cloud={cloud} onBusy={setSigningUp} />;
  return <CloudUser key={user.uid} cloud={cloud} user={user} />;
}

function CloudUser({ cloud, user }: { cloud: Cloud; user: User }) {
  const [profile, setProfile] = useState<ProfileState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => watchProfile(cloud, user.uid, setProfile), [cloud, user.uid, attempt]);
  const member = profile.kind === 'ok' ? profile.member : null;
  // 영상 서비스는 로그인한 사람마다 하나(프로필이 바뀌어도 올리던 영상이 끊기지 않게)
  const videos = useMemo(() => createCloudVideos(cloud, user.uid), [cloud, user.uid]);
  const store = useMemo(
    () => (member ? createCloudStore(cloud, user, { ...member }, videos) : null),
    // 이름·사진·목표가 바뀌면 새로 만든다
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [cloud, user.uid, videos, member?.name, member?.photo, member?.weeklyGoal]
  );

  if (profile.kind === 'loading') return <Splash />;
  if (profile.kind === 'denied')
    return (
      <JoinFamily
        cloud={cloud}
        uid={user.uid}
        email={user.email}
        onJoined={() => {
          setProfile({ kind: 'loading' });
          setAttempt((a) => a + 1);
        }}
        onSignOut={() => cloudSignOut(cloud)}
      />
    );
  if (profile.kind === 'missing' || !store)
    return (
      <ProfileSetup
        uid={user.uid}
        sub="가족에게 보일 이름을 정하고, 원하면 프로필 캐릭터나 사진도 골라 주세요."
        onSave={(name, photo, character) => saveCloudProfile(cloud, user.uid, { name, photo, character })}
      />
    );
  return (
    <StoreProvider value={store}>
      <Shell />
    </StoreProvider>
  );
}

/* ---------- 공통 화면 틀 ---------- */
type Tab = 'home' | 'schedule' | 'videos' | 'team' | 'records';

const TABS: { id: Tab; label: string; Icon: typeof IconHome }[] = [
  { id: 'home', label: '홈', Icon: IconHome },
  { id: 'schedule', label: '스케줄', Icon: IconCalendar },
  { id: 'videos', label: '영상', Icon: IconVideo },
  { id: 'team', label: '가족 팀', Icon: IconFamily },
  { id: 'records', label: '기록', Icon: IconStats }
];

/** 알림 주소(?tab=…&date=…) → 열 화면 */
function linkTarget(href: string): { tab: Tab; date?: string } | null {
  try {
    const u = new URL(href, window.location.origin);
    const t = u.searchParams.get('tab');
    const ok: Tab[] = ['home', 'schedule', 'videos', 'team', 'records'];
    if (!t || !ok.includes(t as Tab)) return null;
    const d = u.searchParams.get('date');
    return { tab: t as Tab, date: d && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : undefined };
  } catch {
    return null;
  }
}

/** 인터넷 연결 여부(iPhone이 알려 주는 online/offline) */
function useOnline(): boolean {
  const [on, setOn] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  useEffect(() => {
    const up = () => setOn(true);
    const down = () => setOn(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);
  return on;
}

/** 머리의 연결 상태 알약: 초록 점 = 가족 서버 연결, 노란 점 = 인터넷 끊김 또는 이 iPhone에만 저장 */
function SyncPill({ cloud }: { cloud: boolean }) {
  const online = useOnline();
  const ok = cloud && online;
  const label = !cloud ? '이 iPhone에만 저장 중' : online ? '가족 서버와 연결됨' : '인터넷이 끊겨 이 iPhone에 임시 저장 중';
  return (
    <span className={`sync-pill ${ok ? 'ok' : 'warn'}`} role="status" aria-label={label} title={label}>
      <span className="sync-dot" aria-hidden="true" />
      {ok ? <IconCloud aria-hidden="true" /> : <IconPhone aria-hidden="true" />}
    </span>
  );
}

const EMPTY_SOCIAL = { reactions: [], comments: [] };

function Shell() {
  const store = useStore();
  const myColor = useMyColor();
  // 알림을 눌러 열린 주소(?tab=schedule&date=…)면 그 화면으로 시작
  const [tab, setTab] = useState<Tab>(() => linkTarget(window.location.href)?.tab ?? 'home');
  const [scheduleDate, setScheduleDate] = useState<string | null>(() => linkTarget(window.location.href)?.date ?? null);
  const [player, setPlayer] = useState<{ videoId: string; sessionId?: string } | null>(null);
  const [settings, setSettings] = useState(false);
  const openPlayer = useCallback((videoId: string, sessionId?: string) => setPlayer({ videoId, sessionId }), []);
  const closePlayer = useCallback(() => setPlayer(null), []);
  const closeSettings = useCallback(() => setSettings(false), []);
  const remote = store.videos ?? null;
  const uid = store.me.uid;
  const social = useSocial();
  const { unread } = useActivity(social ?? EMPTY_SOCIAL, uid);

  // 가족 서버 영상 목록 연결. 미리보기 빌드는 가짜 서버로 화면 흐름을 보여 준다.
  useLayoutEffect(() => {
    if (remote) return attachRemote(remote);
    if (!isDemoBuild) return attachRemote(null);
    let alive = true;
    let off = () => {};
    void import('./lib/videos/remote-mock').then((m) => {
      if (alive) off = attachRemote(m.createMockVideos(uid));
    });
    return () => {
      alive = false;
      off();
    };
  }, [remote, uid]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);

  // 주소의 ?tab= 은 한 번 쓰고 지운다. 앱이 열려 있을 때 알림을 누르면 서비스 워커가 알려 준다
  useEffect(() => {
    if (window.location.search) history.replaceState(null, '', window.location.pathname);
    if (!('serviceWorker' in navigator)) return;
    const onMsg = (e: MessageEvent) => {
      if (e.data?.type !== 'fw-open') return;
      const t = linkTarget(String(e.data.url));
      if (!t) return;
      setPlayer(null);
      setSettings(false);
      if (t.date) setScheduleDate(t.date);
      setTab(t.tab);
    };
    navigator.serviceWorker.addEventListener('message', onMsg);
    return () => navigator.serviceWorker.removeEventListener('message', onMsg);
  }, []);

  return (
    <div className="app" style={{ ['--member' as string]: myColor }}>
      <header className="topbar appbar">
        <span className="brand">
          <span className="brand-name">{APP_NAME}</span>
          <span className="brand-sub">가족 전용 클래스 예약 &amp; <span className="nowrap">At-Home</span> 가이드</span>
        </span>
        <SyncPill cloud={store.mode === 'cloud' || isDemoBuild} />
        <button className="profile-pill" aria-label={`${store.me.name} 프로필과 설정`} onClick={() => setSettings(true)}>
          <Avatar name={store.me.name} color={myColor} photo={avatarSrc(store.me)} size={32} />
          <span className="pp-name">{store.me.name}</span>
          <IconChevron dir="down" />
        </button>
      </header>

      <main className="main">
        {tab === 'home' && <Home onPlay={openPlayer} goTab={setTab} />}
        {tab === 'schedule' && <ScheduleScreen key={scheduleDate ?? 'today'} onPlay={openPlayer} initialDate={scheduleDate ?? undefined} />}
        {tab === 'videos' && <Videos onPlay={openPlayer} />}
        {tab === 'team' && <TeamScreen onOpenSettings={() => setSettings(true)} />}
        {tab === 'records' && <Stats />}
        {isDemoBuild && (
          <p className="demo-note demo-bottom">미리보기 버전이에요. 여기서 입력한 내용은 이 화면에만 잠시 저장돼요.</p>
        )}
      </main>

      <nav className="tabbar" aria-label="화면">
        {TABS.map(({ id, label, Icon }) => (
          <button
            key={id}
            className={tab === id ? 'on' : ''}
            aria-current={tab === id ? 'page' : undefined}
            aria-label={id === 'team' && unread.length ? `${label}, 새 소식 ${unread.length}개` : undefined}
            onClick={() => setTab(id)}
          >
            <span className="tab-icon">
              <Icon />
              {id === 'team' && unread.length > 0 && <span className="tab-dot" aria-hidden="true" />}
            </span>
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {player && <Player videoId={player.videoId} sessionId={player.sessionId} onClose={closePlayer} />}
      {settings && <Settings onClose={closeSettings} />}
    </div>
  );
}
