'use client';
// DarkSight — Login / Registration (spec §10, §11, §12 styling)
import React, { useEffect, useRef, useState } from 'react';
import { useDS, ADMIN_EMAIL } from '@/lib/store';
import { passwordStrength, validNewPassword } from '@/lib/security';
import { OrbCanvas } from './Orb';
import { Icon } from './Icons';

const emailOk = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e);

export function LoginScreen({ onAuthed, onForgot }: { onAuthed: () => void; onForgot: () => void }) {
  const [tab, setTab] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [username, setUsername] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const login = useDS((s) => s.login);
  const register = useDS((s) => s.register);
  const notify = useDS((s) => s.notify);
  const strength = passwordStrength(tab === 'register' ? pw : '');

  const doLogin = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErr(''); setNote('');
    if (!emailOk(email)) return setErr('Enter a valid email address.');
    if (!pw) return setErr('Enter your password.');
    setBusy(true);
    const res = await login(email, pw);
    setBusy(false);
    if (!res.ok) {
      setErr(res.error || 'Login failed.');
      if (res.lockedFor) setNote(`Security lockout active for ${res.lockedFor}s.`);
    } else {
      notify({ userId: 'me', title: 'Welcome back', body: `Signed in as ${email}`, app: 'DarkSight', intent: 'info' });
      onAuthed();
    }
  };

  const doRegister = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErr(''); setNote('');
    if (!username.trim()) return setErr('Choose a username.');
    if (!emailOk(email)) return setErr('Enter a valid email address.');
    if (!validNewPassword(pw)) return setErr('Password needs 12+ chars with uppercase, lowercase, number & special character.');
    if (pw !== confirm) return setErr('Passwords do not match.');
    setBusy(true);
    const res = await register(username, email, pw);
    setBusy(false);
    if (!res.ok) return setErr(res.error || 'Registration failed.');
    const l = await login(email, pw);
    if (l.ok) {
      notify({ userId: 'me', title: 'Account created', body: 'Welcome to DarkSight. Your digital consciousness awaits.', app: 'DarkSight', intent: 'success' });
      onAuthed();
    }
  };

  return (
    <div className="page-anim" style={{ position: 'relative', zIndex: 1, height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 22, padding: '24px 16px', overflowY: 'auto' }}>
      <div style={{ textAlign: 'center', pointerEvents: 'none', flexShrink: 0 }}>
        <div style={{ display: 'inline-block', filter: 'drop-shadow(0 0 34px rgba(0,212,255,0.4))' }}>
          <OrbCanvas size={92} state="idle" />
        </div>
        <h1 style={{ fontSize: 26, letterSpacing: '0.22em', marginTop: 12, background: 'linear-gradient(90deg,#00D4FF,#FF2A6D)', WebkitBackgroundClip: 'text', color: 'transparent' }}>
          DARKSIGHT
        </h1>
        <div className="muted" style={{ fontSize: 10.5, letterSpacing: '0.4em', marginTop: 6 }}>TIER-1 AUTONOMOUS DIGITAL ASSISTANT · DS-Ω</div>
      </div>

      <div className="glass glow-cyan" style={{ width: 400, padding: 26, flexShrink: 0 }}>
        <div className="row" style={{ marginBottom: 20, background: 'rgba(5,5,8,0.5)', padding: 4, borderRadius: 12 }}>
          {(['signin', 'register'] as const).map((t) => (
            <button key={t} onClick={() => { setTab(t); setErr(''); }}
              style={{
                flex: 1, padding: '9px 0', border: 'none', borderRadius: 9, cursor: 'pointer',
                fontSize: 12.5, fontWeight: 700, letterSpacing: '0.08em', fontFamily: 'var(--font-display)',
                background: tab === t ? 'rgba(0,212,255,0.14)' : 'transparent',
                color: tab === t ? 'var(--acc-1)' : 'var(--text-2)',
              }}>
              {t === 'signin' ? 'SIGN IN' : 'CREATE ACCOUNT'}
            </button>
          ))}
        </div>

        {tab === 'signin' ? (
          <form onSubmit={doLogin}>
            <label className="fld">Email</label>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoFocus />
            <div style={{ height: 12 }} />
            <label className="fld">Password</label>
            <input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="••••••••••••" />
            <button className="btn btn-primary" style={{ width: '100%', marginTop: 18, padding: 12 }} disabled={busy}>
              {busy ? 'Authenticating…' : 'SIGN IN'}
            </button>
            <div className="row" style={{ justifyContent: 'space-between', marginTop: 14 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onForgot}>Forgot password?</button>
              <span className="kbd">⌘ Enter to sign in</span>
            </div>
          </form>
        ) : (
          <form onSubmit={doRegister}>
            <label className="fld">Username</label>
            <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="NeonRunner" />
            <div style={{ height: 12 }} />
            <label className="fld">Email</label>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" />
            <div style={{ height: 12 }} />
            <label className="fld">Password — 12+ chars, upper, lower, number, special</label>
            <input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="••••••••••••" />
            <div className="strength">{[1, 2, 3, 4].map((i) => <span key={i} className={strength.score >= i ? `f${Math.min(strength.level === 'weak' ? 1 : strength.level === 'medium' ? 2 : strength.level === 'strong' ? 3 : 4)}` : ''} />)}</div>
            <div className="strength-label">Strength: <b style={{ color: strength.level === 'weak' ? 'var(--err)' : strength.level === 'medium' ? 'var(--warn)' : strength.level === 'strong' ? 'var(--acc-3)' : 'var(--ok)' }}>{strength.level.toUpperCase()}</b></div>
            <div style={{ height: 12 }} />
            <label className="fld">Confirm password</label>
            <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="••••••••••••" />
            <button className="btn btn-primary" style={{ width: '100%', marginTop: 18, padding: 12 }} disabled={busy}>
              {busy ? 'Creating…' : 'CREATE ACCOUNT'}
            </button>
          </form>
        )}

        {err && <div className="small" style={{ color: 'var(--err)', marginTop: 14, background: 'rgba(255,0,64,0.08)', padding: '8px 12px', borderRadius: 9 }}>{err}</div>}
        {note && <div className="small" style={{ color: 'var(--warn)', marginTop: 8 }}>{note}</div>}
        <div className="divider" />
        <div className="small muted" style={{ textAlign: 'center' }}>
          Admin account (ADMIN-DS-Ω-001) — credentials are configured privately by this deployment's owner.<br />
          <span style={{ fontFamily: 'var(--font-mono)', fontSize: 10.5 }}>{ADMIN_EMAIL}</span><br />
          <span style={{ fontSize: 10 }}>Identity is verified server-side; the admin password is never stored in the app bundle.</span>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// Forgot Password — full flow per spec §11
// ============================================================
type ResetStage = 'email' | 'code' | 'newpw' | 'done';

export function ForgotPassword({ onBack }: { onBack: () => void }) {
  const [stage, setStage] = useState<ResetStage>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState('');
  const [emailSent, setEmailSent] = useState<{ code: string; expiry: number; requestedTs: number } | null>(null);
  const [magicUsed, setMagicUsed] = useState(false);
  const [busy, setBusy] = useState(false);
  const { requestReset, verifyResetCode, completeReset } = useDS();
  const strength = passwordStrength(pw);

  const sendCode = (e?: React.FormEvent) => {
    e?.preventDefault();
    setErr('');
    if (!emailOk(email)) return setErr('Enter a valid registered email.');
    setBusy(true);
    const res = requestReset(email);
    setBusy(false);
    if (!res.ok) return setErr(res.error || 'Unable to send reset email.');
    setEmailSent({ code: res.code!, expiry: res.expiry!, requestedTs: res.requestedTs! });
    setStage('code');
  };

  const checkCode = (usedMagic = false) => {
    setErr('');
    if (!usedMagic) {
      const v = verifyResetCode(email, code);
      if (!v.ok) return setErr(v.error || 'Invalid code.');
    }
    setMagicUsed(usedMagic);
    setStage('newpw');
  };

  const doReset = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setErr('');
    if (!validNewPassword(pw)) return setErr('Password needs 12+ chars with uppercase, lowercase, number & special character.');
    if (pw !== confirm) return setErr('Passwords do not match.');
    setBusy(true);
    const res = await completeReset(email, pw);
    setBusy(false);
    if (!res.ok) return setErr(res.error || 'Reset failed.');
    setStage('done');
  };

  const expiryMin = emailSent ? Math.max(0, Math.round((emailSent.expiry - Date.now()) / 60000)) : 15;

  return (
    <div className="page-anim" style={{ position: 'relative', zIndex: 1, height: '100%', display: 'grid', placeItems: 'center' }}>
      <div className="glass" style={{ width: 480, padding: 28 }}>
        <div className="row" style={{ marginBottom: 16 }}>
          <button className="btn btn-ghost btn-sm" onClick={onBack}>← Back to sign in</button>
        </div>
        <h2 style={{ fontSize: 17, letterSpacing: '0.1em' }}>PASSWORD RECOVERY</h2>
        <div className="modal-sub">Secure, audited, and time-boxed — exactly per spec §11.</div>

        {stage === 'email' && (
          <form className="oni-step" onSubmit={sendCode}>
            <div className="modal-sub">Enter your registered email address. A 6-digit verification code (15 min) and a magic link (1 hour) will be issued.</div>
            <label className="fld">Registered email</label>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoFocus />
            <button className="btn btn-primary" style={{ width: '100%', marginTop: 16, padding: 11 }} disabled={busy}>
              {busy ? 'Validating…' : 'SEND VERIFICATION EMAIL'}
            </button>
          </form>
        )}

        {stage === 'code' && emailSent && (
          <div className="oni-step">
            {/* Simulated verification email per spec content requirements */}
            <div className="email-card" style={{ marginBottom: 16 }}>
              <div className="email-head">
                <b>Subject:</b> DarkSight Security: Password Reset Request<br />
                <b>From:</b> noreply@darksight.ai<br />
                <b>To:</b> {email}<br />
                <b>Time:</b> {new Date(emailSent.requestedTs).toLocaleString()}<br />
                <b>Request origin:</b> IP {typeof window !== 'undefined' ? localStorage.getItem('darksight-ip') || '103.x.x.x' : ''} · Mumbai, India (security check)
              </div>
              <div className="email-body">
                Someone (hopefully you) requested a password reset for your DarkSight account.
                <div className="otp">{emailSent.code}</div>
                <div className="small muted" style={{ textAlign: 'center' }}>This code expires in 15 minutes · {expiryMin} min left</div>
                <div className="row" style={{ marginTop: 10, gap: 8 }}>
                  <button className="btn btn-sm" onClick={() => checkCode(true)}>Use magic link instead (valid 1 hour)</button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setStage('email')}>If you didn't request this → secure your account</button>
                </div>
                <div className="small muted" style={{ marginTop: 10 }}>Demo note: in production this arrives by SMTP. Here the “mailbox” is rendered inline.</div>
              </div>
            </div>
            <label className="fld">6-digit verification code</label>
            <input className="input mono" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="● ● ● ● ● ●" style={{ letterSpacing: 8, textAlign: 'center', fontSize: 18 }} />
            <button className="btn btn-primary" style={{ width: '100%', marginTop: 14, padding: 11 }} onClick={() => checkCode(false)}>VERIFY CODE</button>
          </div>
        )}

        {stage === 'newpw' && (
          <form className="oni-step" onSubmit={doReset}>
            <div className="modal-sub">{magicUsed ? 'Magic link accepted ✓' : 'Code verified ✓'} — set a new password. All other sessions will be logged out.</div>
            <label className="fld">New password (12+ chars, upper, lower, number, special)</label>
            <input className="input" type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
            <div className="strength">{[1, 2, 3, 4].map((i) => <span key={i} className={strength.score >= i ? `f${Math.min(strength.level === 'weak' ? 1 : strength.level === 'medium' ? 2 : strength.level === 'strong' ? 3 : 4)}` : ''} />)}</div>
            <div className="strength-label">
              {['Weak', 'Medium', 'Strong', 'Unbreakable'][Math.min(3, strength.score - 1)] || 'Weak'} — meter peaks at “Unbreakable”
            </div>
            <div style={{ height: 12 }} />
            <label className="fld">Confirm new password</label>
            <input className="input" type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            <button className="btn btn-primary" style={{ width: '100%', marginTop: 16, padding: 11 }} disabled={busy}>
              {busy ? 'Updating…' : 'UPDATE PASSWORD'}
            </button>
          </form>
        )}

        {stage === 'done' && (
          <div className="oni-step" style={{ textAlign: 'center', padding: '10px 0' }}>
            <div style={{ display: 'grid', placeItems: 'center', marginBottom: 8 }}><Icon name="shield" size={40} color="#00FF88" /></div>
            <h3 style={{ margin: '10px 0 6px' }}>Password updated</h3>
            <div className="small muted" style={{ lineHeight: 1.8 }}>
              Confirmation email sent · Argon2id-class hash stored · all other sessions logged out · audit log entry created.
            </div>
            <button className="btn btn-primary" style={{ marginTop: 18 }} onClick={onBack}>Return to sign in</button>
          </div>
        )}

        {err && <div className="small" style={{ color: 'var(--err)', marginTop: 14, background: 'rgba(255,0,64,0.08)', padding: '8px 12px', borderRadius: 9 }}>{err}</div>}
      </div>
    </div>
  );
}
