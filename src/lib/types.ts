export type SessionStatus = 'planned' | 'done' | 'skipped';

/** 운동 유형: 유산소·근력·하이브리드·회복 4분류 */
export type WorkoutType = 'cardio' | 'strength' | 'hybrid' | 'recovery';

export const WORKOUT_TYPES: WorkoutType[] = ['cardio', 'strength', 'hybrid', 'recovery'];

export const TYPE_META: Record<WorkoutType, { label: string; day: string; color: string }> = {
  cardio: { label: '유산소', day: '유산소 데이', color: '#F15BB5' },
  strength: { label: '근력', day: '근력 데이', color: '#00BBF9' },
  hybrid: { label: '하이브리드', day: '하이브리드 데이', color: '#9B5DE5' },
  recovery: { label: '회복', day: '회복 데이', color: '#FEE440' }
};

export interface Session {
  id: string;
  uid: string;
  /** 로컬 날짜 YYYY-MM-DD */
  date: string;
  title: string;
  videoId?: string | null;
  type?: WorkoutType | null;
  /** HH:mm, 선택 */
  plannedTime?: string | null;
  status: SessionStatus;
  durationMin?: number | null;
  note?: string;
  createdAt: number;
  completedAt?: number | null;
}

export type NewSession = Omit<Session, 'id' | 'uid' | 'createdAt'>;

export interface Member {
  uid: string;
  name: string;
  /** 가족 구분 색(자동 배정) */
  color: string;
  /** 프로필 사진(정사각 JPEG data URL, 선택) */
  photo?: string | null;
  /** 주간 목표 횟수 */
  weeklyGoal?: number;
}

export interface ProfilePatch {
  name?: string;
  photo?: string | null;
  weeklyGoal?: number;
}

export const DEFAULT_WEEKLY_GOAL = 3;

/** 가족 개인 색: 첨부 팔레트(블루·핑크·퍼플·옐로) + 주 색상 민트, 6명째부터 아쿠아 */
export const MEMBER_COLORS = [
  '#00BBF9', // 블루
  '#F15BB5', // 핑크
  '#9B5DE5', // 퍼플
  '#FEE440', // 옐로
  '#00C595', // 민트(주 색상)
  '#00F5D4' // 아쿠아(6명째부터)
];
const MAIN_MEMBER_COLORS = 5;

function hashUid(uid: string): number {
  let h = 0;
  for (let i = 0; i < uid.length; i++) h = (h * 31 + uid.charCodeAt(i)) >>> 0;
  return h;
}

/** uid로 고른 기본 색(가족 목록을 아직 모를 때만 사용) */
export function autoColor(uid: string): string {
  return MEMBER_COLORS[hashUid(uid) % MAIN_MEMBER_COLORS];
}

/**
 * 가족끼리 색이 겹치지 않게 배정. uid 순서로 각자 기본 색을 먼저 시도하고,
 * 이미 쓰였으면 남은 기본 색, 그다음 아쿠아를 쓴다(6명을 넘으면 겹침 허용).
 */
export function withFamilyColors(list: Member[]): Member[] {
  const used = new Set<string>();
  const color = new Map<string, string>();
  for (const m of [...list].sort((a, b) => (a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0))) {
    const start = hashUid(m.uid) % MAIN_MEMBER_COLORS;
    const order = [
      ...Array.from({ length: MAIN_MEMBER_COLORS }, (_, k) => MEMBER_COLORS[(start + k) % MAIN_MEMBER_COLORS]),
      ...MEMBER_COLORS.slice(MAIN_MEMBER_COLORS)
    ];
    const c = order.find((x) => !used.has(x)) ?? order[0];
    used.add(c);
    color.set(m.uid, c);
  }
  return list.map((m) => ({ ...m, color: color.get(m.uid) ?? autoColor(m.uid) }));
}

// ---------- 밝은 색 위 글자색 ----------

function lum(hex: string): number {
  const h = hex.replace('#', '');
  const ch = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
  return (x + 0.05) / (y + 0.05);
};
const DARK_TEXT = '#191A1C';

function lighten(hex: string, p: number): string {
  const h = hex.replace('#', '');
  return '#' + [0, 2, 4].map((i) => Math.round(parseInt(h.slice(i, i + 2), 16) * (1 - p) + 255 * p).toString(16).padStart(2, '0')).join('');
}

/**
 * 색 바탕 위에 글자(숫자·체크 표시)를 올릴 때 쓸 배경과 글자색.
 * 검정·흰색 중 대비가 높은 쪽을 고르고, 둘 다 4.5:1이 안 되면 바탕을 조금씩 밝혀 검정 글자가 4.5:1이 되게 한다.
 */
export function textFill(hex: string): { background: string; color: string } {
  let bg = hex;
  for (let i = 0; i < 6; i++) {
    const d = contrast(DARK_TEXT, bg);
    const w = contrast('#FFFFFF', bg);
    if (d >= 4.5 || w >= 4.5) return { background: bg, color: d >= w ? DARK_TEXT : '#FFFFFF' };
    bg = lighten(bg, 0.12);
  }
  return { background: bg, color: DARK_TEXT };
}
