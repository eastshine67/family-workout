export type SessionStatus = 'planned' | 'done' | 'skipped';

export interface Session {
  id: string;
  uid: string;
  /** 로컬 날짜 YYYY-MM-DD */
  date: string;
  title: string;
  videoId?: string | null;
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
  color: string;
}

export const MEMBER_COLORS = [
  '#2A9D8F', // 청록
  '#E4572E', // 코럴
  '#3D6FB6', // 블루
  '#8E5CC9', // 바이올렛
  '#E09F1F', // 머스터드
  '#3A8A3A', // 그린
  '#D1477F'  // 핑크
];
