import { isDemoBuild } from '../config';
import { addDays, todayStr, weekStart } from '../date';
import type { Member, NewSession, ProfilePatch, Session, WorkoutType } from '../types';
import { DEFAULT_WEEKLY_GOAL, MEMBER_COLORS, autoColor } from '../types';
import type { DataStore } from './types';

// 미리보기(데모) 빌드는 저장 공간을 분리해, 화면 구조가 바뀌어도 새 예시 데이터로 시작한다.
const NS = isDemoBuild ? 'fw.demo2.' : 'fw.local.';
const SKEY = `${NS}sessions`;
const PKEY = `${NS}profile`;
const DKEY = `${NS}demoMembers`;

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

const LOCAL_UID = 'local-me';

/** 로컬 프로필 저장. 예전 프로필(직접 고른 색)은 색을 그대로 유지 */
export function saveLocalProfile(patch: ProfilePatch): Member {
  const prev = getLocalProfile();
  const m: Member = {
    uid: LOCAL_UID,
    name: patch.name ?? prev?.name ?? '나',
    color: prev?.color ?? autoColor(LOCAL_UID),
    photo: patch.photo !== undefined ? patch.photo : prev?.photo ?? null,
    weeklyGoal: patch.weeklyGoal ?? prev?.weeklyGoal ?? DEFAULT_WEEKLY_GOAL
  };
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
    { uid: 'demo-mom', name: '엄마', color: MEMBER_COLORS[1], weeklyGoal: 4 },
    { uid: 'demo-dad', name: '아빠', color: MEMBER_COLORS[2], weeklyGoal: 3 },
    { uid: 'demo-sis', name: '동생', color: MEMBER_COLORS[3], weeklyGoal: 3 }
  ];
  write(DKEY, family);
  const today = todayStr();
  const start = weekStart(today);
  const sample: Session[] = [];
  const plans: { title: string; type: WorkoutType; min: number }[] = [
    { title: 'Athletica', type: 'cardio', min: 43 },
    { title: 'Romans', type: 'strength', min: 42 },
    { title: '걷기', type: 'cardio', min: 40 },
    { title: 'Miami Nights', type: 'hybrid', min: 43 },
    { title: '스트레칭', type: 'recovery', min: 20 },
    { title: 'Panthers', type: 'strength', min: 44 }
  ];
  const mk = (owner: string, date: string, i: number, status: Session['status']): Session => {
    const p = plans[i % plans.length];
    return {
      id: uid(),
      uid: owner,
      date,
      title: p.title,
      type: p.type,
      status,
      durationMin: p.min,
      createdAt: Date.now(),
      completedAt: status === 'done' ? Date.now() : null
    };
  };
  family.forEach((f, fi) => {
    for (let i = 0; i < 7; i++) {
      const d = addDays(start, i);
      if (d > today) break;
      if ((i + fi) % 3 === 2) continue;
      sample.push(mk(f.uid, d, i + fi, 'done'));
    }
  });
  for (let i = 1; i <= 9; i++) {
    if (i === 4 || i === 8) continue;
    sample.push(mk(me.uid, addDays(today, -i), i, 'done'));
  }
  // 오늘·내일 예약 예시
  sample.push({ ...mk(me.uid, today, 3, 'planned'), plannedTime: '19:30' });
  sample.push({ ...mk(me.uid, addDays(today, 1), 1, 'planned'), plannedTime: '07:00' });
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
    async saveProfile(patch) {
      const m = saveLocalProfile(patch);
      me.name = m.name;
      me.photo = m.photo;
      me.weeklyGoal = m.weeklyGoal;
    }
  };
}
