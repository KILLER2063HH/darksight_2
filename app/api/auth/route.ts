import { NextRequest, NextResponse } from 'next/server';
import { createHash, timingSafeEqual } from 'crypto';

// DarkSight — server-side admin verification (spec §9, security hardening).
//
// The admin password is a PRIVATE secret. It lives only in environment
// variables (ADMIN_EMAIL / ADMIN_PASSWORD) configured by the deployment
// owner — never in the repository and never in the client bundle.
//
// Fail closed: if the owner has not configured these variables, admin login
// is refused with setup instructions instead of falling back to anything.

export const runtime = 'nodejs';

// Constant-time string comparison: hash both sides first so length
// differences cannot leak through timingSafeEqual (which requires equal lengths).
function safeEqual(a: string, b: string): boolean {
  const ha = createHash('sha256').update(a).digest();
  const hb = createHash('sha256').update(b).digest();
  return timingSafeEqual(ha, hb);
}

export async function POST(req: NextRequest) {
  // Small guard against oversized payloads.
  const len = Number(req.headers.get('content-length') || 0);
  if (len > 8 * 1024) {
    return NextResponse.json({ ok: false, error: 'Payload too large.' }, { status: 413 });
  }

  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ ok: false, error: 'Bad request.' }, { status: 400 }); }

  const email = String(body?.email || '').trim().toLowerCase();
  const password = String(body?.password || '');
  if (!email || !password) {
    return NextResponse.json({ ok: false, error: 'Email and password are required.' }, { status: 400 });
  }

  const cfgEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const cfgPass = process.env.ADMIN_PASSWORD || '';

  if (!cfgEmail || !cfgPass) {
    return NextResponse.json({
      ok: false,
      error: 'Admin credentials are not configured on this deployment. The owner must set ADMIN_EMAIL and ADMIN_PASSWORD in the environment (Vercel → Project → Settings → Environment Variables), then redeploy.',
    }, { status: 503 });
  }

  const ok = safeEqual(email, cfgEmail) && safeEqual(password, cfgPass);
  if (!ok) {
    return NextResponse.json({ ok: false, error: 'Incorrect admin credentials.' }, { status: 401 });
  }

  return NextResponse.json({ ok: true, role: 'admin' });
}
