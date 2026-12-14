import type { User } from 'firebase/auth';
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { IconCalendar, IconFamily, IconGear, IconHome, IconStats, IconVideo } from './components/Icons';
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
import { Family } from './screens/Family';
import { Player } from './screens/Player';
import { Settings } from './screens/Settings';
import { Stats } from './screens/Stats';
import { Home } from './screens/Home';
import { Schedule } from './screens/Schedule';
import { Videos } from './screens/Videos';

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
        sub="이름을 정하고 원하면 프로필 사진도 골라 주세요."
        onSave={(name, photo) => {
          const m = saveLocalProfile({ name, photo });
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
        sub="가족에게 보일 이름을 정하고, 원하면 프로필 사진도 골라 주세요."
        onSave={(name, photo) => saveCloudProfile(cloud, user.uid, { name, photo })}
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

const EMPTY_SOCIAL = { reactions: [], comments: [] };

function Shell() {
  const store = useStore();
  const myColor = useMyColor();
  const [tab, setTab] = useState<Tab>('home');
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

  return (
    <div className="app" style={{ ['--member' as string]: myColor }}>
      <header className="topbar">
        <span className="brand">
          <Avatar name={store.me.name} color={myColor} photo={store.me.photo} size={32} />
          {APP_NAME}
        </span>
        <button className="icon-btn" aria-label="설정" onClick={() => setSettings(true)}>
          <IconGear />
        </button>
      </header>

      <main className="main">
        {isDemoBuild && (
          <p className="demo-note demo-top">미리보기 버전이에요. 여기서 입력한 내용은 이 화면에만 잠시 저장돼요.</p>
        )}
        {tab === 'home' && <Home onPlay={openPlayer} goTab={setTab} />}
        {tab === 'schedule' && <Schedule onPlay={openPlayer} />}
        {tab === 'videos' && <Videos onPlay={openPlayer} />}
        {tab === 'team' && <Family onOpenSettings={() => setSettings(true)} />}
        {tab === 'records' && <Stats />}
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
