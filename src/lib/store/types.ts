import type { Member, NewSession, Session } from '../types';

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
  saveProfile(name: string, color: string, weeklyGoal?: number): Promise<void>;
  signOut?(): Promise<void>;
}
