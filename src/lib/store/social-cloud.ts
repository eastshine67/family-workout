// Firestore에 리액션·코멘트 저장. reactions/{기록ID_보낸사람}, comments/{자동 ID}
import { addDoc, collection, deleteDoc, doc, onSnapshot, query, setDoc, where, type Firestore } from 'firebase/firestore';
import { COMMENT_MAX, SOCIAL_DAYS, reactionId, type Comment, type Reaction, type SocialService } from '../social';

export function createCloudSocial(db: Firestore, uid: string): SocialService {
  const R = collection(db, 'reactions');
  const C = collection(db, 'comments');
  return {
    subscribe(cb) {
      // 단일 필드 범위 조건만 사용 → 복합 색인 설정 불필요
      const since = Date.now() - SOCIAL_DAYS * 86400000;
      let reactions: Reaction[] = [];
      let comments: Comment[] = [];
      const emit = () => cb({ reactions, comments });
      const u1 = onSnapshot(
        query(R, where('at', '>=', since)),
        (snap) => {
          reactions = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Reaction, 'id'>) }));
          emit();
        },
        (e) => console.warn('reactions', e)
      );
      const u2 = onSnapshot(
        query(C, where('at', '>=', since)),
        (snap) => {
          comments = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Comment, 'id'>) }));
          emit();
        },
        (e) => console.warn('comments', e)
      );
      return () => {
        u1();
        u2();
      };
    },
    async react(s, emoji) {
      const ref = doc(db, 'reactions', reactionId(s.id, uid));
      if (emoji === null) await deleteDoc(ref);
      else await setDoc(ref, { sid: s.id, owner: s.uid, uid, emoji, at: Date.now() });
    },
    async comment(s, text) {
      const t = text.trim().slice(0, COMMENT_MAX);
      if (!t) return;
      await addDoc(C, { sid: s.id, owner: s.uid, uid, text: t, at: Date.now() });
    },
    async removeComment(c) {
      await deleteDoc(doc(db, 'comments', c.id));
    }
  };
}
