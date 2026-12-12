// PUT /api/price { key, price:{name,cost,qty,unit} }  재료 가격 저장 (사장님만)
import { redis, need, send, body, fail } from './_lib.js';

const UNITS = ['g', 'kg', 'ml', 'L', '개', '큰술', '작은술', '컵', '장', '꼬집'];

export default async function handler(req, res) {
  if (req.method !== 'PUT') return send(res, 405, { error: 'method' });
  const role = need(req, res, 'owner'); if (!role) return;
  try {
    const { key, price } = await body(req);
    const k = String(key || '').slice(0, 60);
    if (!k || !price) return send(res, 400, { error: 'bad' });
    const num = v => { const n = +v; return Number.isFinite(n) && n >= 0 ? n : 0; };
    const p = { key: k, name: String(price.name || '').slice(0, 60), cost: num(price.cost), qty: num(price.qty), unit: UNITS.includes(price.unit) ? price.unit : 'g', updated: Date.now() };
    await redis('HSET', 'prices', k, JSON.stringify(p));
    send(res, 200, { ok: true, price: p });
  } catch (e) { fail(res, e); }
}
