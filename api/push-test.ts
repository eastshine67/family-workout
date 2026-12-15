/** 설정의 '테스트 알림 보내기': 로그인한 가족 본인의 기기로만 보낸다 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { adminAuth, db, sendTo } from './_lib/server.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  try {
    const token = (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
    const { uid } = await adminAuth().verifyIdToken(token);
    const member = await db().doc(`members/${uid}`).get();
    if (!member.exists) return res.status(403).json({ error: 'not a family member' });
    const n = await sendTo(uid, { title: '알림이 잘 와요', body: '이제 예약 30분 전과 가족 소식을 알려 드릴게요.', url: '/?tab=home', tag: 'test' });
    return res.status(200).json({ sent: n });
  } catch (e) {
    console.error(e);
    return res.status(401).json({ error: (e as Error).message });
  }
}
