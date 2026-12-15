export type SessionStatus = 'planned' | 'done' | 'skipped';

/** 운동 유형: 유산소·근력·하이브리드·회복 4분류 */
export type WorkoutType = 'cardio' | 'strength' | 'hybrid' | 'recovery';

export const WORKOUT_TYPES: WorkoutType[] = ['strength', 'cardio', 'hybrid', 'recovery'];

export const TYPE_META: Record<WorkoutType, { label: string; en: string; day: string; color: string }> = {
  strength: { label: '근력', en: 'RESISTANCE', day: '근력 데이', color: '#4EAD8D' },
  cardio: { label: '유산소', en: 'CARDIO', day: '유산소 데이', color: '#3661E2' },
  hybrid: { label: '하이브리드', en: 'HYBRID', day: '하이브리드 데이', color: '#4A5467' },
  recovery: { label: '회복', en: 'RECOVERY', day: '회복 데이', color: '#E0892B' }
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
  /** 프로필 캐릭터 번호(c01~c16). 있으면 사진 대신 캐릭터가 보인다 */
  character?: string | null;
  /** 알림 종류별 켜기(없으면 모두 켜짐) */
  notify?: NotifyPrefs | null;
  /** 주간 목표 횟수 */
  weeklyGoal?: number;
}

export type NotifyKind = 'remind' | 'booking' | 'reaction' | 'comment';
export type NotifyPrefs = Partial<Record<NotifyKind, boolean>>;

export interface ProfilePatch {
  name?: string;
  photo?: string | null;
  character?: string | null;
  notify?: NotifyPrefs;
  weeklyGoal?: number;
}

export const DEFAULT_WEEKLY_GOAL = 3;

/** 가족 개인 색(디자인 캡처 팔레트 기준): 초록·파랑·주황·로즈·바이올렛, 6명째부터 회색 */
export const MEMBER_COLORS = [
  '#4EAD8D', // 초록
  '#3661E2', // 파랑
  '#E0892B', // 주황
  '#D4537E', // 로즈
  '#7B61D9', // 바이올렛
  '#4A5467' // 회색(6명째부터)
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
const DARK_TEXT = '#1A1F27';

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
