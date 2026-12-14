import { useToast } from '../components/ui';
import { useStore } from '../lib/store/context';
import { DEFAULT_WEEKLY_GOAL } from '../lib/types';
import { Family } from './Family';

/** 가족 팀: 가족 주간 트래킹(목표 달성·완료 기록·리액션) */
export function TeamScreen({ onOpenSettings }: { onOpenSettings: () => void }) {
  const store = useStore();
  const toast = useToast();
  const goal = store.me.weeklyGoal ?? DEFAULT_WEEKLY_GOAL;

  async function changeGoal(n: number) {
    try {
      await store.saveProfile({ name: store.me.name, photo: store.me.photo ?? null, weeklyGoal: n });
      toast(`주간 목표를 주 ${n}회로 바꿨어요`);
    } catch (e) {
      console.error(e);
      toast('저장하지 못했어요. 인터넷 연결을 확인해 주세요');
    }
  }

  return (
    <div className="screen track">
      <section className="intro-card" aria-label="가족 주간 트래킹">
        <p className="eyebrow">FAMILY TRACK BOARD</p>
        <h1>우리 가족 주간 트래킹</h1>
        <p className="intro-sub">이번 주 가족별 목표 달성률과 완료한 클래스를 확인합니다.</p>
        <label className="goal-pill">
          <span>주간 목표</span>
          <select value={goal} onChange={(e) => void changeGoal(Number(e.target.value))}>
            {[1, 2, 3, 4, 5, 6, 7].map((n) => (
              <option key={n} value={n}>
                주 {n}회
              </option>
            ))}
          </select>
        </label>
      </section>

      <Family onOpenSettings={onOpenSettings} />
    </div>
  );
}
