import { addDays, todayStr, weekStart } from '../date';
import type { Member, NewSession, Session } from '../types';
import { MEMBER_COLORS } from '../types';
import type { DataStore } from './types';

const SKEY = 'fw.local.sessions';
const PKEY = 'fw.local.profile';
const DKEY = 'fw.local.demoMembers';

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 저장소를 쓸 수 없는 환경: 메모리에서만 동작 */
  }
}

const listeners = new Set<() => void>();
let memSessions: Session[] = read<Session[]>(SKEY, []);
const emit = () => listeners.forEach((l) => l());

function setSessions(next: Session[]) {
  memSessions = next;
  write(SKEY, next);
  emit();
}

const uid = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

export function getLocalProfile(): Member | null {
  return read<Member | null>(PKEY, null);
}

export function saveLocalProfile(name: string, color: string): Member {
  const m: Member = { uid: 'local-me', name, color };
  write(PKEY, m);
  emit();
  return m;
}

function demoMembers(): Member[] {
  return read<Member[]>(DKEY, []);
}

/** 미리보기용 예시 가족 데이터(로컬 모드 전용) */
export function seedDemo(me: Member) {
  if (demoMembers().length) return;
  const family: Member[] = [
    { uid: 'demo-mom', name: '엄마', color: MEMBER_COLORS[1] },
    { uid: 'demo-dad', name: '아빠', color: MEMBER_COLORS[2] },
    { uid: 'demo-sis', name: '동생', color: MEMBER_COLORS[3] }
  ];
  write(DKEY, family);
  const today = todayStr();
  const start = weekStart(today);
  const sample: Session[] = [];
  const titles = ['Athletica', 'Romans', '걷기 40분', 'Foxtrot', '스트레칭 20분', 'Panthers'];
  family.forEach((f, fi) => {
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, i);
      if (d > today) break;
      if ((i + fi) % 3 === 2) continue;
      sample.push({
        id: uid(),
        uid: f.uid,
        date: d,
        title: titles[(i + fi) % titles.length],
        status: 'done',
        durationMin: 30 + ((i * 7 + fi * 5) % 20),
        createdAt: Date.now(),
        completedAt: Date.now()
      });
    }
  });
  for (let i = 1; i <= 9; i++) {
    const d = addDays(today, -i);
    if (i === 4 || i === 8) continue;
    sample.push({
      id: uid(),
      uid: me.uid,
      date: d,
      title: titles[i % titles.length],
      status: 'done',
      durationMin: 40 + (i % 3) * 5,
      createdAt: Date.now(),
      completedAt: Date.now()
    });
  }
  setSessions([...memSessions, ...sample]);
}

export function createLocalStore(me: Member): DataStore {
  return {
    mode: 'local',
    me,
    subscribeMine(cb) {
      const run = () => cb(memSessions.filter((s) => s.uid === me.uid));
      listeners.add(run);
      run();
      return () => listeners.delete(run);
    },
    subscribeFrom(fromDate, cb) {
      const run = () => cb(memSessions.filter((s) => s.date >= fromDate));
      listeners.add(run);
      run();
      return () => listeners.delete(run);
    },
    subscribeMembers(cb) {
      const run = () => {
        const p = getLocalProfile() ?? me;
        cb([p, ...demoMembers()]);
      };
      listeners.add(run);
      run();
      return () => listeners.delete(run);
    },
    async add(s: NewSession) {
      setSessions([...memSessions, { ...s, id: uid(), uid: me.uid, createdAt: Date.now() }]);
    },
    async update(id, patch) {
      setSessions(memSessions.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    },
    async remove(id) {
      setSessions(memSessions.filter((s) => s.id !== id));
    },
    async saveProfile(name, color) {
      const m = saveLocalProfile(name, color);
      me.name = m.name;
      me.color = m.color;
    }
  };
}
