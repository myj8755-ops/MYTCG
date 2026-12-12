// POST /api/read-photo { images:[base64 JPEG] }  종이 레시피 사진 읽기 (사장님만)
import { redis, need, send, body, fail } from './_lib.js';

const PROMPT = `이 사진은 카페 주방에서 종이에 손으로 쓴 레시피예요. 글씨를 읽어서 JSON 하나만 답하세요. 다른 말은 쓰지 마세요.
형식: {"name":"메뉴 이름, 없으면 빈 문자열","category":"샌드위치 속재료, 소스·드레싱, 빵·반죽, 디저트, 스프, 음료, 기타 중 하나","items":[{"name":"재료 이름","qty":숫자,"unit":"g, kg, ml, L, 개, 큰술, 작은술, 컵, 장, 꼬집 중 하나","note":"손질법이나 상태 같은 짧은 메모, 없으면 빈 문자열"}],"steps":["만드는 순서 한 단계씩"],"memo":"그 밖의 메모, 없으면 빈 문자열","unclear":["잘 안 읽혀서 확인이 필요한 부분을 짧게"]}
규칙: 종이에 적힌 것만 옮기고 없는 재료나 양을 지어내지 마세요. T나 Ts는 큰술, t나 ts는 작은술, cc는 ml로 바꾸세요. 1/2 같은 분수는 0.5처럼 소수로. 양이 없거나 '적당량', '약간'이면 qty는 0. 읽기 애매한 숫자는 가장 그럴듯한 값을 넣고 unclear에 그 재료와 이유를 적으세요. 줄을 그어 지운 내용은 빼세요. 레시피가 아니면 items를 빈 배열로 주세요.`;

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'method' });
  const role = need(req, res, 'owner'); if (!role) return;
  try {
    const key = process.env.ANTHROPIC_API_KEY;
    if (!key) return send(res, 500, { error: 'setup', message: '사진 읽기 설정(ANTHROPIC_API_KEY)이 아직 안 됐어요' });

    // 하루 사용 횟수 제한 (실수로 비용이 많이 나오지 않게)
    const day = 'photo:' + new Date().toISOString().slice(0, 10);
    const used = await redis('INCR', day); await redis('EXPIRE', day, 172800);
    const limit = +(process.env.PHOTO_DAILY_LIMIT || 60);
    if (used > limit) return send(res, 429, { error: 'limit', message: `오늘은 사진 읽기를 ${limit}번 다 썼어요. 내일 다시 해주세요` });

    const { images } = await body(req);
    const imgs = (Array.isArray(images) ? images : []).slice(0, 3).filter(s => typeof s === 'string' && s.length < 2.5e6);
    if (!imgs.length) return send(res, 400, { error: 'bad', message: '사진이 없어요' });

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: process.env.CLAUDE_MODEL || 'claude-sonnet-5-5',
        max_tokens: 4000,
        messages: [{ role: 'user', content: [
          ...imgs.map(d => ({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: d.replace(/^data:[^,]+,/, '') } })),
          { type: 'text', text: PROMPT },
        ] }],
      }),
    });
    const j = await r.json();
    if (!r.ok) {
      console.error('anthropic', r.status, j);
      return send(res, 502, { error: 'ai', message: r.status === 429 ? '조금 바빠요. 1분 뒤에 다시 올려주세요' : '글씨를 읽지 못했어요. 다시 시도해 주세요' });
    }
    const text = (j.content || []).filter(c => c.type === 'text').map(c => c.text).join('');
    const m = text.match(/\{[\s\S]*\}/);
    let out = null; try { out = m ? JSON.parse(m[0]) : null; } catch { out = null; }
    if (!out) return send(res, 422, { error: 'parse', message: '글씨를 못 읽었어요. 밝은 곳에서 종이가 꽉 차게 다시 찍어주세요' });
    send(res, 200, out);
  } catch (e) { fail(res, e); }
}
