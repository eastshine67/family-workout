import type { Member, NewSession, ProfilePatch, Session } from '../types';
import type { SocialService } from '../social';
import type { RemoteVideoService } from '../videos/remote';

export type Unsubscribe = () => void;

export interface DataStore {
  mode: 'local' | 'cloud';
  me: Member;
  email?: string | null;
  subscribeMine(cb: (s: Session[]) => void): Unsubscribe;
  /** fromDate 이후 모든 가족의 기록 */
  subscribeFrom(fromDate: string, cb: (s: Session[]) => void): Unsubscribe;
  subscribeMembers(cb: (m: Member[]) => void): Unsubscribe;
  add(s: NewSession): Promise<void>;
  update(id: string, patch: Partial<NewSession>): Promise<void>;
  remove(id: string): Promise<void>;
  saveProfile(patch: ProfilePatch): Promise<void>;
  /** 가족 초대 코드(가족 공유 모드에서만) */
  getInviteCode?(): Promise<string | null>;
  /** 가족 서버 영상(가족 공유 모드에서 Storage가 설정된 경우) */
  videos?: RemoteVideoService;
  /** 리액션·코멘트(가족 공유 모드와 미리보기에서만) */
  social?: SocialService;
  signOut?(): Promise<void>;
}
