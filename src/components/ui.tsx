import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { TYPE_META, WORKOUT_TYPES, textFill, type WorkoutType } from '../lib/types';
import { IconCheck, IconClose, IconPlus } from './Icons';
import { CHARACTERS, charSrc } from '../lib/characters';

/* ---------- Sheet: 아래에서 올라오는 패널 ---------- */
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={ref}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="닫기">
            <IconClose />
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

/* ---------- Toast ---------- */
const ToastCtx = createContext<(msg: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState<string | null>(null);
  const timer = useRef<number>();
  const show = useCallback((m: string) => {
    setMsg(m);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMsg(null), 2600);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className="toast-zone" aria-live="polite">
        {msg && <div className="toast">{msg}</div>}
      </div>
    </ToastCtx.Provider>
  );
}

/* ---------- 운동 유형 배지 ---------- */
export function TypeBadge({ type, size = 'md' }: { type?: WorkoutType | null; size?: 'sm' | 'md' }) {
  if (!type) return null;
  const m = TYPE_META[type];
  return (
    <span className={`type-badge ${size}`} style={{ ['--type' as string]: m.color }}>
      <span className="type-dot" aria-hidden="true" />
      {m.label}
    </span>
  );
}

/* ---------- 유형 선택 칩 ---------- */
export function TypePicker({ value, onChange, allowNone = true }: { value: WorkoutType | null; onChange: (t: WorkoutType | null) => void; allowNone?: boolean }) {
  return (
    <div className="type-picker" role="radiogroup" aria-label="운동 유형">
      {allowNone && (
        <button type="button" role="radio" aria-checked={value === null} className={`chip-btn ${value === null ? 'on' : ''}`} onClick={() => onChange(null)}>
          미지정
        </button>
      )}
      {WORKOUT_TYPES.map((t) => (
        <button
          type="button"
          key={t}
          role="radio"
          aria-checked={value === t}
          className={`chip-btn ${value === t ? 'on' : ''}`}
          style={{ ['--type' as string]: TYPE_META[t].color }}
          onClick={() => onChange(t)}
        >
          <span className="type-dot" aria-hidden="true" />
          {TYPE_META[t].label}
        </button>
      ))}
    </div>
  );
}

/* ---------- 주간 목표 칸 ---------- */
export function GoalBar({ done, goal, color }: { done: number; goal: number; color: string }) {
  const n = Math.max(goal, 1);
  return (
    <span className="goal-bar" role="img" aria-label={`주간 목표 ${goal}회 중 ${done}회`}>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={i < done ? 'on' : ''} style={i < done ? { background: color } : undefined} />
      ))}
      {done > n && <span className="goal-extra num">+{done - n}</span>}
    </span>
  );
}

export function Avatar({ name, color, photo, size = 32 }: { name: string; color: string; photo?: string | null; size?: number }) {
  if (photo) {
    return <img className="avatar avatar-img" src={photo} alt="" width={size} height={size} style={{ width: size, height: size, borderColor: color }} />;
  }
  return (
    <span className="avatar" style={{ ...textFill(color), width: size, height: size, fontSize: size * 0.45 }} aria-hidden="true">
      {name.slice(0, 1)}
    </span>
  );
}

