import { createContext, useContext, useEffect, useState } from 'react';
import type { Member, Session } from '../types';
import type { DataStore } from './types';

const Ctx = createContext<DataStore | null>(null);

export const StoreProvider = Ctx.Provider;

export function useStore(): DataStore {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
}

/** 로컬 모드는 구독이 즉시 값을 주므로 첫 화면부터 채워 그린다(탭 전환 시 빈 화면 깜빡임 방지). */
function initial<T>(store: DataStore, sub: (cb: (v: T) => void) => () => void, fallback: T): T {
  if (store.mode !== 'local') return fallback;
  let v = fallback;
  sub((x) => (v = x))();
  return v;
}

export function useMySessions(): Session[] {
  const store = useStore();
  const [list, setList] = useState<Session[]>(() => initial<Session[]>(store, (cb) => store.subscribeMine(cb), []));
  useEffect(() => store.subscribeMine(setList), [store]);
  return list;
}

export function useSessionsFrom(fromDate: string): Session[] {
  const store = useStore();
  const [list, setList] = useState<Session[]>(() => initial<Session[]>(store, (cb) => store.subscribeFrom(fromDate, cb), []));
  useEffect(() => store.subscribeFrom(fromDate, setList), [store, fromDate]);
  return list;
}

export function useMembers(): Member[] {
  const store = useStore();
  const [list, setList] = useState<Member[]>(() => initial<Member[]>(store, (cb) => store.subscribeMembers(cb), [store.me]));
  useEffect(() => store.subscribeMembers(setList), [store]);
  return list;
}
