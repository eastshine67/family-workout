import { useEffect, useMemo, useRef, useState } from 'react';
import { IconDownload, IconMore, IconPlay } from '../components/Icons';
import { Sheet, TypeBadge, TypePicker, fmtBytes, useToast } from '../components/ui';
import { fmtClock } from '../lib/date';
import { TYPE_META, WORKOUT_TYPES, type WorkoutType } from '../lib/types';
import {
  NotEnoughSpaceError,
  durationMin,
  getResume,
  importVideo,
  removeVideo,
  renameVideo,
  setVideoType,
  useVideos,
  type VideoMeta
} from '../lib/videos/library';
import { storageInfo, type StorageInfo } from '../lib/videos/storage';

interface Job {
  name: string;
  progress: number;
  error?: string;
}

export function Videos({ onPlay }: { onPlay: (videoId: string) => void }) {
  const videos = useVideos();
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [busy, setBusy] = useState(false);
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [menuFor, setMenuFor] = useState<VideoMeta | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [filter, setFilter] = useState<WorkoutType | 'all'>('all');

  useEffect(() => {
    storageInfo().then(setInfo);
  }, [videos]);

  async function onFiles(files: FileList | null) {
    if (!files || !files.length) return;
    const list = Array.from(files);
    setBusy(true);
    setJobs(list.map((f) => ({ name: f.name, progress: 0 })));
    let ok = 0;
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      try {
        await importVideo(f, (p) => setJobs((js) => js.map((j, k) => (k === i ? { ...j, progress: p } : j))));
        setJobs((js) => js.map((j, k) => (k === i ? { ...j, progress: 1 } : j)));
        ok++;
      } catch (e) {
        const msg = e instanceof NotEnoughSpaceError ? 'iPhone 저장 공간이 부족해요' : '저장하지 못했어요. 다시 시도해 주세요';
        setJobs((js) => js.map((j, k) => (k === i ? { ...j, error: msg } : j)));
        console.error(e);
      }
    }
    setBusy(false);
    if (inputRef.current) inputRef.current.value = '';
    if (ok) toast(`영상 ${ok}개를 이 기기에 저장했어요`);
    setTimeout(() => setJobs((js) => js.filter((j) => j.error)), 2500);
  }

  const presentTypes = WORKOUT_TYPES.filter((t) => videos.some((v) => v.type === t));
  const shown = useMemo(() => (filter === 'all' ? videos : videos.filter((v) => v.type === filter)), [videos, filter]);
  const resumeList = videos
    .map((v) => ({ v, at: getResume(v.id) }))
    .filter(({ v, at }) => at > 30 && (!v.durationSec || at < v.durationSec - 60));
  const featured = resumeList[0];
  const totalSize = videos.reduce((a, v) => a + v.size, 0);

  return (
    <div className="screen videos">
      <header className="screen-head">
        <h1>영상</h1>
        <p className="screen-sub">
          {videos.length ? `이 기기에 ${videos.length}개, ${fmtBytes(totalSize)}` : '영상은 이 기기 안에만 저장돼요'}
        </p>
      </header>

      {featured && (
        <button className="feature" onClick={() => onPlay(featured.v.id)} aria-label={`${featured.v.title} 이어보기`}>
          <span className="feature-thumb">
            {featured.v.thumb ? <img src={featured.v.thumb} alt="" /> : null}
            <span className="feature-shade" />
            <span className="feature-text">
              <span className="feature-kicker">이어서 보기</span>
              <span className="feature-title">{featured.v.title}</span>
              <span className="feature-sub num">
                {fmtClock(featured.at)} / {featured.v.durationSec ? fmtClock(featured.v.durationSec) : '--:--'}
              </span>
            </span>
            <span className="feature-play">
              <IconPlay />
            </span>
            {featured.v.durationSec ? (
              <span className="feature-progress" style={{ width: `${Math.min(100, (featured.at / featured.v.durationSec) * 100)}%` }} />
            ) : null}
          </span>
        </button>
      )}

      {presentTypes.length > 0 && (
        <div className="filter-row" role="radiogroup" aria-label="유형으로 거르기">
          <button role="radio" aria-checked={filter === 'all'} className={`chip-btn ${filter === 'all' ? 'on' : ''}`} onClick={() => setFilter('all')}>
            전체 {videos.length}
          </button>
          {presentTypes.map((t) => (
            <button
              key={t}
              role="radio"
              aria-checked={filter === t}
              className={`chip-btn ${filter === t ? 'on' : ''}`}
              style={{ ['--type' as string]: TYPE_META[t].color }}
              onClick={() => setFilter(t)}
            >
              <span className="type-dot" aria-hidden="true" />
              {TYPE_META[t].label} {videos.filter((v) => v.type === t).length}
            </button>
          ))}
        </div>
      )}

      {jobs.length > 0 && (
        <ul className="jobs" aria-live="polite">
          {jobs.map((j) => (
            <li key={j.name} className={j.error ? 'err' : ''}>
              <span className="job-name">{j.name}</span>
              {j.error ? (
                <span className="job-err">{j.error}</span>
              ) : (
                <span className="bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(j.progress * 100)}>
                  <span style={{ width: `${Math.round(j.progress * 100)}%` }} />
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {videos.length === 0 ? (
        <div className="empty">
          <p>먼저 영상을 iPhone의 ‘파일’ 앱에 옮긴 뒤, 아래 버튼으로 가져오세요.</p>
          <button className="link" onClick={() => setShowHelp(true)}>
            영상 옮기는 방법
          </button>
        </div>
      ) : (
        <ul className="video-list">
          {shown.map((v) => {
            const resume = getResume(v.id);
            return (
              <li key={v.id} className="video-row">
                <button className="video-open" onClick={() => onPlay(v.id)} aria-label={`${v.title} 재생`}>
                  <span className="thumb">
                    {v.thumb ? <img src={v.thumb} alt="" /> : <span className="thumb-fallback">{v.title.slice(0, 1)}</span>}
                    {v.durationSec ? <span className="thumb-dur num">{fmtClock(v.durationSec)}</span> : null}
                    {v.durationSec && resume > 30 ? (
                      <span className="thumb-progress" style={{ width: `${Math.min(100, (resume / v.durationSec) * 100)}%` }} />
                    ) : null}
                  </span>
                  <span className="video-info">
                    <TypeBadge type={v.type} size="sm" />
                    <span className="video-title">{v.title}</span>
                    <span className="video-sub">
                      {durationMin(v) ? `${durationMin(v)}분` : ''}
                      {v.series ? ` ${v.series}` : ''}
                    </span>
                  </span>
                </button>
                <button className="icon-btn video-more" aria-label={`${v.title} 관리`} onClick={() => setMenuFor(v)}>
                  <IconMore />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="video/mp4,video/quicktime,video/*"
        multiple
        hidden
        onChange={(e) => onFiles(e.target.files)}
      />
      <button className="btn primary block" disabled={busy} onClick={() => inputRef.current?.click()}>
        <IconDownload /> {busy ? '저장하는 중…' : '영상 가져오기'}
      </button>

      <section className="storage-note">
        {info && info.quota > 0 && (
          <p>
            저장 공간: {fmtBytes(info.usage)} 사용, 앱에 허용된 공간 {fmtBytes(info.quota)}
            {info.persisted === false ? ' (영구 보관 미승인)' : ''}
          </p>
        )}
        <button className="link" onClick={() => setShowHelp(true)}>
          영상 옮기는 방법
        </button>
      </section>

      {menuFor && <VideoMenu v={menuFor} onClose={() => setMenuFor(null)} />}
      {showHelp && <HelpSheet onClose={() => setShowHelp(false)} />}
    </div>
  );
}

function VideoMenu({ v, onClose }: { v: VideoMeta; onClose: () => void }) {
  const toast = useToast();
  const [title, setTitle] = useState(v.title);
  const [type, setType] = useState<WorkoutType | null>(v.type ?? null);
  const [confirmDel, setConfirmDel] = useState(false);
  return (
    <Sheet title={v.title} onClose={onClose}>
      <label className="field">
        <span>표시 이름</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={40} />
      </label>
      <div className="field">
        <span>운동 유형</span>
        <TypePicker value={type} onChange={setType} />
      </div>
      <button
        className="btn primary block"
        disabled={!title.trim()}
        onClick={() => {
          renameVideo(v.id, title.trim());
          setVideoType(v.id, type);
          toast('저장했어요');
          onClose();
        }}
      >
        저장
      </button>
      <p className="hint">
        {v.fileName}, {fmtBytes(v.size)}, {v.backend === 'opfs' ? '앱 파일 저장소' : '앱 데이터베이스'}에 보관 중
      </p>
      {confirmDel ? (
        <button
          className="btn danger block"
          onClick={async () => {
            await removeVideo(v.id);
            toast('이 기기에서 영상을 지웠어요');
            onClose();
          }}
        >
          정말 지우기
        </button>
      ) : (
        <button className="btn ghost-danger block" onClick={() => setConfirmDel(true)}>
          이 기기에서 지우기
        </button>
      )}
    </Sheet>
  );
}

export function HelpSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title="영상 옮기는 방법" onClose={onClose}>
      <ol className="steps">
        <li>
          <b>Mac이 있으면</b> 영상 파일을 AirDrop으로 iPhone에 보내고, ‘파일에 저장’을 고르세요.
        </li>
        <li>
          <b>Windows PC라면</b> 영상 폴더를 공유 폴더로 설정한 뒤, iPhone ‘파일’ 앱 → 오른쪽 위 ··· → ‘서버에 연결’에서 PC 주소(smb://PC의 IP)를 입력해 iPhone으로 복사하세요.
        </li>
        <li>이 앱의 ‘영상 가져오기’를 누르고 파일을 고르면 앱 안에 저장돼요. 여러 개를 한 번에 골라도 돼요.</li>
        <li>가져온 뒤에는 ‘파일’ 앱에 남은 사본을 지워도 돼요. 원본은 PC에 보관해 두세요.</li>
      </ol>
      <p className="hint">영상은 인터넷이나 다른 가족의 기기로 전송되지 않아요. 가족마다 각자 iPhone에서 한 번씩 가져오면 돼요.</p>
    </Sheet>
  );
}
