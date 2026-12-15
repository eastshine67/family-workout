import { useState } from 'react';
import { longKo } from '../lib/date';
import {
  COMMENT_MAX,
  EMOJI,
  REACTIONS,
  canDeleteComment,
  canReact,
  timeAgo,
  type Activity,
  type ReactionKey,
  type SocialData
} from '../lib/social';
import { useStore } from '../lib/store/context';
import type { Member, Session } from '../lib/types';
import { Avatar, Sheet, TypeBadge, useToast } from './ui';
import { avatarSrc } from '../lib/characters';

const SEND_FAIL = '보내지 못했어요. 인터넷 연결을 확인해 주세요';

export function memberOf(members: Member[], uid: string): Member {
  return members.find((m) => m.uid === uid) ?? { uid, name: '가족', color: '#9DA3AC' };
}

function useReact() {
  const store = useStore();
  const toast = useToast();
  return (s: Session, emoji: ReactionKey | null) => {
    // 오프라인이면 기기에 먼저 반영되고 연결되면 올라가므로 기다리지 않는다
    store.social?.react(s, emoji).catch((e) => {
      console.error(e);
      toast(SEND_FAIL);
    });
  };
}

/**
 * 다른 가족의 완료 기록: 이모지 5개를 바로 누를 수 있다(한 사람당 하나, 다시 누르면 취소).
 * 내 기록: 받은 리액션만 보여 준다.
 */
