// PUT /api/recipe { recipe }   저장 (사장님만)
// DELETE /api/recipe?id=...    삭제 (사장님만)
import { redis, need, send, body, fail } from './_lib.js';

const UNITS = ['g', 'kg', 'ml', 'L', '개', '큰술', '작은술', '컵', '장', '꼬집'];
const str = (v, n) => String(v ?? '').slice(0, n);
const num = v => { const n = +v; return Number.isFinite(n) && n >= 0 ? Math.min(n, 1e7) : 0; };

function clean(r) {
  if (!r || typeof r !== 'object') return null;
  const id = str(r.id, 40);
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(id)) return null;
  const items = (Array.isArray(r.items) ? r.items : []).slice(0, 100).map(i => ({
    id: str(i.id, 20).replace(/[^A-Za-z0-9_-]/g, '') || Math.random().toString(36).slice(2, 8),
    name: str(i.name, 60), qty: num(i.qty), unit: UNITS.includes(i.unit) ? i.unit : 'g', note: str(i.note, 80),
  })).filter(i => i.name.trim());
  return {
    id, name: str(r.name, 60) || '이름 없는 레시피', cat: str(r.cat, 30) || '기타',
    base: str(r.base, 20), items,
    steps: (Array.isArray(r.steps) ? r.steps : []).slice(0, 40).map(s => str(s, 300)).filter(Boolean),
    memo: str(r.memo, 1000), yieldN: num(r.yieldN), yieldU: str(r.yieldU, 20), portion: num(r.portion),
    presets: (Array.isArray(r.presets) ? r.presets : []).slice(0, 8).map(p => ({ label: str(p.label, 20) || '저장한 양', qty: num(p.qty) })).filter(p => p.qty > 0),
    sample: !!r.sample, updated: Date.now(),
  };
}

export default async function handler(req, res) {
  const role = need(req, res, 'owner'); if (!role) return;
  try {
    if (req.method === 'PUT') {
      const r = clean((await body(req)).recipe);
      if (!r) return send(res, 400, { error: 'bad', message: '레시피 내용이 올바르지 않아요' });
      await redis('HSET', 'recipes', r.id, JSON.stringify(r));
      return send(res, 200, { ok: true, recipe: r });
    }
    if (req.method === 'DELETE') {
      const id = str(new URL(req.url, 'http://x').searchParams.get('id'), 40);
      if (!id) return send(res, 400, { error: 'bad' });
      await redis('HDEL', 'recipes', id);
      return send(res, 200, { ok: true });
    }
    send(res, 405, { error: 'method' });
  } catch (e) { fail(res, e); }
}
