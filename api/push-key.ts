/** 앱이 알림을 켤 때 받아 가는 공개 키(비밀 아님) */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { vapidKeys } from './_lib/server.js';

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  try {
    const { publicKey } = await vapidKeys();
    res.setHeader('Cache-Control', 'public, max-age=3600');
    return res.status(200).json({ publicKey });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ error: '알림 서버 설정이 아직 끝나지 않았어요' });
  }
}
