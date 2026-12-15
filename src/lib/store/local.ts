import { isDemoBuild } from '../config';
import { addDays, todayStr, weekStart } from '../date';
import type { Member, NewSession, ProfilePatch, Session, WorkoutType } from '../types';
import { DEFAULT_WEEKLY_GOAL, MEMBER_COLORS, autoColor, withFamilyColors } from '../types';
import { COMMENT_MAX, reactionId, type Comment, type Reaction, type SocialService } from '../social';
import type { DataStore } from './types';

// 미리보기(데모) 빌드는 저장 공간을 분리해, 화면 구조가 바뀌어도 새 예시 데이터로 시작한다.
const NS = isDemoBuild ? 'fw.demo4.' : 'fw.local.';
const SKEY = `${NS}sessions`;
const PKEY = `${NS}profile`;
const DKEY = `${NS}demoMembers`;
const RKEY = `${NS}reactions`;
const CKEY = `${NS}comments`;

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
    character: patch.character !== undefined ? patch.character : prev?.character ?? null,
    notify: patch.notify !== undefined ? patch.notify : prev?.notify ?? null,
    weeklyGoal: patch.weeklyGoal ?? prev?.weeklyGoal ?? DEFAULT_WEEKLY_GOAL
  };
  write(PKEY, m);
  emit();
  return m;
}

function demoMembers(): Member[] {
  return read<Member[]>(DKEY, []);
}

/** 미리보기 전용: 다른 가족이 예약을 추가하는 상황(실시간 표시 확인용) */
if (isDemoBuild && typeof window !== 'undefined') {
  (window as unknown as { __fwDemoAdd?: (s: Partial<Session> & { uid: string; date: string; title: string }) => void }).__fwDemoAdd = (x) => {
    setSessions([...memSessions, { status: 'planned', createdAt: Date.now(), id: uid(), ...x } as Session]);
  };
}

/** 미리보기용 예시 가족 데이터(로컬 모드 전용) */
export function seedDemo(me: Member) {
  if (demoMembers().length) return;
  const family: Member[] = [
    { uid: 'demo-mom', name: '엄마', color: MEMBER_COLORS[1], character: 'c13', weeklyGoal: 4 },
    { uid: 'demo-dad', name: '아빠', color: MEMBER_COLORS[2], character: 'c14', weeklyGoal: 3 },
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
      sample.push({ ...mk(f.uid, d, i + fi, 'done'), plannedTime: ['09:00', '19:00', '20:00'][fi] });
    }
  });
  // 가족의 오늘·내일 예약 예시(같은 시간 예약 표시를 볼 수 있게)
  sample.push({ ...mk(family[0].uid, today, 1, 'planned'), plannedTime: '19:00' });
  sample.push({ ...mk(family[2].uid, today, 3, 'planned'), plannedTime: '19:30' });
  sample.push({ ...mk(family[1].uid, addDays(today, 1), 2, 'planned'), plannedTime: '08:00' });
  for (let i = 1; i <= 9; i++) {
    if (i === 4 || i === 8) continue;
    sample.push(mk(me.uid, addDays(today, -i), i, 'done'));
  }
  // 오늘·내일 예약 예시
  sample.push({ ...mk(me.uid, today, 3, 'planned'), plannedTime: '19:30' });
  sample.push({ ...mk(me.uid, addDays(today, 1), 1, 'planned'), plannedTime: '07:00' });
  setSessions([...memSessions, ...sample]);

  // 예시 리액션·코멘트: 내 최근 기록 두 개와 가족 기록에
  const now = Date.now();
  const mineDone = sample.filter((s) => s.uid === me.uid && s.status === 'done').sort((a, b) => (a.date < b.date ? 1 : -1));
  const famDone = sample.filter((s) => s.uid !== me.uid && s.status === 'done').sort((a, b) => (a.date < b.date ? 1 : -1));
  const r = (s: Session, who: string, emoji: Reaction['emoji'], ago: number): Reaction => ({
    id: reactionId(s.id, who),
    sid: s.id,
    owner: s.uid,
    uid: who,
    emoji,
    at: now - ago
  });
  const c = (s: Session, who: string, text: string, ago: number): Comment => ({ id: uid(), sid: s.id, owner: s.uid, uid: who, text, at: now - ago });
  const H = 3600000;
  const reactions: Reaction[] = [];
  const comments: Comment[] = [];
  if (mineDone[0]) {
    reactions.push(r(mineDone[0], 'demo-mom', 'heart', 2 * H), r(mineDone[0], 'demo-dad', 'muscle', 40 * 60000));
    comments.push(c(mineDone[0], 'demo-mom', '어제도 하고 오늘도 했네! 대단해 👏', 30 * 60000));
  }
  if (mineDone[1]) reactions.push(r(mineDone[1], 'demo-sis', 'fire', 26 * H));
  if (famDone[0]) {
    reactions.push(r(famDone[0], 'demo-dad', 'like', 3 * H));
    comments.push(c(famDone[0], 'demo-sis', '나도 내일 같이 할래요', 2 * H));
  }
  if (famDone[1]) reactions.push(r(famDone[1], 'demo-mom', 'clap', 5 * H));
  write(RKEY, reactions);
  write(CKEY, comments);
  emitSocial();
}

// ---------- 미리보기 전용 리액션·코멘트 ----------

const socialSubs = new Set<() => void>();
const emitSocial = () => socialSubs.forEach((f) => f());

function demoSocial(me: Member): SocialService {
  return {
    subscribe(cb) {
      const run = () => cb({ reactions: read<Reaction[]>(RKEY, []), comments: read<Comment[]>(CKEY, []) });
      socialSubs.add(run);
      run();
      return () => socialSubs.delete(run);
    },
    async react(s, emoji) {
      const id = reactionId(s.id, me.uid);
      const rest = read<Reaction[]>(RKEY, []).filter((x) => x.id !== id);
      write(RKEY, emoji ? [...rest, { id, sid: s.id, owner: s.uid, uid: me.uid, emoji, at: Date.now() }] : rest);
      emitSocial();
    },
    async comment(s, text) {
      const t = text.trim().slice(0, COMMENT_MAX);
      if (!t) return;
      write(CKEY, [...read<Comment[]>(CKEY, []), { id: uid(), sid: s.id, owner: s.uid, uid: me.uid, text: t, at: Date.now() }]);
      emitSocial();
    },
    async removeComment(cm) {
      write(CKEY, read<Comment[]>(CKEY, []).filter((x) => x.id !== cm.id));
      emitSocial();
    }
  };
}

export function createLocalStore(me: Member): DataStore {
  return {
    mode: 'local',
    me,
    // 가족이 없는 '이 기기에만 저장' 모드에서는 리액션·코멘트를 쓰지 않는다(미리보기만 예시 가족으로 보여 줌)
    social: isDemoBuild ? demoSocial(me) : undefined,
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
        cb(withFamilyColors([p, ...demoMembers()]));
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
      me.character = m.character;
      me.notify = m.notify;
      me.weeklyGoal = m.weeklyGoal;
    }
  };
}
