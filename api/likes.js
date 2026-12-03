/* Like counter: a Vercel Function backed by Upstash Redis (free plan), using the
   official @upstash/redis SDK. Connect a database once in Vercel → Storage →
   Upstash for Redis → connect to this project; Redis.fromEnv() then picks up the
   keys Vercel adds (KV_REST_API_URL / _TOKEN or UPSTASH_REDIS_REST_URL / _TOKEN).

   GET  /api/likes                  → { counts: { site: 12, 'mandelbrot-dive': 4, … } }
   POST /api/likes {target:'site'}  → { target, count, counted }

   One like per visitor per target per day is enforced here (by a salted hash of the
   IP, never the IP itself); the page also remembers likes per browser. */
import { createHash } from 'node:crypto';
import { Redis } from '@upstash/redis';
import { PIECES, slugOf } from '../src/pieces.js';

const TARGETS = ['site', ...PIECES.map(p => slugOf(p.name))];
const SALT = process.env.LIKES_SALT || 'martipy';
const configured = !!((process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL) &&
                      (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN));
const redis = configured ? Redis.fromEnv() : null;

export default async function handler(req, res){
  res.setHeader('Cache-Control', 'no-store');
  if(!redis) return res.status(503).json({ error: 'likes not configured' });
  try {
    if(req.method === 'GET'){
      const vals = await redis.mget(...TARGETS.map(t => `likes:${t}`));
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
      const counted = (await redis.set(`seen:${who}`, 1, { nx: true, ex: 86400 })) === 'OK';
      const count = counted ? await redis.incr(`likes:${target}`) : await redis.get(`likes:${target}`);
      return res.status(200).json({ target, count: Number(count) || 0, counted });
    }
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'method not allowed' });
  } catch(err){
    console.error('[likes]', err);
    return res.status(502).json({ error: 'counter unavailable' });
  }
}
