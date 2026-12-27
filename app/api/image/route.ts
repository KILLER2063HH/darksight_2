import { NextRequest, NextResponse } from 'next/server';
import { rateLimit, clientIp, payloadGuard } from '@/lib/rate-limit';

// DarkSight — Image Generation Engine (spec §6.2).
// Cloud engine first; if unavailable the client falls back to the offline
// procedural neon engine (lib/ai.ts → proceduralArt).
//
// SECURITY: this endpoint is public and proxies a paid engine, so it is
// rate-limited per IP, the prompt is length-capped, and the size parameter
// is validated against a whitelist before it reaches the SDK.

export const runtime = 'nodejs';
export const maxDuration = 120;

const ALLOWED_SIZES = new Set(['1024x1024', '768x1344', '864x1152', '1344x768', '1152x864', '1440x720', '720x1440']);

export async function POST(req: NextRequest) {
  // Per-IP rate limit: 6 images per 5 minutes (image generation is expensive).
  const rl = rateLimit(`image:${clientIp(req)}`, 6, 5 * 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { src: null, offline: true, error: `Rate limit reached — try again in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const len = Number(req.headers.get('content-length') || 0);
  if (len > 16 * 1024) {
    return NextResponse.json({ src: null, offline: true, error: 'Payload too large.' }, { status: 413 });
  }

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'bad request' }, { status: 400 }); }

  const prompt: string = String(body?.prompt || '').trim().slice(0, 1000);
  const size: string = ALLOWED_SIZES.has(String(body?.size)) ? String(body?.size) : '1024x1024';
  if (!prompt) return NextResponse.json({ error: 'prompt required' }, { status: 400 });
  const oversize = payloadGuard([{ name: 'prompt', value: prompt, max: 1000 }]);
  if (oversize) return NextResponse.json({ error: oversize }, { status: 400 });

  try {
    const { default: ZAI } = await import('z-ai-web-dev-sdk');
    const zai = await ZAI.create();
    const response = await zai.images.generations.create({ prompt, size: size as any });
    const base64 = response?.data?.[0]?.base64;
    if (!base64) throw new Error('no image data');
    return NextResponse.json({ src: `data:image/png;base64,${base64}`, offline: false });
  } catch (e: any) {
    return NextResponse.json({ src: null, offline: true, error: String(e?.message || e) });
  }
}
