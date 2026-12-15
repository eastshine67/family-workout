import { useEffect, useState } from 'react';
import { disablePush, enablePush, isSubscribed, permission, pushSupport, sendTestPush } from '../lib/push';
import { useStore } from '../lib/store/context';
import { isDemoBuild } from '../lib/config';
import type { NotifyKind } from '../lib/types';
import { useToast } from './ui';

const KINDS: { id: NotifyKind; label: string; sub: string }[] = [
  { id: 'remind', label: '예약 30분 전', sub: '내가 예약한 운동이 곧 시작할 때' },
  { id: 'booking', label: '가족 새 예약', sub: '다른 가족이 운동을 예약했을 때' },
  { id: 'reaction', label: '내 기록에 리액션', sub: '가족이 이모지로 반응했을 때' },
  { id: 'comment', label: '내 기록에 코멘트', sub: '가족이 코멘트를 남겼을 때' }
];

/** 설정의 '알림': 이 iPhone 알림 켜기·끄기·테스트, 종류별 켜고 끄기(모든 기기에 적용) */
export function NotifySettings() {
  const store = useStore();
  const toast = useToast();
  const cloud = store.mode === 'cloud' && !isDemoBuild;
  const support = pushSupport();
  const [perm, setPerm] = useState(permission());
  const [subscribed, setSubscribed] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [prefs, setPrefs] = useState(store.me.notify ?? {});

  useEffect(() => {
    let alive = true;
    void isSubscribed().then((v) => alive && setSubscribed(v));
    return () => {
      alive = false;
    };
  }, []);

  async function turnOn() {
    setBusy(true);
    try {
      const r = await enablePush(store.me.uid);
      setPerm(permission());
      if (r === 'ok') {
        setSubscribed(true);
        toast('이 iPhone에서 알림을 받아요');
      } else if (r === 'denied') toast('알림이 허용되지 않았어요. 아래 안내대로 켜 주세요');
      else if (r === 'no-server') toast('알림 서버 설정이 아직 끝나지 않았어요');
      else toast('알림을 켜지 못했어요. 인터넷 연결을 확인해 주세요');
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    try {
      await disablePush(store.me.uid);
      setSubscribed(false);
      toast('이 iPhone 알림을 껐어요');
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    try {
      const n = await sendTestPush();
      toast(n ? '테스트 알림을 보냈어요' : '받을 기기가 없어요. 알림을 다시 켜 주세요');
    } catch {
      toast('보내지 못했어요. 알림 서버 설정을 확인해 주세요');
    } finally {
      setBusy(false);
    }
  }

  async function toggle(k: NotifyKind, on: boolean) {
    const next = { ...prefs, [k]: on };
    setPrefs(next);
    try {
      await store.saveProfile({ name: store.me.name, notify: next });
    } catch {
      setPrefs(prefs);
      toast('저장하지 못했어요. 인터넷 연결을 확인해 주세요');
    }
  }

  let status: JSX.Element;
  if (isDemoBuild) status = <p className="hint">미리보기에서는 알림을 보낼 수 없어요. 실제 앱에서 켜 주세요.</p>;
  else if (!cloud) status = <p className="hint">가족 서버에 연결하면 알림을 쓸 수 있어요.</p>;
  else if (support === 'not-standalone')
    status = (
      <p className="hint">
        알림은 홈 화면에 추가한 앱에서만 켤 수 있어요. Safari 아래쪽 <b>공유</b> → <b>홈 화면에 추가</b>를 한 뒤, 홈 화면의 앱을 열어 여기서 켜 주세요.
      </p>
    );
  else if (support === 'unsupported') status = <p className="hint">이 기기는 알림을 지원하지 않아요. iPhone을 iOS 16.4 이상으로 업데이트해 주세요.</p>;
  else if (perm === 'denied')
    status = (
      <p className="hint">
        알림이 꺼져 있어요. iPhone <b>설정</b> → <b>알림</b> → <b>우리 가족 운동앱</b>에서 <b>알림 허용</b>을 켜 주세요.
      </p>
    );
  else if (subscribed)
    status = (
      <>
        <p className="notify-on">
          <span className="sync-dot on" aria-hidden="true" />이 iPhone에서 알림을 받고 있어요.
        </p>
        <div className="notify-actions">
          <button className="btn outline pill" disabled={busy} onClick={() => void test()}>
            테스트 알림 보내기
          </button>
          <button className="link" disabled={busy} onClick={() => void turnOff()}>
            이 iPhone 알림 끄기
          </button>
        </div>
      </>
    );
  else
    status = (
      <>
        <p className="hint">알림을 켜면 운동 30분 전과 가족 소식을 앱이 꺼져 있어도 알려 드려요.</p>
        <button className="btn primary block" disabled={busy || subscribed === null} onClick={() => void turnOn()}>
          {busy ? '켜는 중…' : '알림 켜기'}
        </button>
      </>
    );

  return (
    <section className="set-group" aria-labelledby="notify-h">
      <h2 id="notify-h">알림</h2>
      {status}
      <ul className="notify-kinds" aria-label="알림 종류">
        {KINDS.map((k) => {
          const on = prefs[k.id] !== false;
          return (
            <li key={k.id}>
              <span className="nk-text">
                <b>{k.label}</b>
                <span>{k.sub}</span>
              </span>
              <button role="switch" aria-checked={on} aria-label={k.label} className={`switch ${on ? 'on' : ''}`} onClick={() => void toggle(k.id, !on)}>
                <span className="knob" />
              </button>
            </li>
          );
        })}
      </ul>
      <p className="hint small">종류별 설정은 내 모든 기기에 함께 적용돼요.</p>
    </section>
  );
}

/** 홈의 한 번만 보이는 안내: 홈 화면 앱인데 아직 알림을 정하지 않았을 때 */
export function NotifyTip() {
  const store = useStore();
  const toast = useToast();
  const [hide, setHide] = useState(() => {
    try {
      return localStorage.getItem('fw.notifyTip.closed') === '1';
    } catch {
      return false;
    }
  });
  const [busy, setBusy] = useState(false);
  if (hide || isDemoBuild || store.mode !== 'cloud' || pushSupport() !== 'ok' || permission() !== 'default') return null;
  const close = () => {
    setHide(true);
    try {
      localStorage.setItem('fw.notifyTip.closed', '1');
    } catch {
      /* 무시 */
    }
  };
  return (
    <div className="install-tip notify-tip">
      <p>
        <b>알림 켜기</b>: 운동 30분 전, 가족의 예약·리액션·코멘트를 앱이 꺼져 있어도 알려 드려요.
      </p>
      <div className="notify-tip-actions">
        <button
          className="btn primary pill"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const r = await enablePush(store.me.uid);
            setBusy(false);
            if (r === 'ok') toast('이 iPhone에서 알림을 받아요');
            else if (r === 'denied') toast('알림이 허용되지 않았어요. 설정에서 다시 켤 수 있어요');
            else toast('알림을 켜지 못했어요. 설정에서 다시 시도해 주세요');
            close();
          }}
        >
          알림 켜기
        </button>
        <button className="link" onClick={close}>
          다음에
        </button>
      </div>
    </div>
  );
}
