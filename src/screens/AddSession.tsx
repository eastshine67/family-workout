import { useState } from 'react';
import { Sheet, useToast } from '../components/ui';
import { longKo, todayStr } from '../lib/date';
import { useStore } from '../lib/store/context';
import { durationMin, useVideos } from '../lib/videos/library';

export function AddSession({ date, onClose }: { date: string; onClose: () => void }) {
  const store = useStore();
  const toast = useToast();
  const videos = useVideos();
  const [kind, setKind] = useState<'video' | 'custom'>(videos.length ? 'video' : 'custom');
  const [videoId, setVideoId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [minutes, setMinutes] = useState('');
  const [time, setTime] = useState('');
  const [note, setNote] = useState('');
  const canBeDone = date <= todayStr();
  const [done, setDone] = useState(false);

  const picked = videos.find((v) => v.id === videoId);
  const ready = kind === 'video' ? !!picked : title.trim().length > 0;

  async function save() {
    if (!ready) return;
    const mins = kind === 'video' ? durationMin(picked) : minutes ? Number(minutes) : null;
    await store.add({
      date,
      title: kind === 'video' ? picked!.title : title.trim(),
      videoId: kind === 'video' ? picked!.id : null,
      plannedTime: time || null,
      status: done ? 'done' : 'planned',
      durationMin: mins,
      note: note.trim(),
      completedAt: done ? Date.now() : null
    });
    toast(done ? '완료 기록을 추가했어요' : '운동 계획을 추가했어요');
    onClose();
  }

  return (
    <Sheet title={`${longKo(date)} 운동 추가`} onClose={onClose}>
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
          <ul className="pick-list" role="listbox" aria-label="영상 선택">
            {videos.map((v) => (
              <li key={v.id}>
                <button role="option" aria-selected={v.id === videoId} className={`pick ${v.id === videoId ? 'on' : ''}`} onClick={() => setVideoId(v.id)}>
                  <span className="pick-title">{v.title}</span>
                  <span className="pick-sub">{durationMin(v) ? `${durationMin(v)}분` : ''}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">아직 가져온 영상이 없어요. 영상 탭에서 먼저 가져오거나, 직접 입력으로 추가하세요.</p>
        )
      ) : (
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
      )}

      <div className="field-row">
        <label className="field grow">
          <span>시작 시각(선택)</span>
          <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
      </div>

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
        {done ? '완료 기록 추가' : '계획 추가'}
      </button>
    </Sheet>
  );
}
