import type { Member, NewSession, ProfilePatch, Session } from '../types';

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
  signOut?(): Promise<void>;
}
