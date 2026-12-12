// 공통 도구: 저장소(Upstash Redis), 로그인 확인, 응답 헬퍼
import crypto from 'node:crypto';

const DB_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const DB_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

// 로컬 테스트용 메모리 저장소 (ALLOW_MEMORY=1 일 때만)
const mem = globalThis.__sgrnMem || (globalThis.__sgrnMem = new Map());
function memCmd([cmd, key, ...a]) {
  const c = cmd.toUpperCase();
  if (c === 'HSET') { const h = mem.get(key) || {}; for (let i = 0; i < a.length; i += 2) h[a[i]] = a[i + 1]; mem.set(key, h); return 1; }
  if (c === 'HGETALL') { const h = mem.get(key) || {}; return Object.entries(h).flat(); }
  if (c === 'HDEL') { const h = mem.get(key) || {}; delete h[a[0]]; return 1; }
  if (c === 'HLEN') return Object.keys(mem.get(key) || {}).length;
  if (c === 'GET') return mem.has(key) ? mem.get(key) : null;
  if (c === 'SET') { mem.set(key, a[0]); return 'OK'; }
  if (c === 'INCR') { const v = (+mem.get(key) || 0) + 1; mem.set(key, String(v)); return v; }
  if (c === 'EXPIRE' || c === 'DEL') { if (c === 'DEL') mem.delete(key); return 1; }
  throw new Error('mem: ' + c);
}

export async function redis(...cmd) {
  if (!DB_URL || !DB_TOKEN) {
    if (process.env.ALLOW_MEMORY === '1') return memCmd(cmd.map(String));
    throw Object.assign(new Error('저장소가 연결되지 않았어요 (Upstash 설정 확인)'), { code: 'NO_DB' });
  }
  const r = await fetch(DB_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${DB_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(cmd.map(String)),
  });
  const j = await r.json();
  if (j.error) throw new Error(j.error);
  return j.result;
}

export async function hgetallJSON(key) {
  const flat = (await redis('HGETALL', key)) || [];
  const out = {};
  for (let i = 0; i < flat.length; i += 2) { try { out[flat[i]] = JSON.parse(flat[i + 1]); } catch { /* 깨진 값은 건너뜀 */ } }
  return out;
}

// ---- 로그인 토큰 ----
// 비밀번호가 바뀌면 기존 로그인은 자동으로 풀리도록, 역할별 비밀번호를 서명 키에 섞는다.
function keyFor(role) {
  const s = process.env.SESSION_SECRET || '';
  const pin = role === 'owner' ? process.env.OWNER_PIN : process.env.STAFF_PIN;
  if (!s || !pin) return null;
  return s + '|' + role + '|' + pin;
}
export function sign(role, days) {
  const k = keyFor(role); if (!k) throw new Error('SESSION_SECRET/PIN 설정 필요');
  const p = `${role}.${Date.now() + days * 864e5}`;
  return p + '.' + crypto.createHmac('sha256', k).update(p).digest('base64url');
}
export function roleOf(req) {
  const tok = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const [role, exp, sig] = tok.split('.');
  if (!sig || (role !== 'owner' && role !== 'staff')) return null;
  const k = keyFor(role); if (!k) return null;
  const good = crypto.createHmac('sha256', k).update(`${role}.${exp}`).digest('base64url');
  if (sig.length !== good.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(good))) return null;
  if (!(+exp > Date.now())) return null;
  return role;
}
export function same(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}

export function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}
export async function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') { try { return JSON.parse(req.body); } catch { return {}; } }
  const chunks = []; let n = 0;
  for await (const c of req) { n += c.length; if (n > 6e6) throw Object.assign(new Error('too big'), { status: 413 }); chunks.push(c); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return {}; }
}
export function need(req, res, want) {
  const role = roleOf(req);
  if (!role) { send(res, 401, { error: 'login', message: '다시 로그인해 주세요' }); return null; }
  if (want === 'owner' && role !== 'owner') { send(res, 403, { error: 'owner_only', message: '사장님만 할 수 있어요' }); return null; }
  return role;
}
export function fail(res, e) {
  console.error(e);
  send(res, e.status || 500, { error: e.code || 'server', message: e.code === 'NO_DB' ? e.message : '잠시 문제가 생겼어요. 다시 시도해 주세요' });
}
