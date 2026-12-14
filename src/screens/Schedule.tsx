import { useState } from 'react';
import { IconCheck, IconMore, IconPlay } from '../components/Icons';
import { useFamilyBookings } from '../lib/familyBookings';
import { HourPicker, Sheet, TypeBadge, TypePicker, useToast } from '../components/ui';
import { useStore, useMyColor } from '../lib/store/context';
import { TYPE_META, type Session, type WorkoutType } from '../lib/types';
import { getVideo } from '../lib/videos/library';

const STATUS_LABEL: Record<Session['status'], string> = { planned: '예약됨', done: '완료', skipped: '건너뜀' };

/** 그날 운동들의 유형이 하나로 모이면 '유산소 데이'처럼 표시 */
export function dayType(items: Session[]): WorkoutType | null {
  const types = [...new Set(items.filter((s) => s.status !== 'skipped' && s.type).map((s) => s.type!))];
  return types.length === 1 ? types[0] : null;
}

export function ClassCard({
  s,
  onPlay,
  onMore,
  hideTime = false
}: {
  s: Session;
  onPlay: (v: string, sid?: string) => void;
  onMore: () => void;
  /** 시간대 슬롯 안에서는 시간 칸을 빼고 보여 준다 */
  hideTime?: boolean;
}) {
  const store = useStore();
  const myColor = useMyColor();
  const toast = useToast();
  const video = getVideo(s.videoId);
  const done = s.status === 'done';
  const color = s.type ? TYPE_META[s.type].color : myColor;

  function toggleDone() {
    const next = done ? 'planned' : 'done';
    store.update(s.id, { status: next, completedAt: next === 'done' ? Date.now() : null });
    if (next === 'done') toast('수고했어요! 완료로 기록했어요');
  }

  return (
    <article className={`class-card ${s.status} ${hideTime ? 'in-slot' : ''}`} style={{ ['--type' as string]: color }}>
      {!hideTime && (
        <div className="cc-time">
          <span className="num">{s.plannedTime ?? '자유'}</span>
          {s.durationMin ? <span className="cc-dur">{s.durationMin}분</span> : null}
        </div>
      )}
      <div className="cc-body">
        <div className="cc-tags">
          <TypeBadge type={s.type} size="sm" />
          <span className={`status-pill ${s.status}`}>{STATUS_LABEL[s.status]}</span>
          {s.videoId && !video && <span className="status-pill warn">영상 없음</span>}
          {hideTime && s.durationMin ? <span className="cc-dur-inline">{s.durationMin}분</span> : null}
        </div>
        <h3 className="cc-title">{s.title}</h3>
        {s.note ? <p className="cc-note">{s.note}</p> : null}
        <div className="cc-actions">
          {video && s.status !== 'skipped' && (
            <button className="btn play" onClick={() => onPlay(video.id, s.id)} aria-label={`${s.title} 영상 재생`}>
              <IconPlay /> 시작
            </button>
          )}
          <button className={`check ${done ? 'on' : ''}`} aria-pressed={done} aria-label={done ? '완료 취소' : '완료로 표시'} onClick={toggleDone}>
            <IconCheck />
          </button>
          <button className="icon-btn" aria-label="더 보기" onClick={onMore}>
            <IconMore />
          </button>
        </div>
      </div>
    </article>
  );
}

export function SessionMenu({ s, onClose }: { s: Session; onClose: () => void }) {
  const store = useStore();
  const toast = useToast();
  const [note, setNote] = useState(s.note ?? '');
  const [type, setType] = useState<WorkoutType | null>(s.type ?? null);
  const [time, setTime] = useState(s.plannedTime ?? '');
  const family = useFamilyBookings(s.date, s.id);
  const [confirmDel, setConfirmDel] = useState(false);
  return (
    <Sheet title={s.title} onClose={onClose}>
      <div className="field">
        <span>운동 유형</span>
        <TypePicker value={type} onChange={setType} />
      </div>
      <HourPicker value={time} onChange={setTime} label="시작 시간" family={family} />
      <label className="field">
        <span>메모</span>
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={80} placeholder="예: 덤벨 5kg" />
      </label>
      <button
        className="btn primary block"
        onClick={() => {
          store.update(s.id, { note: note.trim(), type, plannedTime: time || null });
          toast('변경 내용을 저장했어요');
          onClose();
        }}
      >
        저장
      </button>
      {s.status !== 'skipped' ? (
        <button
          className="btn block"
          onClick={() => {
            store.update(s.id, { status: 'skipped', completedAt: null });
            onClose();
          }}
        >
          건너뜀으로 표시
        </button>
      ) : (
        <button
          className="btn block"
          onClick={() => {
            store.update(s.id, { status: 'planned' });
            onClose();
          }}
        >
          다시 예약으로 되돌리기
        </button>
      )}
      {confirmDel ? (
        <button
          className="btn danger block"
          onClick={() => {
            store.remove(s.id);
            toast('삭제했어요');
            onClose();
          }}
        >
          정말 삭제
        </button>
      ) : (
        <button className="btn ghost-danger block" onClick={() => setConfirmDel(true)}>
          삭제
        </button>
      )}
    </Sheet>
  );
}
