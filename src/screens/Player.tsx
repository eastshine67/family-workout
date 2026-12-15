import { useEffect, useRef, useState } from 'react';
import { IconCheck, IconClose } from '../components/Icons';
import { TypeBadge } from '../components/ui';
import { fmtClock, todayStr, weekStart } from '../lib/date';
import { currentStreak } from '../lib/stats';
import { DEFAULT_WEEKLY_GOAL } from '../lib/types';
import { useMySessions, useStore } from '../lib/store/context';
import { markWatched } from '../lib/videos/watched';
import { durationMin, getRemoteService, getResume, remoteUrl, setResume, useVideos } from '../lib/videos/library';
import { getVideoFile } from '../lib/videos/storage';

type Problem = 'missing' | 'offline' | null;

export function Player({ videoId, sessionId, onClose }: { videoId: string; sessionId?: string; onClose: () => void }) {
  const videos = useVideos();
  const v = videos.find((x) => x.id === videoId);
  const store = useStore();
  const mine = useMySessions();
  const ref = useRef<HTMLVideoElement>(null);
  const [src, setSrc] = useState<{ url: string; type: string; streaming: boolean } | null>(null);
  const [problem, setProblem] = useState<Problem>(null);
  // 최근 시청 기록(사람별, 이 iPhone): 예약 시트의 영상 카드가 이 영상 자리부터 보여 준다
  useEffect(() => {
    markWatched(store.me.uid, videoId);
  }, [store.me.uid, videoId]);
  const missing = problem !== null;
  const cloud = !!getRemoteService();
  // 재생 소스는 영상이 이 기기에 있는지/서버에 있는지가 바뀔 때만 다시 고른다
  const hasLocal = !!v?.local;
  const hasRemote = !!v?.remote;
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
    const ready = () => {
      const total = v?.durationSec ?? 0;
      if (resumeAt > 30 && (!total || resumeAt < total - 60)) setAskResume(true);
    };
    (async () => {
      setProblem(null);
      if (!v) {
        // 가족 서버 목록이 아직 도착하지 않았을 수 있어 잠시 기다린다
        // (목록이 도착하면 이 효과가 다시 실행되며 alive가 false가 된다)
        if (cloud) await new Promise((r) => setTimeout(r, 2500));
        if (alive) setProblem('missing');
        return;
      }
      if (v.local) {
        const blob = await getVideoFile(v.id, v.local.backend);
        if (!alive) return;
        if (blob) {
          objectUrl = URL.createObjectURL(blob);
          setSrc({ url: objectUrl, type: 'video/mp4', streaming: false });
          return ready();
        }
      }
      if (v.remote) {
        try {
          const url = await remoteUrl(v.remote);
          if (!alive) return;
          setSrc({ url, type: v.remote.contentType || 'video/mp4', streaming: true });
          return ready();
        } catch (e) {
          console.warn(e);
          if (alive) setProblem('offline');
          return;
        }
      }
      if (alive) setProblem('missing');
    })();
    return () => {
      alive = false;
      const el = ref.current;
      if (el && el.currentTime > 5) setResume(videoId, el.currentTime);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [videoId, hasLocal, hasRemote]);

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
        {problem === 'offline' ? (
          <div className="player-missing">
            <p>가족 서버에서 영상을 불러오지 못했어요.</p>
            <p className="hint">인터넷 연결을 확인해 주세요. 자주 보는 영상은 영상 메뉴에서 ‘iPhone에 저장’하면 인터넷 없이 볼 수 있어요.</p>
          </div>
        ) : problem === 'missing' ? (
          <div className="player-missing">
            <p>{cloud ? '가족 서버에도, 이 iPhone에도 없는 영상이에요.' : '이 기기에서 영상을 찾을 수 없어요.'}</p>
            <p className="hint">{cloud ? '영상 탭에서 다시 올리면 이어서 쓸 수 있어요.' : '영상 탭에서 다시 가져오면 이어서 쓸 수 있어요.'}</p>
          </div>
        ) : src ? (
          <video
            key={src.url}
            ref={ref}
            controls
            playsInline
            preload="metadata"
            onTimeUpdate={onTime}
            onPause={() => ref.current && setResume(videoId, ref.current.currentTime)}
            onEnded={() => setEnded(true)}
            onError={() => src.streaming && setProblem('offline')}
          >
            {/* iOS 17.4.1에서 src 속성의 blob URL 재생이 실패한 사례가 있어 source 태그로 지정 */}
            <source src={src.url} type={src.type} onError={() => src.streaming && setProblem('offline')} />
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
