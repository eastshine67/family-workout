import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { TYPE_META, WORKOUT_TYPES, type WorkoutType } from '../lib/types';
import { IconClose } from './Icons';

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

export function Avatar({ name, color, size = 32 }: { name: string; color: string; size?: number }) {
  return (
    <span className="avatar" style={{ background: color, width: size, height: size, fontSize: size * 0.45 }} aria-hidden="true">
      {name.slice(0, 1)}
    </span>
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
