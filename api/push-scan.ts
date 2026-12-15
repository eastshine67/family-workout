/**
 * cron-job.org가 2분마다 부르는 주소: /api/push-scan?key=<CRON_SECRET>
 * (Authorization: Bearer <CRON_SECRET> 헤더도 받음)
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { runScan } from './_lib/scan.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const secret = process.env.CRON_SECRET;
  const given = (req.query.key as string | undefined) ?? (req.headers.authorization ?? '').replace(/^Bearer\s+/i, '');
  if (!secret || given !== secret) return res.status(401).json({ error: 'unauthorized' });
  try {
    const r = await runScan();
    return res.status(200).json({ ok: true, ...r });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok: false, error: (e as Error).message });
  }
}
