import { useState } from 'react';
import { AvatarPicker } from '../components/ui';
import { InviteCodeError, joinFamily, login, resetPassword, signUp, type Cloud } from '../lib/store/cloud';
import { MEMBER_COLORS, autoColor } from '../lib/types';

export const APP_NAME = '우리 가족 운동앱';
const NAME_PLACEHOLDER = '예: 동엽, 지민';

function authMessage(e: unknown): string {
  if (e instanceof InviteCodeError) return '초대 코드가 맞지 않아요. 가족 관리자에게 받은 코드를 다시 확인해 주세요.';
  const code = (e as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return '이메일 또는 비밀번호가 맞지 않아요.';
    case 'auth/invalid-email':
      return '이메일 주소 형식을 확인해 주세요.';
    case 'auth/email-already-in-use':
      return '이미 가입된 이메일이에요. 로그인 탭에서 로그인해 주세요.';
    case 'auth/weak-password':
      return '비밀번호는 6자 이상이어야 해요.';
    case 'auth/too-many-requests':
      return '시도가 너무 많았어요. 잠시 뒤 다시 해 보세요.';
    case 'auth/network-request-failed':
    case 'unavailable':
    case 'timeout':
      return '인터넷 연결을 확인해 주세요.';
    case 'auth/operation-not-allowed':
      return 'Firebase에서 이메일/비밀번호 로그인이 꺼져 있어요. 관리자에게 알려 주세요.';
    default:
      return '처리하지 못했어요. 다시 시도해 주세요.';
  }
}

function Mark() {
  return (
    <div className="gate-mark" aria-hidden="true">
      <svg viewBox="0 0 48 48" width="48" height="48">
        <circle cx="24" cy="24" r="17" fill="none" stroke="currentColor" strokeWidth="4" />
        <path d="M16.5 24.5l5 5 10-10.5" fill="none" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
}

/** 초록 윗부분(마크·제목·설명) + 흰 아랫부분(입력)으로 된 카드 */
function GateCard({ title, sub, top, children, busy }: { title: string; sub?: string; top?: React.ReactNode; children?: React.ReactNode; busy?: boolean }) {
  return (
    <div className={`gate ${busy ? 'splash' : ''}`} aria-busy={busy || undefined}>
      <div className="gate-card">
        <div className="gate-top">
          <Mark />
          <h1>{title}</h1>
          {sub && <p className="gate-sub">{sub}</p>}
          {top}
        </div>
        {children && <div className="gate-body">{children}</div>}
      </div>
    </div>
  );
}

/* ---------- 로그인 / 가입하기 ---------- */
export function AuthScreen({ cloud, onBusy }: { cloud: Cloud; onBusy: (b: boolean) => void }) {
  const [tab, setTab] = useState<'login' | 'signup'>('login');
  return (
    <GateCard
      title={APP_NAME}
      sub={tab === 'login' ? '가족 계정으로 로그인해 오늘의 운동을 예약하고 시청하세요.' : '가족 초대 코드가 있어야 가입할 수 있어요.'}
      top={
        <div className="seg auth-tabs" role="tablist" aria-label="로그인 또는 가입">
          <button role="tab" aria-selected={tab === 'login'} className={tab === 'login' ? 'on' : ''} onClick={() => setTab('login')}>
            로그인
          </button>
          <button role="tab" aria-selected={tab === 'signup'} className={tab === 'signup' ? 'on' : ''} onClick={() => setTab('signup')}>
            가입하기
          </button>
        </div>
      }
    >
      {tab === 'login' ? <LoginForm cloud={cloud} /> : <SignUpForm cloud={cloud} onBusy={onBusy} />}
    </GateCard>
  );
}

function LoginForm({ cloud }: { cloud: Cloud }) {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  return (
    <form
      className="gate-form"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setErr('');
        try {
          await login(cloud, email, pw);
        } catch (x) {
          setErr(authMessage(x));
        } finally {
          setBusy(false);
        }
      }}
    >
      <label className="field">
        <span>이메일(ID)</span>
        <input type="email" autoComplete="username" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label className="field">
        <span>비밀번호</span>
        <input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} required />
      </label>
      {err && <p className="err">{err}</p>}
      {msg && <p className="hint">{msg}</p>}
      <button className="btn primary block" disabled={busy}>
        {busy ? '로그인 중…' : '로그인'}
      </button>
      <button
        type="button"
        className="link"
        onClick={async () => {
          if (!email) return setErr('이메일을 먼저 입력하세요.');
          try {
            await resetPassword(cloud, email);
            setErr('');
            setMsg('비밀번호 재설정 메일을 보냈어요. 메일함을 확인해 주세요.');
          } catch (x) {
            setErr(authMessage(x));
          }
        }}
      >
        비밀번호를 잊었어요
      </button>
    </form>
  );
}

