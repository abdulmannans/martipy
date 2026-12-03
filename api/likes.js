/* Like counter: a Vercel Function backed by Upstash Redis (free plan).
   Connect a database once in Vercel → Storage → Upstash Redis → connect to this
   project; Vercel then provides KV_REST_API_URL / KV_REST_API_TOKEN.

   GET  /api/likes                  → { counts: { site: 12, 'mandelbrot-dive': 4, … } }
   POST /api/likes {target:'site'}  → { target, count, counted }

   One like per visitor per target per day is enforced here (by a salted hash of the
   IP, never the IP itself); the page also remembers likes per browser. */
import { createHash } from 'node:crypto';
import { PIECES, slugOf } from '../src/pieces.js';

const TARGETS = ['site', ...PIECES.map(p => slugOf(p.name))];
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
const SALT = process.env.LIKES_SALT || 'martipy';

async function redis(commands){
  const r = await fetch(`${URL_}/pipeline`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  });
  if(!r.ok) throw new Error(`Upstash ${r.status}`);
  return (await r.json()).map(x => x.result);
}

export default async function handler(req, res){
  res.setHeader('Cache-Control', 'no-store');
  if(!URL_ || !TOKEN) return res.status(503).json({ error: 'likes not configured' });
  try {
    if(req.method === 'GET'){
      const [vals] = await redis([['MGET', ...TARGETS.map(t => `likes:${t}`)]]);
      const counts = Object.fromEntries(TARGETS.map((t, i) => [t, Number(vals[i]) || 0]));
      return res.status(200).json({ counts });
    }
    if(req.method === 'POST'){
      let body = req.body;
      if(typeof body === 'string'){ try { body = JSON.parse(body); } catch { body = {}; } }
      const target = body && body.target;
      if(!TARGETS.includes(target)) return res.status(400).json({ error: 'unknown target' });
      const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';
      const who = createHash('sha256').update(`${SALT}:${ip}:${target}`).digest('hex').slice(0, 32);
      const [first] = await redis([['SET', `seen:${who}`, '1', 'NX', 'EX', 86400]]);
      const counted = first === 'OK';
      const [count] = await redis([[counted ? 'INCR' : 'GET', `likes:${target}`]]);
      return res.status(200).json({ target, count: Number(count) || 0, counted });
    }
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'method not allowed' });
  } catch(err){
    return res.status(502).json({ error: 'counter unavailable' });
  }
}
