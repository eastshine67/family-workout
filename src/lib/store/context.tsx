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

export function useMySessions(): Session[] {
  const store = useStore();
  const [list, setList] = useState<Session[]>([]);
  useEffect(() => store.subscribeMine(setList), [store]);
  return list;
}

export function useSessionsFrom(fromDate: string): Session[] {
  const store = useStore();
  const [list, setList] = useState<Session[]>([]);
  useEffect(() => store.subscribeFrom(fromDate, setList), [store, fromDate]);
  return list;
}

export function useMembers(): Member[] {
  const store = useStore();
  const [list, setList] = useState<Member[]>([store.me]);
  useEffect(() => store.subscribeMembers(setList), [store]);
  return list;
}