function SignUpForm({ cloud, onBusy }: { cloud: Cloud; onBusy: (b: boolean) => void }) {
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [name, setName] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [character, setCharacter] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const mismatch = pw2.length > 0 && pw !== pw2;

  return (
    <form
      className="gate-form"
      onSubmit={async (e) => {
        e.preventDefault();
        if (pw.length < 6) return setErr('비밀번호는 6자 이상이어야 해요.');
        if (pw !== pw2) return setErr('비밀번호 확인이 일치하지 않아요.');
        if (!name.trim()) return setErr('가족에게 보일 이름을 입력해 주세요.');
        setBusy(true);
        onBusy(true);
        setErr('');
        try {
          await signUp(cloud, { email, password: pw, code, name: name.trim(), photo, character });
        } catch (x) {
          setErr(authMessage(x));
        } finally {
          setBusy(false);
          onBusy(false);
        }
      }}
    >
      <label className="field">
        <span>가족 초대 코드</span>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="가족 관리자에게 받은 코드"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          required
        />
      </label>
      <label className="field">
        <span>이메일(ID)</span>
        <input type="email" autoComplete="username" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      </label>
      <label className="field">
        <span>비밀번호(6자 이상)</span>
        <input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} minLength={6} required />
      </label>
      <label className="field">
        <span>비밀번호 확인</span>
        <input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required />
      </label>
      {mismatch && <p className="err">비밀번호가 서로 달라요.</p>}
      <label className="field">
        <span>가족에게 보일 이름</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder={NAME_PLACEHOLDER} maxLength={12} required />
      </label>
      <div className="field">
        <span>프로필 모습(선택)</span>
        <AvatarPicker
          character={character}
          photo={photo}
          onChange={(v) => {
            setCharacter(v.character);
            setPhoto(v.photo);
          }}
          name={name}
          color={MEMBER_COLORS[0]}
        />
      </div>
      {err && <p className="err">{err}</p>}
      <button className="btn primary block" disabled={busy || mismatch}>
        {busy ? '가입하는 중…' : '가입하기'}
      </button>
    </form>
  );
}

/* ---------- 프로필 만들기(이 기기 모드, 또는 가입은 됐지만 프로필이 없을 때) ---------- */
export function ProfileSetup({
  onSave,
  sub,
  uid
}: {
  onSave: (name: string, photo: string | null, character: string | null) => Promise<void> | void;
  sub: string;
  uid: string;
}) {
  const [name, setName] = useState('');
  const [photo, setPhoto] = useState<string | null>(null);
  const [character, setCharacter] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <GateCard title="반가워요" sub={sub}>
      <form
        className="gate-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          setBusy(true);
          try {
            await onSave(name.trim(), photo, character);
          } catch {
            setErr('저장하지 못했어요. 인터넷 연결을 확인해 주세요.');
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="field">
          <span>가족에게 보일 이름</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder={NAME_PLACEHOLDER} maxLength={12} autoFocus />
        </label>
        <div className="field">
          <span>프로필 모습(선택)</span>
          <AvatarPicker
            character={character}
            photo={photo}
            onChange={(v) => {
              setCharacter(v.character);
              setPhoto(v.photo);
            }}
            name={name}
            color={autoColor(uid)}
          />
        </div>
        {err && <p className="err">{err}</p>}
        <button className="btn primary block" disabled={!name.trim() || busy}>
          {busy ? '저장하는 중…' : '시작하기'}
        </button>
      </form>
    </GateCard>
  );
}

/* ---------- 가족 등록이 안 된 계정: 초대 코드 입력 ---------- */
export function JoinFamily({
  cloud,
  uid,
  email,
  onJoined,
  onSignOut
}: {
  cloud: Cloud;
  uid: string;
  email: string | null;
  onJoined: () => void;
  onSignOut: () => void;
}) {
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <GateCard
      title="가족 초대 코드를 입력해 주세요"
      sub={`${email} 계정은 아직 가족으로 등록되지 않았어요. 가족 관리자에게 받은 코드를 입력하면 바로 함께 쓸 수 있어요.`}
    >
      <form
        className="gate-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr('');
          try {
            await joinFamily(cloud, uid, code);
            onJoined();
          } catch (x) {
            setErr(authMessage(x));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="field">
          <span>가족 초대 코드</span>
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            required
          />
        </label>
        {err && <p className="err">{err}</p>}
        <button className="btn primary block" disabled={busy}>
          {busy ? '확인하는 중…' : '가족으로 등록'}
        </button>
        <button type="button" className="link" onClick={onSignOut}>
          다른 계정으로 로그인
        </button>
      </form>
    </GateCard>
  );
}

export function Splash() {
  return (
    <GateCard title={APP_NAME} busy />
  );
}
