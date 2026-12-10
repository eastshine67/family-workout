import { useEffect, useRef, useState } from 'react';
import { IconDownload, IconMore, IconPlay } from '../components/Icons';
import { Sheet, fmtBytes, useToast } from '../components/ui';
import { fmtClock } from '../lib/date';
import {
  NotEnoughSpaceError,
  durationMin,
  getResume,
  importVideo,
  removeVideo,
  renameVideo,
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

  const totalSize = videos.reduce((a, v) => a + v.size, 0);

  return (
    <div className="screen videos">
      <header className="screen-head">
        <h1>운동 영상</h1>
        <p className="screen-sub">
          {videos.length ? `이 기기에 ${videos.length}개 · ${fmtBytes(totalSize)}` : '영상은 이 기기 안에만 저장돼요'}
        </p>
      </header>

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
          <p>먼저 영상을 iPhone의 ‘파일’ 앱에 옮긴 뒤, 위 버튼으로 가져오세요.</p>
          <button className="link" onClick={() => setShowHelp(true)}>
            영상 옮기는 방법
          </button>
        </div>
      ) : (
        <ul className="video-grid">
          {videos.map((v) => {
            const resume = getResume(v.id);
            return (
              <li key={v.id} className="video-card">
                <button className="video-open" onClick={() => onPlay(v.id)} aria-label={`${v.title} 재생`}>
                  <span className="thumb">
                    {v.thumb ? <img src={v.thumb} alt="" /> : <span className="thumb-fallback">{v.title.slice(0, 1)}</span>}
                    <span className="thumb-play">
                      <IconPlay />
                    </span>
                    {v.durationSec ? <span className="thumb-dur">{fmtClock(v.durationSec)}</span> : null}
                  </span>
                  <span className="video-title">{v.title}</span>
                  <span className="video-sub">
                    {resume > 30 ? `${fmtClock(resume)}부터 이어보기` : durationMin(v) ? `${durationMin(v)}분` : v.series ?? ''}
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

      <section className="storage-note">
        {info && info.quota > 0 && (
          <p>
            저장 공간: {fmtBytes(info.usage)} 사용 / 앱에 허용된 공간 {fmtBytes(info.quota)}
            {info.persisted === false ? ' · 영구 보관 미승인' : ''}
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
  const [confirmDel, setConfirmDel] = useState(false);
  return (
    <Sheet title={v.title} onClose={onClose}>
      <label className="field">
        <span>표시 이름</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={40} />
      </label>
      <button
        className="btn block"
        disabled={!title.trim()}
        onClick={() => {
          renameVideo(v.id, title.trim());
          toast('이름을 바꿨어요');
          onClose();
        }}
      >
        이름 저장
      </button>
      <p className="hint">
        {v.fileName} · {fmtBytes(v.size)} · {v.backend === 'opfs' ? '앱 파일 저장소' : '앱 데이터베이스'}에 보관 중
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