export function ReactionBar({ s, data, me }: { s: Session; data: SocialData; me: string }) {
  const react = useReact();
  const mine = data.reactions.find((r) => r.sid === s.id && r.uid === me)?.emoji ?? null;
  const count = (k: ReactionKey) => data.reactions.filter((r) => r.sid === s.id && r.emoji === k).length;
  if (!canReact(s, me)) {
    const got = REACTIONS.filter((r) => count(r.key) > 0);
    if (!got.length) return null;
    return (
      <span className="react-sum" aria-label={`받은 리액션 ${got.map((r) => `${r.label} ${count(r.key)}개`).join(', ')}`}>
        {got.map((r) => (
          <span key={r.key} className="react-chip">
            <span aria-hidden="true">{r.emoji}</span>
            <span className="num">{count(r.key)}</span>
          </span>
        ))}
      </span>
    );
  }
  return (
    <span className="react-bar" role="group" aria-label="리액션 보내기">
      {REACTIONS.map((r) => {
        const n = count(r.key);
        const on = mine === r.key;
        return (
          <button
            key={r.key}
            type="button"
            className={`react-btn ${on ? 'on' : ''}`}
            aria-pressed={on}
            aria-label={`${r.label}${n ? ` ${n}개` : ''}${on ? ', 내가 보냄' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              react(s, on ? null : r.key);
            }}
          >
            <span aria-hidden="true">{r.emoji}</span>
            {n > 0 && <span className="num">{n}</span>}
          </button>
        );
      })}
    </span>
  );
}

/** 완료 기록 상세: 누가 어떤 리액션을 보냈는지, 코멘트 목록과 입력 */
export function SessionSheet({ s, data, members, onClose }: { s: Session; data: SocialData; members: Member[]; onClose: () => void }) {
  const store = useStore();
  const toast = useToast();
  const me = store.me.uid;
  const owner = memberOf(members, s.uid);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const reactions = data.reactions.filter((r) => r.sid === s.id).sort((a, b) => a.at - b.at);
  const comments = data.comments.filter((c) => c.sid === s.id).sort((a, b) => a.at - b.at);
  const isMine = s.uid === me;

  async function send() {
    const t = text.trim();
    if (!t || !store.social) return;
    setSending(true);
    const p = store.social.comment(s, t);
    setText('');
    try {
      // 서버 응답을 오래 기다리지 않는다(오프라인이면 연결 후 자동으로 올라감)
      await Promise.race([p, new Promise((r) => setTimeout(r, 1500))]);
    } catch (e) {
      console.error(e);
      setText(t);
      toast(SEND_FAIL);
    } finally {
      setSending(false);
    }
    p.catch((e) => {
      console.error(e);
      toast(SEND_FAIL);
    });
  }

  return (
    <Sheet title={`${owner.name}님의 운동`} onClose={onClose}>
      <div className="ss-head">
        <Avatar name={owner.name} color={owner.color} photo={avatarSrc(owner)} size={40} />
        <div className="ss-what">
          <span className="ss-title">{s.title}</span>
          <span className="ss-sub">
            <TypeBadge type={s.type} size="sm" />
            <span>
              {longKo(s.date)}
              {s.durationMin ? `, ${s.durationMin}분` : ''}
            </span>
          </span>
        </div>
      </div>

      <section className="ss-group" aria-label="리액션">
        <h3>{isMine ? '받은 리액션' : '리액션'}</h3>
        <ReactionBar s={s} data={data} me={me} />
        {reactions.length > 0 ? (
          <ul className="who-reacted">
            {reactions.map((r) => {
              const m = memberOf(members, r.uid);
              return (
                <li key={r.id}>
                  <Avatar name={m.name} color={m.color} photo={avatarSrc(m)} size={24} />
                  <span>{r.uid === me ? '나' : m.name}</span>
                  <span className="who-emoji" aria-label={REACTIONS.find((x) => x.key === r.emoji)?.label}>
                    {EMOJI[r.emoji]}
                  </span>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="hint">{isMine ? '아직 받은 리액션이 없어요.' : '첫 리액션을 보내 보세요.'}</p>
        )}
      </section>

      <section className="ss-group" aria-label="코멘트">
        <h3>코멘트 {comments.length > 0 && <span className="num">{comments.length}</span>}</h3>
        {comments.length > 0 ? (
          <ul className="comment-list">
            {comments.map((c) => {
              const m = memberOf(members, c.uid);
              return (
                <li key={c.id} className="comment">
                  <Avatar name={m.name} color={m.color} photo={avatarSrc(m)} size={32} />
                  <div className="comment-body">
                    <span className="comment-meta">
                      <b>{c.uid === me ? '나' : m.name}</b>
                      <span>{timeAgo(c.at)}</span>
                    </span>
                    <p className="comment-text">{c.text}</p>
                    {canDeleteComment(c, me) &&
                      (confirmId === c.id ? (
                        <button
                          className="link danger sm"
                          onClick={() => {
                            store.social?.removeComment(c).catch((e) => {
                              console.error(e);
                              toast('지우지 못했어요. 인터넷 연결을 확인해 주세요');
                            });
                            setConfirmId(null);
                          }}
                        >
                          정말 지우기
                        </button>
                      ) : (
                        <button className="link sm" onClick={() => setConfirmId(c.id)}>
                          지우기
                        </button>
                      ))}
                  </div>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="hint">{isMine ? '아직 코멘트가 없어요.' : '응원 한마디를 남겨 보세요.'}</p>
        )}
        <form
          className="comment-form"
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          <label className="field">
            <span className="sr-only">코멘트</span>
            <textarea
              rows={2}
              value={text}
              maxLength={COMMENT_MAX}
              placeholder={isMine ? '가족에게 답하기' : '응원 한마디'}
              onChange={(e) => setText(e.target.value)}
            />
          </label>
          <div className="comment-actions">
            <span className="hint num">
              {text.length}/{COMMENT_MAX}
            </span>
            <button className="btn primary" type="submit" disabled={!text.trim() || sending}>
              보내기
            </button>
          </div>
        </form>
      </section>
    </Sheet>
  );
}

/** 홈: 내 기록에 온 새 리액션·코멘트 */
export function NewsCard({
  unread,
  members,
  sessions,
  onOpen,
  onAll
}: {
  unread: Activity[];
  members: Member[];
  sessions: Session[];
  onOpen: (s: Session) => void;
  onAll: () => void;
}) {
  const shown = unread.slice(0, 3);
  return (
    <section className="card news-card" aria-label="새 소식">
      <div className="card-head">
        <h2>
          새 소식 <span className="news-count num">{unread.length}</span>
        </h2>
        <button className="link" onClick={onAll}>
          가족 팀에서 보기
        </button>
      </div>
      <ul className="news-list">
        {shown.map((a) => {
          const m = memberOf(members, a.uid);
          const s = sessions.find((x) => x.id === a.sid);
          return (
            <li key={`${a.kind}-${a.uid}-${a.sid}-${a.at}`}>
              <button className="news-item" onClick={() => s && onOpen(s)} disabled={!s}>
                <Avatar name={m.name} color={m.color} photo={avatarSrc(m)} size={32} />
                <span className="news-text">
                  {/* 한 문장은 한 덩어리로(줄바꿈은 띄어쓰기에서만) */}
                  <span className="news-msg">
                    {a.kind === 'reaction' ? (
                      <>
                        <b>{m.name}</b>님이 {s ? `‘${s.title}’에 ` : ''}
                        <span aria-hidden="true">{EMOJI[a.emoji]}</span>
                        <span className="sr-only">{REACTIONS.find((x) => x.key === a.emoji)?.label}</span> 리액션을 보냈어요
                      </>
                    ) : (
                      <>
                        <b>{m.name}</b>님의 코멘트: {a.text}
                      </>
                    )}
                  </span>
                  <span className="news-time">{timeAgo(a.at)}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