/* ---------- 프로필 사진 고르기 ---------- */
export function PhotoPicker({
  value,
  onChange,
  name,
  color
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  name: string;
  color: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <div className="photo-picker">
      <button type="button" className="photo-preview" onClick={() => ref.current?.click()} aria-label={value ? '프로필 사진 바꾸기' : '프로필 사진 고르기'}>
        <Avatar name={name || '?'} color={color} photo={value} size={88} />
        <span className="photo-badge" aria-hidden="true">
          +
        </span>
      </button>
      <div className="photo-actions">
        <button type="button" className="btn" disabled={busy} onClick={() => ref.current?.click()}>
          {busy ? '사진 처리 중…' : value ? '사진 바꾸기' : '사진 고르기'}
        </button>
        {value && (
          <button type="button" className="link" onClick={() => onChange(null)}>
            사진 지우기
          </button>
        )}
        {err && <p className="err">{err}</p>}
      </div>
      <input
        ref={ref}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setBusy(true);
          setErr('');
          try {
            const { fileToAvatar } = await import('../lib/photo');
            onChange(await fileToAvatar(f));
          } catch {
            setErr('이 사진은 읽을 수 없어요. 다른 사진을 골라 주세요.');
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}

/* ---------- 색 점 ---------- */
export function Dot({ color, size = 10 }: { color: string; size?: number }) {
  return <span className="dot" style={{ background: color, width: size, height: size }} />;
}

export function fmtBytes(n: number): string {
  if (n >= 1e9) return `${(n / 1e9).toFixed(2)}GB`;
  if (n >= 1e6) return `${Math.round(n / 1e6)}MB`;
  return `${Math.round(n / 1e3)}KB`;
}

export function isStandalone(): boolean {
  return (
    (navigator as unknown as { standalone?: boolean }).standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches
  );
}

export function isIOS(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
}

// ---------- 시작 시간: 오전 8시 ~ 오후 10시, 1시간 단위 ----------

export const SLOT_HOURS = Array.from({ length: 15 }, (_, i) => i + 8);

export const hhmm = (h: number) => `${String(h).padStart(2, '0')}:00`;

/** 8 → "오전 8시", 12 → "오후 12시", 22 → "오후 10시" */
export function hourKo(h: number): string {
  if (h < 12) return `오전 ${h}시`;
  if (h === 12) return '오후 12시';
  return `오후 ${h - 12}시`;
}

/** "07:30" → "오전 7시 30분" */
export function timeKo(t: string): string {
  const [h, m] = t.split(':').map(Number);
  return `${hourKo(h)}${m ? ` ${m}분` : ''}`;
}

/**
 * 시작 시간 고르기. 값은 "HH:00" 또는 ''(시간 없음).
 * 예전에 저장된 다른 시각(예: 07:30)은 지우지 않고 '지금 시간'으로 함께 보여 준다.
 */
export function HourPicker({
  value,
  onChange,
  label = '시작 시간(선택)',
  family
}: {
  value: string;
  onChange: (v: string) => void;
  label?: string;
  /** 같은 날 다른 가족 예약('HH:00' → 사람들). 있으면 시간 버튼에 얼굴로 보여 준다 */
  family?: Map<string, { uid: string; name: string; color: string; photo?: string | null; title: string }[]>;
}) {
  const custom = value && !SLOT_HOURS.some((h) => hhmm(h) === value) ? value : null;
  const here = value ? family?.get(`${value.slice(0, 2)}:00`) ?? [] : [];
  return (
    <div className="field">
      <span id="hour-picker-label">{label}</span>
      <div className="hour-grid" role="radiogroup" aria-labelledby="hour-picker-label">
        <button type="button" role="radio" aria-checked={!value} className={`hour-btn none ${!value ? 'on' : ''}`} onClick={() => onChange('')}>
          시간 없음
        </button>
        {custom && (
          <button type="button" role="radio" aria-checked className="hour-btn on">
            <span className="num">{custom}</span>
            <small>기존 시간</small>
          </button>
        )}
        {SLOT_HOURS.map((h) => {
          const v = hhmm(h);
          const who = family?.get(v) ?? [];
          return (
            <button
              key={h}
              type="button"
              role="radio"
              aria-checked={value === v}
              aria-label={`${hourKo(h)}${who.length ? `, ${who.map((w) => w.name).join(', ')} 예약` : ''}`}
              className={`hour-btn ${value === v ? 'on' : ''} ${who.length ? 'taken' : ''}`}
              onClick={() => onChange(v)}
            >
              <span className="num">{v}</span>
              <small>{hourKo(h)}</small>
              {who.length > 0 && (
                <span className="hour-who" aria-hidden="true">
                  {who.slice(0, 3).map((w, i) => (
                    <Avatar key={w.uid + i} name={w.name} color={w.color} photo={w.photo} size={18} />
                  ))}
                  {who.length > 3 ? <span className="more">+{who.length - 3}</span> : null}
                </span>
              )}
            </button>
          );
        })}
      </div>
      <p className="hour-note" aria-live="polite">
        {here.length > 0
          ? `${hourKo(Number(value.slice(0, 2)))}에 ${here.map((w) => `${w.name}님(${w.title})`).join(', ')}도 예약했어요. 함께 예약할 수 있어요.`
          : family && family.size > 0
            ? '얼굴이 보이는 시간은 다른 가족이 예약한 시간이에요.'
            : ''}
      </p>
    </div>
  );
}

/* ---------- 프로필 고르기: '내 사진' + 캐릭터 16개 중 하나 ---------- */
export function AvatarPicker({
  character,
  photo,
  onChange,
  name,
  color
}: {
  character: string | null;
  photo: string | null;
  /** 캐릭터를 고르면 character만 바뀌고 올린 사진은 그대로 남는다(다시 '내 사진'으로 돌아갈 수 있게) */
  onChange: (v: { character: string | null; photo: string | null }) => void;
  name: string;
  color: string;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const chosen = CHARACTERS.find((c) => c.id === character) ?? null;
  const usingPhoto = !chosen && !!photo;
  return (
    <div className="avatar-picker">
      <div className="ap-now">
        <Avatar name={name || '?'} color={color} photo={charSrc(chosen?.id) ?? photo} size={64} />
        <p>
          <b>{chosen ? chosen.name : usingPhoto ? '내 사진' : '아직 고르지 않았어요'}</b>
          <span>{chosen || usingPhoto ? '가족에게는 내 이름과 함께 이 모습으로 보여요.' : '고르지 않으면 이름 첫 글자로 보여요.'}</span>
        </p>
      </div>
      <div className="ap-options" role="radiogroup" aria-label="프로필 모습">
        <button
          type="button"
          role="radio"
          aria-checked={usingPhoto}
          className={`ap-photo ${usingPhoto ? 'on' : ''}`}
          disabled={busy}
          onClick={() => (photo ? onChange({ character: null, photo }) : ref.current?.click())}
        >
          <span className="ap-photo-img" aria-hidden="true">
            {photo ? <img src={photo} alt="" /> : <IconPlus />}
          </span>
          <span className="ap-photo-text">
            <b>내 사진</b>
            <span>{busy ? '사진 처리 중…' : photo ? '올려 둔 사진 쓰기' : '사진 올리기'}</span>
          </span>
        </button>
        <ul className="ap-grid">
          {CHARACTERS.map((c) => {
            const on = c.id === chosen?.id;
            return (
              <li key={c.id}>
                <button type="button" role="radio" aria-checked={on} className={`ap-char ${on ? 'on' : ''}`} onClick={() => onChange({ character: c.id, photo })}>
                  <span className="ap-char-img">
                    <img src={charSrc(c.id)!} alt="" loading="lazy" />
                    {on && (
                      <span className="ap-check" aria-hidden="true">
                        <IconCheck />
                      </span>
                    )}
                  </span>
                  <span className="ap-char-name">{c.name}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      {photo && (
        <button type="button" className="link" disabled={busy} onClick={() => ref.current?.click()}>
          다른 사진 올리기
        </button>
      )}
      {err && <p className="err">{err}</p>}
      <input
        ref={ref}
        type="file"
        accept="image/*"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          setBusy(true);
          setErr('');
          try {
            const { fileToAvatar } = await import('../lib/photo');
            onChange({ character: null, photo: await fileToAvatar(f) });
          } catch {
            setErr('이 사진은 읽을 수 없어요. 다른 사진을 골라 주세요.');
          } finally {
            setBusy(false);
          }
        }}
      />
    </div>
  );
}
