// POST /api/login  { pin }  →  { token, role }
import { redis, sign, same, send, body, fail } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'method' });
  try {
    const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'x').split(',')[0].trim();
    const fk = 'fail:' + ip;
    const tries = +(await redis('GET', fk)) || 0;
    if (tries >= 10) return send(res, 429, { error: 'locked', message: '비밀번호를 너무 많이 틀렸어요. 10분 뒤에 다시 해주세요' });

    const { pin } = await body(req);
    const p = String(pin || '').trim();
    const OWNER = process.env.OWNER_PIN, STAFF = process.env.STAFF_PIN;
    if (!OWNER || !STAFF || !process.env.SESSION_SECRET) return send(res, 500, { error: 'setup', message: '사이트 설정(비밀번호)이 아직 안 됐어요' });

    let role = null;
    if (p && same(p, OWNER)) role = 'owner';
    else if (p && same(p, STAFF)) role = 'staff';
    if (!role) {
      await redis('INCR', fk); await redis('EXPIRE', fk, 600);
      return send(res, 401, { error: 'wrong', message: '비밀번호가 달라요. 다시 확인해 주세요' });
    }
    await redis('DEL', fk);
    send(res, 200, { role, token: sign(role, role === 'owner' ? 60 : 180) });
  } catch (e) { fail(res, e); }
}
