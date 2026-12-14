import { useEffect, useMemo, useRef, useState } from 'react';
import { IconClose, IconDownload, IconMore, IconPlay, IconPlus, IconUpload } from '../components/Icons';
import { Sheet, TypePicker, fmtBytes, useToast } from '../components/ui';
import { fmtClock, todayStr } from '../lib/date';
import { useMembers } from '../lib/store/context';
import { TYPE_META, WORKOUT_TYPES, textFill, type WorkoutType } from '../lib/types';
import {
  deriveId,
  deriveTitle,
  durationMin,
  getRemoteService,
  getResume,
  importFiles,
  removeFromDevice,
  removeFromServer,
  saveToDevice,
  serverBytes,
  updateVideo,
  uploadFiles,
  uploadLocal,
  useVideos,
  type VideoItem
} from '../lib/videos/library';
import { storageInfo, type StorageInfo } from '../lib/videos/storage';
import { dismissTransfer, useTransfers, type Transfer } from '../lib/videos/transfers';
import { AddSession } from './AddSession';

export function Videos({ onPlay }: { onPlay: (videoId: string) => void }) {
  const videos = useVideos();
  const transfers = useTransfers();
  const members = useMembers();
  const service = getRemoteService();
  const cloud = !!service;
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<File[] | null>(null);
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [showHelp, setShowHelp] = useState(false);
  const [filter, setFilter] = useState<WorkoutType | 'all'>('all');
  const [bookFor, setBookFor] = useState<string | null>(null);

  useEffect(() => {
    storageInfo().then(setInfo);
  }, [videos]);

  async function onFiles(files: FileList | null) {
    if (!files || !files.length) return;
    const list = Array.from(files);
    if (inputRef.current) inputRef.current.value = '';
    if (cloud) return setPending(list);
    const ok = await importFiles(list);
    if (ok) toast(`영상 ${ok}개를 이 기기에 저장했어요`);
  }

  const nameOf = (uid: string) => (uid === service?.uid ? '나' : members.find((m) => m.uid === uid)?.name ?? '가족');
  const presentTypes = WORKOUT_TYPES.filter((t) => videos.some((v) => v.type === t));
  const shown = useMemo(() => (filter === 'all' ? videos : videos.filter((v) => v.type === filter)), [videos, filter]);
  const resumeList = videos
    .map((v) => ({ v, at: getResume(v.id) }))
    .filter(({ v, at }) => at > 30 && (!v.durationSec || at < v.durationSec - 60));
  const featured = resumeList[0];
  const onServer = videos.filter((v) => v.remote).length;
  const onDevice = videos.filter((v) => v.local).length;
  const deviceBytes = videos.reduce((a, v) => a + (v.local?.size ?? 0), 0);
  const usedServer = serverBytes();
  const busy = transfers.some((t) => t.state === 'running' || t.state === 'waiting');
  const menuItem = menuFor ? videos.find((v) => v.id === menuFor) : undefined;

  let sub: string;
  if (cloud) sub = videos.length ? `가족 서버 ${onServer}개, 이 iPhone에 저장 ${onDevice}개` : '가족 서버에 올린 영상을 가족 모두 볼 수 있어요';
  else sub = videos.length ? `이 기기에 ${videos.length}개, ${fmtBytes(deviceBytes)}` : '영상은 이 기기 안에만 저장돼요';

  return (
    <div className="screen videos">
      <section className="intro-card" aria-label="운동 가이드 영상">
        <p className="eyebrow">AT-HOME LIBRARY</p>
        <h1>운동 가이드 영상</h1>
        <p className="intro-sub">{sub}</p>
        <button className="btn go pill" disabled={!cloud && busy} onClick={() => inputRef.current?.click()}>
          {cloud ? <IconUpload /> : <IconPlus />} {cloud ? '새 영상 올리기' : busy ? '저장하는 중…' : '새 영상 추가'}
        </button>
      </section>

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
          <button role="radio" aria-checked={filter === 'all'} className={`chip-btn all ${filter === 'all' ? 'on' : ''}`} onClick={() => setFilter('all')}>
            ALL <span className="num">{videos.length}</span>
          </button>
          {presentTypes.map((t) => (
            <button
              key={t}
              role="radio"
              aria-checked={filter === t}
              aria-label={`${TYPE_META[t].label} ${videos.filter((v) => v.type === t).length}개`}
              className={`chip-btn ${filter === t ? 'on' : ''}`}
              style={{ ['--type' as string]: TYPE_META[t].color }}
              onClick={() => setFilter(t)}
            >
              <span className="type-dot" aria-hidden="true" />
              {TYPE_META[t].en} <span aria-hidden="true">·</span> {TYPE_META[t].label}
            </button>
          ))}
        </div>
      )}

      {transfers.length > 0 && <TransferList list={transfers} />}

      {videos.length === 0 ? (
        <div className="empty">
          <p>
            {cloud
              ? '아직 가족 서버에 영상이 없어요. 영상을 iPhone ‘파일’ 앱에 옮긴 뒤 위 ‘새 영상 올리기’로 올리면, 가족 모두 바로 볼 수 있어요.'
              : '먼저 영상을 iPhone의 ‘파일’ 앱에 옮긴 뒤, 위 ‘새 영상 추가’로 가져오세요.'}
          </p>
          <button className="link" onClick={() => setShowHelp(true)}>
            영상 옮기는 방법
          </button>
        </div>
      ) : (
        <ul className="video-list vcards">
          {shown.map((v) => {
            const resume = getResume(v.id);
            const mins = durationMin(v);
            const where = cloud ? (v.local && v.remote ? 'iPhone에 저장됨' : v.remote ? '서버에서 재생' : '이 iPhone에만 있음') : '';
            return (
              <li key={v.id} className="video-row vcard">
                <div className="vthumb">
                  {v.thumb ? <img src={v.thumb} alt="" /> : <span className="thumb-fallback">{v.title.slice(0, 1)}</span>}
                  <span className="vshade" aria-hidden="true" />
                  <span className="vpills">
                    {v.type && (
                      <span className="vpill" style={textFill(TYPE_META[v.type].color)}>
                        {TYPE_META[v.type].label}
                      </span>
                    )}
                    {mins ? <span className="vpill dark num">{mins} MIN</span> : null}
                  </span>
                  {where && <span className={`where ${v.local ? 'on-device' : v.remote ? 'on-server' : 'device-only'}`}>{where}</span>}
                  <button className="vplay" onClick={() => onPlay(v.id)} aria-label={`${v.title} 재생`}>
                    <IconPlay />
                  </button>
                  {v.durationSec && resume > 30 ? (
                    <span className="thumb-progress" style={{ width: `${Math.min(100, (resume / v.durationSec) * 100)}%` }} />
                  ) : null}
                </div>
                <div className="vbody">
                  <h3 className="video-title">{v.title}</h3>
                  <p className="video-sub">
                    {[
                      v.durationSec ? `길이 ${fmtClock(v.durationSec)}` : '',
                      v.type ? `${TYPE_META[v.type].label} 운동` : '',
                      !cloud && v.series ? v.series : ''
                    ]
                      .filter(Boolean)
                      .join(', ') || '유형을 정하려면 ··· 버튼을 누르세요'}
                  </p>
                  <div className="vactions">
                    <button className="btn dark pill" aria-label={`${v.title} 가이드 시청`} onClick={() => onPlay(v.id)}>
                      <IconPlay /> 가이드 시청
                    </button>
                    <button className="btn outline pill" aria-label={`${v.title}로 운동 예약`} onClick={() => setBookFor(v.id)}>
                      클래스 예약
                    </button>
                    <button className="icon-btn video-more" aria-label={`${v.title} 관리`} onClick={() => setMenuFor(v.id)}>
                      <IconMore />
                    </button>
                  </div>
                </div>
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

      <section className="storage-note">
        {cloud && service && (
          <div className="usage">
            <p>
              가족 서버 사용량 <b className="num">{fmtBytes(usedServer)}</b> / 무료 {fmtBytes(service.freeBytes)}
            </p>
            <span className="bar" role="progressbar" aria-label="가족 서버 사용량" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((usedServer / service.freeBytes) * 100)}>
              <span style={{ width: `${Math.min(100, (usedServer / service.freeBytes) * 100)}%` }} />
            </span>
          </div>
        )}
        {info && info.quota > 0 && (
          <p>
            {cloud ? '이 iPhone' : '저장 공간'}: {fmtBytes(info.usage)} 사용, 앱에 허용된 공간 {fmtBytes(info.quota)}
            {info.persisted === false ? ' (영구 보관 미승인)' : ''}
          </p>
        )}
        <button className="link" onClick={() => setShowHelp(true)}>
          영상 옮기는 방법
        </button>
      </section>

      {menuItem && <VideoMenu v={menuItem} uploaderName={menuItem.remote ? nameOf(menuItem.remote.uploadedBy) : ''} onClose={() => setMenuFor(null)} />}
      {pending && <UploadSheet files={pending} onClose={() => setPending(null)} />}
      {showHelp && <HelpSheet cloud={cloud} onClose={() => setShowHelp(false)} />}
      {bookFor && <AddSession date={todayStr()} initialVideoId={bookFor} onClose={() => setBookFor(null)} />}
    </div>
  );
}

const KIND_LABEL: Record<Transfer['kind'], string> = {
  upload: '서버에 올리는 중',
  download: 'iPhone에 저장하는 중',
  import: '이 기기에 저장하는 중'
};

function TransferList({ list }: { list: Transfer[] }) {
  return (
    <ul className="jobs" aria-live="polite">
      {list.map((t) => (
        <li key={t.key} className={t.state === 'error' ? 'err' : ''}>
          <span className="job-head">
            <span className="job-name">{t.name}</span>
            {t.state === 'error' ? (
              <button className="icon-btn sm" aria-label={`${t.name} 알림 닫기`} onClick={() => dismissTransfer(t.key)}>
                <IconClose />
              </button>
            ) : t.cancel && t.state !== 'done' ? (
              <button className="link sm" onClick={t.cancel}>
                취소
              </button>
            ) : null}
          </span>
          {t.state === 'error' ? (
            <span className="job-err">{t.error}</span>
          ) : (
            <>
              <span className="bar" role="progressbar" aria-label={`${t.name} ${KIND_LABEL[t.kind]}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(t.progress * 100)}>
                <span style={{ width: `${Math.round(t.progress * 100)}%` }} />
              </span>
              <span className="job-state">
                {t.state === 'waiting' ? '차례를 기다리는 중' : t.state === 'done' ? '완료' : `${KIND_LABEL[t.kind]} ${Math.round(t.progress * 100)}%`}
              </span>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

function UploadSheet({ files, onClose }: { files: File[]; onClose: () => void }) {
  const service = getRemoteService();
  const videos = useVideos();
  const [keepLocal, setKeepLocal] = useState(false);
  const rows = files.map((f) => {
    const id = deriveId(f.name);
    const v = videos.find((x) => x.id === id);
    return { f, title: deriveTitle(f.name).title, exists: !!v?.remote, onDevice: !!v?.local };
  });
  const todo = rows.filter((r) => !r.exists);
  const addBytes = todo.reduce((a, r) => a + r.f.size, 0);
  const after = serverBytes() + addBytes;
  const free = service?.freeBytes ?? 0;
  return (
    <Sheet title="가족 서버에 올리기" onClose={onClose}>
      <ul className="upload-list">
        {rows.map((r) => (
          <li key={r.f.name} className={r.exists ? 'skip' : ''}>
            <span className="upload-name">{r.title}</span>
            <span className="upload-size num">{r.exists ? '이미 있음' : fmtBytes(r.f.size)}</span>
          </li>
        ))}
      </ul>
      {todo.length > 0 ? (
        <>
          <p className={`hint ${free && after > free ? 'warn-text' : ''}`}>
            올린 뒤 서버 사용량 {fmtBytes(after)} / 무료 {fmtBytes(free)}
            {free && after > free ? '. 무료 용량을 넘으면 요금이 나올 수 있어요.' : ''}
          </p>
          <label className="check-row">
            <input type="checkbox" checked={keepLocal} onChange={(e) => setKeepLocal(e.target.checked)} />
            <span>
              이 iPhone에도 저장
              <small>인터넷 없이 볼 수 있지만 iPhone 공간을 그만큼 써요</small>
            </span>
          </label>
          <p className="hint">올리는 동안 이 앱을 열어 두세요. 다른 앱으로 가거나 화면이 꺼지면 멈출 수 있어요. Wi‑Fi에서 올리길 권해요.</p>
          <button
            className="btn primary block"
            onClick={() => {
              uploadFiles(
                todo.map((r) => r.f),
                keepLocal
              );
              onClose();
            }}
          >
            <IconUpload /> {todo.length}개 올리기
          </button>
        </>
      ) : (
        <p className="hint">고른 영상이 모두 이미 가족 서버에 있어요.</p>
      )}
    </Sheet>
  );
}

function VideoMenu({ v, uploaderName, onClose }: { v: VideoItem; uploaderName: string; onClose: () => void }) {
  const toast = useToast();
  const service = getRemoteService();
  const transfers = useTransfers();
  const [title, setTitle] = useState(v.title);
  const [type, setType] = useState<WorkoutType | null>(v.type ?? null);
  const [saving, setSaving] = useState(false);
  const [confirm, setConfirm] = useState<'device' | 'server' | null>(null);
  const busy = transfers.some((t) => t.videoId === v.id && (t.state === 'running' || t.state === 'waiting'));
  const mine = !!v.remote && v.remote.uploadedBy === service?.uid;
  const cloud = !!service;

  async function save() {
    setSaving(true);
    try {
      await updateVideo(v.id, { title: title.trim(), type });
      toast(v.remote ? '가족 모두에게 바꿨어요' : '저장했어요');
      onClose();
    } catch (e) {
      console.error(e);
      toast('저장하지 못했어요. 인터넷 연결을 확인해 주세요');
      setSaving(false);
    }
  }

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
      <button className="btn primary block" disabled={!title.trim() || saving} onClick={save}>
        {saving ? '저장하는 중…' : '저장'}
      </button>

      <p className="hint">
        {fmtBytes(v.size)}
        {v.remote ? `, ${uploaderName === '나' ? '내가' : `${uploaderName}님이`} 올린 영상` : ''}
        {v.local ? `, 이 ${cloud ? 'iPhone' : '기기'}에 저장됨` : ''}
      </p>

      {cloud && (
        <section className="menu-group" aria-label="이 iPhone">
          <h3>이 iPhone</h3>
          {v.local ? (
            confirm === 'device' ? (
              <button
                className="btn danger block"
                onClick={async () => {
                  await removeFromDevice(v.id);
                  toast('이 iPhone에서 지웠어요');
                  onClose();
                }}
              >
                정말 지우기
              </button>
            ) : (
              <>
                <button className="btn ghost-danger block" onClick={() => setConfirm('device')}>
                  이 iPhone에서 지우기
                </button>
                {v.remote && <p className="hint">가족 서버에는 그대로 남아서, 인터넷이 되면 계속 볼 수 있어요.</p>}
              </>
            )
          ) : (
            <>
              <button
                className="btn block"
                disabled={busy}
                onClick={() => {
                  saveToDevice(v.id);
                  onClose();
                }}
              >
                <IconDownload /> iPhone에 저장
              </button>
              <p className="hint">한 번 저장하면 인터넷 없이 보고, 데이터도 아낄 수 있어요.</p>
            </>
          )}
        </section>
      )}

      {cloud && (
        <section className="menu-group" aria-label="가족 서버">
          <h3>가족 서버</h3>
          {!v.remote ? (
            <>
              <button
                className="btn block"
                disabled={busy}
                onClick={() => {
                  uploadLocal(v.id);
                  onClose();
                }}
              >
                <IconUpload /> 가족 서버에 올리기
              </button>
              <p className="hint">올리면 가족 모두 각자 iPhone에서 볼 수 있어요.</p>
            </>
          ) : mine ? (
            confirm === 'server' ? (
              <button
                className="btn danger block"
                onClick={async () => {
                  try {
                    await removeFromServer(v.id);
                    toast('가족 서버에서 지웠어요');
                    onClose();
                  } catch (e) {
                    console.error(e);
                    toast('지우지 못했어요. 인터넷 연결을 확인해 주세요');
                  }
                }}
              >
                정말 지우기(가족 모두 못 보게 돼요)
              </button>
            ) : (
              <button className="btn ghost-danger block" onClick={() => setConfirm('server')}>
                가족 서버에서 지우기
              </button>
            )
          ) : (
            <p className="hint">서버에서 지우기는 올린 사람({uploaderName})만 할 수 있어요.</p>
          )}
        </section>
      )}

      {!cloud &&
        (confirm === 'device' ? (
          <button
            className="btn danger block"
            onClick={async () => {
              await removeFromDevice(v.id);
              toast('이 기기에서 영상을 지웠어요');
              onClose();
            }}
          >
            정말 지우기
          </button>
        ) : (
          <button className="btn ghost-danger block" onClick={() => setConfirm('device')}>
            이 기기에서 지우기
          </button>
        ))}
    </Sheet>
  );
}

export function HelpSheet({ cloud, onClose }: { cloud: boolean; onClose: () => void }) {
  return (
    <Sheet title="영상 옮기는 방법" onClose={onClose}>
      <ol className="steps">
        <li>
          <b>Mac이 있으면</b> 영상 파일을 AirDrop으로 iPhone에 보내고, ‘파일에 저장’을 고르세요.
        </li>
        <li>
          <b>Windows PC라면</b> 영상 폴더를 공유 폴더로 설정한 뒤, iPhone ‘파일’ 앱 → 오른쪽 위 ··· → ‘서버에 연결’에서 PC 주소(smb://PC의 IP)를 입력해 iPhone으로 복사하세요.
        </li>
        {cloud ? (
          <>
            <li>이 앱의 ‘영상 올리기’를 누르고 파일을 고르면 가족 서버에 올라가요. 여러 개를 한 번에 골라도 돼요.</li>
            <li>한 사람만 올리면 가족 모두 각자 iPhone에서 바로 볼 수 있어요. 자주 보는 영상은 영상 메뉴(···)에서 ‘iPhone에 저장’하면 인터넷 없이 볼 수 있어요.</li>
          </>
        ) : (
          <>
            <li>이 앱의 ‘영상 가져오기’를 누르고 파일을 고르면 앱 안에 저장돼요. 여러 개를 한 번에 골라도 돼요.</li>
            <li>가져온 뒤에는 ‘파일’ 앱에 남은 사본을 지워도 돼요. 원본은 PC에 보관해 두세요.</li>
          </>
        )}
      </ol>
      <p className="hint">
        {cloud
          ? '가족 서버의 영상은 가족 초대 코드로 가입한 계정만 볼 수 있어요.'
          : '영상은 인터넷이나 다른 가족의 기기로 전송되지 않아요. 가족마다 각자 iPhone에서 한 번씩 가져오면 돼요.'}
      </p>
    </Sheet>
  );
}
