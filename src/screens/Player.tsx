import { useEffect, useRef, useState } from 'react';
import { IconCheck, IconClose } from '../components/Icons';
import { TypeBadge } from '../components/ui';
import { fmtClock, todayStr, weekStart } from '../lib/date';
import { currentStreak } from '../lib/stats';
import { DEFAULT_WEEKLY_GOAL } from '../lib/types';
import { useMySessions, useStore } from '../lib/store/context';
import { durationMin, getResume, getVideo, setResume } from '../lib/videos/library';
import { getVideoFile } from '../lib/videos/storage';

export function Player({ videoId, sessionId, onClose }: { videoId: string; sessionId?: string; onClose: () => void }) {
  const v = getVideo(videoId);
  const store = useStore();
  const mine = useMySessions();
  const ref = useRef<HTMLVideoElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [resumeAt] = useState(() => getResume(videoId));
  const [askResume, setAskResume] = useState(false);
  const [ended, setEnded] = useState(false);
  const [recorded, setRecorded] = useState(false);
  const lastSaved = useRef(0);
  const goal = store.me.weeklyGoal ?? DEFAULT_WEEKLY_GOAL;
  const ws = weekStart(todayStr());
  const weekCount = mine.filter((s) => s.status === 'done' && s.date >= ws && s.date <= todayStr()).length;
  const streak = currentStreak(mine);

  useEffect(() => {
    let alive = true;
    let objectUrl: string | null = null;
    (async () => {
      if (!v) return setMissing(true);
      const blob = await getVideoFile(v.id, v.backend);
      if (!alive) return;
      if (!blob) return setMissing(true);
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
      const total = v.durationSec ?? 0;
      if (resumeAt > 30 && (!total || resumeAt < total - 60)) setAskResume(true);
    })();
    return () => {
      alive = false;
      const el = ref.current;
      if (el && el.currentTime > 5) setResume(videoId, el.currentTime);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  function onTime() {
    const el = ref.current;
    if (!el) return;
    if (Math.abs(el.currentTime - lastSaved.current) >= 5) {
      lastSaved.current = el.currentTime;
      setResume(videoId, el.currentTime);
    }
  }

  function startFrom(sec: number) {
    const el = ref.current;
    setAskResume(false);
    if (!el) return;
    el.currentTime = sec;
    void el.play().catch(() => {});
  }

  async function record() {
    if (!v || recorded) return;
    const today = todayStr();
    const target =
      (sessionId && mine.find((s) => s.id === sessionId && s.status !== 'done')) ||
      mine.find((s) => s.date === today && s.videoId === v.id && s.status === 'planned');
    if (target) {
      await store.update(target.id, { status: 'done', completedAt: Date.now() });
    } else {
      await store.add({
        date: today,
        title: v.title,
        videoId: v.id,
        type: v.type ?? null,
        plannedTime: null,
        status: 'done',
        durationMin: durationMin(v),
        note: '',
        completedAt: Date.now()
      });
    }
    setRecorded(true);
    setResume(v.id, 0);
  }

  return (
    <div className="player" role="dialog" aria-modal="true" aria-label={v?.title ?? '영상'}>
      <div className="player-top">
        <button className="icon-btn light" onClick={onClose} aria-label="닫기">
          <IconClose />
        </button>
        <h2>{v?.title ?? '영상'}</h2>
        <TypeBadge type={v?.type} size="sm" />
      </div>

      <div className="player-stage">
        {missing ? (
          <div className="player-missing">
            <p>이 기기에서 영상을 찾을 수 없어요.</p>
            <p className="hint">영상 탭에서 다시 가져오면 이어서 쓸 수 있어요.</p>
          </div>
        ) : url ? (
          <video
            ref={ref}
            controls
            playsInline
            preload="metadata"
            onTimeUpdate={onTime}
            onPause={() => ref.current && setResume(videoId, ref.current.currentTime)}
            onEnded={() => setEnded(true)}
          >
            {/* iOS 17.4.1에서 src 속성의 blob URL 재생이 실패한 사례가 있어 source 태그로 지정 */}
            <source src={url} type="video/mp4" />
          </video>
        ) : (
          <div className="player-loading">불러오는 중…</div>
        )}

        {askResume && (
          <div className="resume-ask">
            <button className="btn primary" onClick={() => startFrom(resumeAt)}>
              {fmtClock(resumeAt)}부터 이어보기
            </button>
            <button className="btn light" onClick={() => startFrom(0)}>
              처음부터
            </button>
          </div>
        )}
      </div>

      <div className={`player-bottom ${ended ? 'ended' : ''}`}>
        {recorded ? (
          <div className="result-card" aria-live="polite">
            <p className="result-kicker">운동 결과</p>
            <div className="result-figs">
              <div>
                <span className="num">{durationMin(v) ?? '-'}</span>
                <span className="lbl">분</span>
              </div>
              <div>
                <span className="num">
                  {weekCount}
                  <small>/{goal}</small>
                </span>
                <span className="lbl">이번 주</span>
              </div>
              <div>
                <span className="num">{streak}</span>
                <span className="lbl">일 연속</span>
              </div>
            </div>
            <button className="btn block on-dark" onClick={onClose}>
              닫기
            </button>
          </div>
        ) : (
          <>
            {ended && <p className="player-cheer">끝까지 해냈어요!</p>}
            <button className="btn block go" disabled={missing} onClick={record}>
              <IconCheck /> 운동 완료로 기록
            </button>
          </>
        )}
      </div>
    </div>
  );
}
