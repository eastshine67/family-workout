/**
 * cron-job.org가 2분마다 부르는 주소: /api/push-scan?key=<CRON_SECRET>
 * (Authorization: Bearer <CRON_SECRET> 헤더도 받음)
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { runScan } from './_lib/scan.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // 앞뒤 빈칸은 무시(붙여넣을 때 딸려 오는 경우). 왜 거절했는지 알려 줘 설정을 고치기 쉽게
  const secret = (process.env.CRON_SECRET ?? '').trim();
  const given = String((req.query.key as string | undefined) ?? (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')).trim();
  if (!secret) return res.status(401).json({ error: 'unauthorized', reason: 'Vercel에 CRON_SECRET이 없어요(환경 변수 저장 후 다시 배포 필요)' });
  if (given !== secret) return res.status(401).json({ error: 'unauthorized', reason: '주소의 key 값이 CRON_SECRET과 달라요' });
  try {
    const r = await runScan();
    return res.status(200).json({ ok: true, ...r });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok: false, error: (e as Error).message });
  }
}
