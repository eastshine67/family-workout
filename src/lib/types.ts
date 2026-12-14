export type SessionStatus = 'planned' | 'done' | 'skipped';

/** 운동 유형: 유산소·근력·하이브리드·회복 4분류 */
export type WorkoutType = 'cardio' | 'strength' | 'hybrid' | 'recovery';

export const WORKOUT_TYPES: WorkoutType[] = ['cardio', 'strength', 'hybrid', 'recovery'];

export const TYPE_META: Record<WorkoutType, { label: string; day: string; color: string }> = {
  cardio: { label: '유산소', day: '유산소 데이', color: '#F0503F' },
  strength: { label: '근력', day: '근력 데이', color: '#2F74EB' },
  hybrid: { label: '하이브리드', day: '하이브리드 데이', color: '#8656E8' },
  recovery: { label: '회복', day: '회복 데이', color: '#E89A00' }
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

export const MEMBER_COLORS = [
  '#00805F', // 민트 그린
  '#D3343F', // 레드
  '#2563D6', // 블루
  '#7A45E0', // 바이올렛
  '#A85A00', // 앰버
  '#0A7AA0', // 시안
  '#C0367A' // 핑크
];

/** uid로 가족 구분 색을 자동 배정(같은 사람은 항상 같은 색) */
export function autoColor(uid: string): string {
  let h = 0;
  for (let i = 0; i < uid.length; i++) h = (h * 31 + uid.charCodeAt(i)) >>> 0;
  return MEMBER_COLORS[h % MEMBER_COLORS.length];
}
