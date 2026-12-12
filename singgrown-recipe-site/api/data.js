// GET /api/data  →  { role, recipes:[...], prices:{...} (사장님만) }
import { redis, hgetallJSON, need, send, fail } from './_lib.js';
import seed from './_seed.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') return send(res, 405, { error: 'method' });
  const role = need(req, res); if (!role) return;
  try {
    // 처음 한 번: 기존 레시피를 자동으로 넣는다
    if (!(await redis('GET', 'seeded'))) {
      if (!(await redis('HLEN', 'recipes'))) {
        const args = []; for (const r of seed) args.push(r.id, JSON.stringify(r));
        if (args.length) await redis('HSET', 'recipes', ...args);
      }
      await redis('SET', 'seeded', '1');
    }
    const recipes = Object.values(await hgetallJSON('recipes'));
    const prices = role === 'owner' ? await hgetallJSON('prices') : {};
    send(res, 200, { role, recipes, prices });
  } catch (e) { fail(res, e); }
}
