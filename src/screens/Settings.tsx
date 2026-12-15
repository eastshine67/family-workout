import { useEffect, useState } from 'react';
import { IconClose } from '../components/Icons';
import { NotifySettings } from '../components/NotifySettings';
import { AvatarPicker, fmtBytes, isStandalone, useToast } from '../components/ui';
import { clearFirebaseConfig, envConfig, saveFirebaseConfigText } from '../lib/config';
import { useStore, useMyColor } from '../lib/store/context';
import { DEFAULT_WEEKLY_GOAL } from '../lib/types';
import { APP_NAME } from './Auth';
import { requestPersist, storageInfo, type StorageInfo } from '../lib/videos/storage';

export function Settings({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const myColor = useMyColor();
  const toast = useToast();
  const [name, setName] = useState(store.me.name);
  const [photo, setPhoto] = useState<string | null>(store.me.photo ?? null);
  const [character, setCharacter] = useState<string | null>(store.me.character ?? null);
  const [code, setCode] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [goal, setGoal] = useState(store.me.weeklyGoal ?? DEFAULT_WEEKLY_GOAL);
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [cfgText, setCfgText] = useState('');
  const [cfgErr, setCfgErr] = useState('');

  useEffect(() => {
    storageInfo().then(setInfo);
    store.getInviteCode?.().then(setCode);
  }, [store]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function saveProfile() {
    setSaving(true);
    try {
      await store.saveProfile({ name: name.trim() || store.me.name, photo, character, weeklyGoal: goal });
      toast('프로필을 저장했어요');
    } catch {
      toast('저장하지 못했어요. 인터넷 연결을 확인해 주세요');
    } finally {
      setSaving(false);
    }
  }

  function connect() {
    if (!saveFirebaseConfigText(cfgText)) {
      setCfgErr('설정값을 읽지 못했어요. apiKey, projectId, appId가 들어 있는지 확인하세요.');
      return;
    }
    location.reload();
  }

  return (
    <div className="page-overlay" role="dialog" aria-modal="true" aria-label="설정">
      <div className="page-head">
        <h1>설정</h1>
        <button className="icon-btn" onClick={onClose} aria-label="닫기">
          <IconClose />
        </button>
      </div>
      <div className="page-body">
        <section className="set-group">
          <h2>내 프로필</h2>
          <AvatarPicker
            character={character}
            photo={photo}
            onChange={(v) => {
              setCharacter(v.character);
              setPhoto(v.photo);
            }}
            name={name}
            color={myColor}
          />
          <label className="field">
            <span>가족에게 보일 이름</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={12} placeholder="예: 동엽, 지민" />
          </label>
          <div className="field">
            <span>주간 목표(가족에게도 보여요)</span>
            <div className="stepper" role="group" aria-label="주간 목표 횟수">
              <button className="icon-btn" aria-label="목표 줄이기" disabled={goal <= 1} onClick={() => setGoal((g) => Math.max(1, g - 1))}>
                −
              </button>
              <span className="num stepper-val">주 {goal}회</span>
              <button className="icon-btn" aria-label="목표 늘리기" disabled={goal >= 7} onClick={() => setGoal((g) => Math.min(7, g + 1))}>
                +
              </button>
            </div>
          </div>
          <button className="btn block" disabled={saving} onClick={saveProfile}>
            {saving ? '저장하는 중…' : '프로필 저장'}
          </button>
        </section>

        <NotifySettings />

        <section className="set-group">
          <h2>가족 공유</h2>
          {store.mode === 'cloud' ? (
            <>
              <p className="set-line">
                <span className="ok-dot" /> 연결됨, {store.email}
              </p>
              {code && (
                <div className="invite">
                  <span className="invite-label">가족 초대 코드</span>
                  <span className="invite-code num">{code}</span>
                  <span className="hint">새 가족은 앱의 ‘가입하기’에서 이 코드를 입력하면 돼요.</span>
                </div>
              )}
              <p className="hint">기록은 가족과 실시간으로 공유되고, 인터넷이 끊겨도 저장했다가 연결되면 자동으로 올라가요.</p>
              <button className="btn block" onClick={() => store.signOut?.()}>
                로그아웃
              </button>
              {!envConfig && (
                <button
                  className="btn ghost-danger block"
                  onClick={async () => {
                    await store.signOut?.();
                    clearFirebaseConfig();
                    location.reload();
                  }}
                >
                  이 기기에서 연결 해제
                </button>
              )}
            </>
          ) : (
            <>
              <p className="set-line">이 기기에만 저장하는 중이에요.</p>
              {!envConfig && (
                <>
                  <label className="field">
                    <span>Firebase 웹 앱 설정값 붙여넣기</span>
                    <textarea
                      rows={5}
                      value={cfgText}
                      onChange={(e) => {
                        setCfgText(e.target.value);
                        setCfgErr('');
                      }}
                      placeholder={'const firebaseConfig = {\n  apiKey: "...",\n  projectId: "...",\n  appId: "..."\n};'}
                      spellCheck={false}
                      autoCapitalize="off"
                      autoCorrect="off"
                    />
                  </label>
                  {cfgErr && <p className="err">{cfgErr}</p>}
                  <button className="btn primary block" disabled={!cfgText.trim()} onClick={connect}>
                    연결하고 로그인
                  </button>
                  <p className="hint">연결하면 가족 계정으로 로그인하게 돼요. 이 기기에만 저장한 기록은 옮겨지지 않아요.</p>
                </>
              )}
            </>
          )}
        </section>

        <section className="set-group">
          <h2>영상 저장 공간</h2>
          {info && (
            <>
              <p className="set-line">
                {fmtBytes(info.usage)} 사용 중{info.quota ? ` / 허용 ${fmtBytes(info.quota)}` : ''}
              </p>
              <p className="set-line">
                영구 보관:{' '}
                {info.persisted === true ? '승인됨' : info.persisted === false ? '아직 승인 안 됨' : '확인 불가'}
              </p>
            </>
          )}
          {info?.persisted === false && (
            <button
              className="btn block"
              onClick={async () => {
                const ok = await requestPersist();
                setInfo(await storageInfo());
                toast(ok ? '영구 보관이 승인됐어요' : '아직 승인되지 않았어요. 홈 화면 앱으로 쓰면 승인될 수 있어요');
              }}
            >
              영구 보관 요청
            </button>
          )}
          <p className="hint">
            {isStandalone()
              ? '홈 화면 앱으로 실행 중이에요.'
              : '홈 화면에 추가해서 쓰면 iPhone이 영상을 지울 가능성이 줄어요.'}
          </p>
        </section>

        <section className="set-group">
          <h2>앱 정보</h2>
          <p className="set-line">{APP_NAME} v1.2.0</p>
          <p className="hint">영상은 각자의 iPhone 안에만 저장되고, 서버에는 운동 계획과 기록만 저장돼요.</p>
        </section>
      </div>
    </div>
  );
}
