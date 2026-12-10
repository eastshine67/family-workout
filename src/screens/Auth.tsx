import { useState } from 'react';
import { MEMBER_COLORS } from '../lib/types';
import { login, resetPassword, type Cloud } from '../lib/store/cloud';

function authMessage(code: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
    case 'auth/invalid-email':
      return '이메일 또는 비밀번호가 맞지 않아요.';
    case 'auth/too-many-requests':
      return '시도가 너무 많았어요. 잠시 뒤 다시 해 보세요.';
    case 'auth/network-request-failed':
      return '인터넷 연결을 확인해 주세요.';
    default:
      return '로그인하지 못했어요. 다시 시도해 주세요.';
  }
}

export function Login({ cloud }: { cloud: Cloud }) {
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await login(cloud, email, pw);
    } catch (x) {
      setErr(authMessage((x as { code?: string }).code ?? ''));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="gate">
      <div className="gate-mark" aria-hidden="true">
        <span style={{ background: MEMBER_COLORS[0] }} />
        <span style={{ background: MEMBER_COLORS[1] }} />
        <span style={{ background: MEMBER_COLORS[2] }} />
        <span style={{ background: MEMBER_COLORS[3] }} />
      </div>
      <h1>우리 가족 운동</h1>
      <p className="gate-sub">가족 계정으로 로그인하세요.</p>
      <form onSubmit={submit} className="gate-form">
        <label className="field">
          <span>이메일</span>
          <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required />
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
              setMsg('비밀번호 재설정 메일을 보냈어요.');
            } catch (x) {
              setErr(authMessage((x as { code?: string }).code ?? ''));
            }
          }}
        >
          비밀번호를 잊었어요
        </button>
      </form>
      <p className="gate-foot">계정은 가족 관리자가 만들어 줍니다.</p>
    </div>
  );
}

export function ProfileSetup({ onSave, sub }: { onSave: (name: string, color: string) => Promise<void> | void; sub: string }) {
  const [name, setName] = useState('');
  const [color, setColor] = useState(MEMBER_COLORS[0]);
  const [err, setErr] = useState('');
  return (
    <div className="gate">
      <h1>반가워요</h1>
      <p className="gate-sub">{sub}</p>
      <form
        className="gate-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!name.trim()) return;
          try {
            await onSave(name.trim(), color);
          } catch {
            setErr('저장하지 못했어요. 가족 목록에 등록된 계정인지 확인해 주세요.');
          }
        }}
      >
        <label className="field">
          <span>가족에게 보일 이름</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 동엽, 엄마" maxLength={12} autoFocus />
        </label>
        <p className="field-label">내 색</p>
        <div className="swatches" role="radiogroup" aria-label="내 색">
          {MEMBER_COLORS.map((c) => (
            <button
              type="button"
              key={c}
              role="radio"
              aria-checked={c === color}
              aria-label={`색 ${c}`}
              className={`swatch ${c === color ? 'on' : ''}`}
              style={{ background: c }}
              onClick={() => setColor(c)}
            />
          ))}
        </div>
        {err && <p className="err">{err}</p>}
        <button className="btn primary block" disabled={!name.trim()}>
          시작하기
        </button>
      </form>
    </div>
  );
}

export function Denied({ email, onSignOut }: { email: string | null; onSignOut: () => void }) {
  return (
    <div className="gate">
      <h1>가족 목록에 없는 계정이에요</h1>
      <p className="gate-sub">
        {email} 계정은 아직 접근이 허용되지 않았어요. 가족 관리자에게 이 이메일을 가족 목록(Firestore 보안 규칙)에 추가해 달라고 하세요.
      </p>
      <button className="btn block" onClick={onSignOut}>
        다른 계정으로 로그인
      </button>
    </div>
  );
}

export function Splash() {
  return (
    <div className="gate splash" aria-busy="true">
      <div className="gate-mark" aria-hidden="true">
        <span style={{ background: MEMBER_COLORS[0] }} />
        <span style={{ background: MEMBER_COLORS[1] }} />
        <span style={{ background: MEMBER_COLORS[2] }} />
        <span style={{ background: MEMBER_COLORS[3] }} />
      </div>
    </div>
  );
}
