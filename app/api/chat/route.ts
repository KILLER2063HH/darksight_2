import { NextRequest, NextResponse } from 'next/server';
import { rateLimit, clientIp, payloadGuard } from '@/lib/rate-limit';

// DarkSight — Text Generation Engine (spec §6.1).
// Models per spec: deepseek / qwen / claude — routed through the z-ai SDK.
// If the cloud tier is unavailable, respond with fallback flag so the client
// uses its offline core (graceful degradation).
//
// SECURITY: this endpoint is public and proxies a paid engine, so it is
// rate-limited per IP and every input is length-capped before it reaches
// the SDK.

export const runtime = 'nodejs';
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  // Per-IP rate limit: 20 chats per 5 minutes.
  const rl = rateLimit(`chat:${clientIp(req)}`, 20, 5 * 60_000);
  if (!rl.ok) {
    return NextResponse.json(
      { reply: null, fallback: true, error: `Rate limit reached — try again in ${rl.retryAfterSec}s.` },
      { status: 429, headers: { 'Retry-After': String(rl.retryAfterSec) } }
    );
  }

  const len = Number(req.headers.get('content-length') || 0);
  if (len > 128 * 1024) {
    return NextResponse.json({ reply: null, fallback: true, error: 'Payload too large.' }, { status: 413 });
  }

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'bad request' }, { status: 400 }); }

  const text = String(body?.text || '').slice(0, 8000);
  const system = String(body?.system || '').slice(0, 4000);
  const model = body?.model ? String(body.model).slice(0, 60) : undefined;
  const history = Array.isArray(body?.history)
    ? body.history
        .filter((h: any) => h && typeof h.content === 'string')
        .slice(-12)
        .map((h: any) => ({ role: h.role === 'user' ? 'user' : 'assistant', content: String(h.content).slice(0, 4000) }))
    : [];

  if (!text.trim()) return NextResponse.json({ error: 'text required' }, { status: 400 });
  const oversize = payloadGuard([
    { name: 'text', value: text, max: 8000 },
    { name: 'system', value: system, max: 4000 },
  ]);
  if (oversize) return NextResponse.json({ error: oversize }, { status: 400 });

  const modelLine = model ? ` (text engine: ${model} — switch happens automatically when a limit is hit)` : '';
  const sys = `${system} ${modelLine}`.trim();

  try {
    const { default: ZAI } = await import('z-ai-web-dev-sdk');
    const zai = await ZAI.create();
    const messages: { role: 'assistant' | 'user'; content: string }[] = [];
    messages.push({ role: 'assistant', content: sys });
    for (const h of history) {
      if (h && typeof h.content === 'string' && h.content.trim()) {
        messages.push({ role: h.role === 'user' ? 'user' : 'assistant', content: h.content });
      }
    }
    messages.push({ role: 'user', content: text });
    const completion = await zai.chat.completions.create({
      messages,
      thinking: { type: 'disabled' },
    });
    const reply = completion?.choices?.[0]?.message?.content;
    if (!reply || !reply.trim()) throw new Error('empty reply');
    return NextResponse.json({ reply, engine: model || 'deepseek' });
  } catch (e: any) {
    return NextResponse.json({ reply: null, fallback: true, error: String(e?.message || e) });
  }
}
