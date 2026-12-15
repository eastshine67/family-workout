import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFamilyBookings } from '../lib/familyBookings';
import { HourPicker, Sheet, TypeBadge, TypePicker, useToast } from '../components/ui';
import { longKo, todayStr } from '../lib/date';
import { useStore } from '../lib/store/context';
import { TYPE_META, WORKOUT_TYPES, type WorkoutType } from '../lib/types';
import { durationMin, useVideos } from '../lib/videos/library';
import { lastWatchedAmong } from '../lib/videos/watched';
import { IconCheck } from '../components/Icons';

export function AddSession({
  date,
  onClose,
  initialTime = '',
  initialVideoId = null
}: {
  date: string;
  onClose: () => void;
  /** 시간대 슬롯에서 열면 그 시간("HH:00")이 미리 골라진다 */
  initialTime?: string;
  /** AT-HOME의 '클래스 예약'에서 열면 그 영상이 미리 골라진다 */
  initialVideoId?: string | null;
}) {
  const store = useStore();
  const toast = useToast();
  const videos = useVideos();
  const [kind, setKind] = useState<'video' | 'custom'>(videos.length ? 'video' : 'custom');
  const [filter, setFilter] = useState<WorkoutType | 'all'>('all');
  const [videoId, setVideoId] = useState<string | null>(initialVideoId);
  const [title, setTitle] = useState('');
  const [type, setType] = useState<WorkoutType | null>(null);
  const [minutes, setMinutes] = useState('');
  const [time, setTime] = useState(initialTime);
  const family = useFamilyBookings(date);
  const [note, setNote] = useState('');
  const isPast = date < todayStr();
  const canBeDone = date <= todayStr();
  const [done, setDone] = useState(isPast);

  // 등록한 날짜가 오래된 순(서버 영상 = 올린 시각, 이 iPhone 영상 = 가져온 시각)
  const ordered = useMemo(
    () =>
      videos
        .map((v) => ({ v, at: v.remote?.uploadedAt ?? v.local?.importedAt ?? 0 }))
        .sort((a, b) => a.at - b.at || a.v.title.localeCompare(b.v.title, 'ko'))
        .map((x) => x.v),
    [videos]
  );
  const shown = useMemo(() => (filter === 'all' ? ordered : ordered.filter((v) => v.type === filter)), [ordered, filter]);
  // 이 사람이 가장 최근에 본 영상(이 iPhone 기록)
  const recentId = useMemo(() => lastWatchedAmong(store.me.uid, videos.map((v) => v.id)), [store.me.uid, videos]);
  const stripRef = useRef<HTMLUListElement>(null);
  // 처음 열 때·유형을 바꿀 때: 골라 둔 영상, 없으면 최근 본 영상 자리로 넘겨 둔다(순서는 그대로)
  useLayoutEffect(() => {
    const strip = stripRef.current;
    if (!strip) return;
    const target = [initialVideoId, recentId].find((id) => id && shown.some((v) => v.id === id));
    const el = target ? strip.querySelector<HTMLElement>(`[data-vid="${CSS.escape(target)}"]`) : null;
    // ul은 position: relative → li의 offsetLeft는 목록 안 위치
    strip.scrollLeft = el ? el.offsetLeft - parseFloat(getComputedStyle(strip).paddingLeft || '0') : 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, kind, shown.length]);
  const presentTypes = WORKOUT_TYPES.filter((t) => videos.some((v) => v.type === t));
  const picked = videos.find((v) => v.id === videoId);
  const ready = kind === 'video' ? !!picked : title.trim().length > 0;

  async function save() {
    if (!ready) return;
    const mins = kind === 'video' ? durationMin(picked) : minutes ? Number(minutes) : null;
    await store.add({
      date,
      title: kind === 'video' ? picked!.title : title.trim(),
      videoId: kind === 'video' ? picked!.id : null,
      type: kind === 'video' ? picked!.type ?? null : type,
      plannedTime: time || null,
      status: done ? 'done' : 'planned',
      durationMin: mins,
      note: note.trim(),
      completedAt: done ? Date.now() : null
    });
    toast(done ? '완료 기록을 추가했어요' : `${longKo(date)} 운동을 예약했어요`);
    onClose();
  }

  return (
    <Sheet title={`${longKo(date)} ${isPast ? '운동 기록' : '클래스 예약'}`} onClose={onClose}>
      <div className="seg" role="tablist" aria-label="운동 종류">
        <button role="tab" aria-selected={kind === 'video'} className={kind === 'video' ? 'on' : ''} onClick={() => setKind('video')}>
          가이드 영상
        </button>
        <button role="tab" aria-selected={kind === 'custom'} className={kind === 'custom' ? 'on' : ''} onClick={() => setKind('custom')}>
          직접 입력
        </button>
      </div>

      {kind === 'video' ? (
        videos.length ? (
          <>
            {presentTypes.length > 1 && (
              <div className="filter-row" role="radiogroup" aria-label="유형으로 거르기">
                <button role="radio" aria-checked={filter === 'all'} className={`chip-btn ${filter === 'all' ? 'on' : ''}`} onClick={() => setFilter('all')}>
                  전체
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
                    {TYPE_META[t].label}
                  </button>
                ))}
              </div>
            )}
            <div className="vpick-wrap">
              <ul className="vpick" role="listbox" aria-label={`영상 선택, ${shown.length}개`} ref={stripRef}>
                {shown.map((v) => {
                  const on = v.id === videoId;
                  const mins = durationMin(v);
                  return (
                    <li key={v.id} data-vid={v.id}>
                      <button role="option" aria-selected={on} className={`vpick-card ${on ? 'on' : ''}`} onClick={() => setVideoId(v.id)}>
                        <span className="vpick-thumb">
                          {v.thumb ? <img src={v.thumb} alt="" /> : <span className="vpick-fallback">{v.title.slice(0, 1)}</span>}
                          {v.id === recentId && <span className="vpick-recent">최근 시청</span>}
                          {on && (
                            <span className="vpick-check" aria-hidden="true">
                              <IconCheck />
                            </span>
                          )}
                        </span>
                        <span className="vpick-title">{v.title}</span>
                        <span className="vpick-sub">
                          <TypeBadge type={v.type} size="sm" />
                          {mins ? <span className="num">{mins}분</span> : null}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
              {shown.length > 2 && <p className="vpick-hint">옆으로 넘겨 영상 {shown.length}개를 모두 볼 수 있어요</p>}
            </div>
          </>
        ) : (
          <p className="hint">아직 영상이 없어요. AT-HOME 탭에서 먼저 영상을 추가하거나, 직접 입력으로 예약하세요.</p>
        )
      ) : (
        <>
          <div className="field-row">
            <label className="field grow">
              <span>운동 이름</span>
              <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="예: 걷기, 스트레칭" maxLength={40} />
            </label>
            <label className="field mins">
              <span>시간(분)</span>
              <input inputMode="numeric" pattern="[0-9]*" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="30" />
            </label>
          </div>
          <div className="field">
            <span>운동 유형</span>
            <TypePicker value={type} onChange={setType} />
          </div>
        </>
      )}

      <HourPicker value={time} onChange={setTime} family={family} />

      <label className="field">
        <span>메모(선택)</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="예: 덤벨 5kg" maxLength={80} />
      </label>

      {canBeDone && (
        <label className="toggle">
          <input type="checkbox" checked={done} onChange={(e) => setDone(e.target.checked)} />
          <span>이미 끝낸 운동이에요</span>
        </label>
      )}

      <button className="btn primary block" disabled={!ready} onClick={save}>
        {done ? '완료 기록 추가' : '예약하기'}
      </button>
    </Sheet>
  );
}
