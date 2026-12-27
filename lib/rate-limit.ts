import type { NextRequest } from 'next/server';

// DarkSight — per-IP in-memory rate limiting for the public API routes.
//
// These endpoints proxy paid AI engines, so without a limit any visitor (or
// bot) could burn the deployment's quota. This limiter is a per-instance
// brake: on serverless platforms each warm instance keeps its own counter,
// which is strong enough against casual abuse. For strictly global limits,
// back this with Vercel KV / Upstash later.

type Bucket = { count: number; reset: number };
const buckets = new Map<string, Bucket>();

export function rateLimit(key: string, limit: number, windowMs: number): { ok: boolean; retryAfterSec: number } {
  const now = Date.now();
  const b = buckets.get(key);
  if (!b || now > b.reset) {
    buckets.set(key, { count: 1, reset: now + windowMs });
    // Periodic-ish prune so the map cannot grow without bound.
    if (buckets.size > 5000) {
      buckets.forEach((v, k) => { if (now > v.reset) buckets.delete(k); });
    }
    return { ok: true, retryAfterSec: 0 };
  }
  if (b.count >= limit) {
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil((b.reset - now) / 1000)) };
  }
  b.count += 1;
  return { ok: true, retryAfterSec: 0 };
}

export function clientIp(req: NextRequest): string {
  const fwd = req.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'unknown';
}

// Returns the first too-large field found, or null if sizes are acceptable.
export function payloadGuard(parts: { name: string; value: string; max: number }[]): string | null {
  for (const p of parts) {
    if (p.value.length > p.max) return `${p.name} exceeds ${p.max} characters.`;
  }
  return null;
}
