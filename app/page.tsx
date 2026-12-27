'use client';
// DarkSight — root: boot sequence (fast launch, spec §17) → auth gate →
// first-launch sequence (spec §21) → main app.
import React, { useEffect, useState } from 'react';
import { useDS, currentUser } from '@/lib/store';
import { LoginScreen, ForgotPassword } from '@/components/Auth';
import { FirstLaunch } from '@/components/FirstLaunch';
import { MainApp } from '@/components/App';
import { OrbCanvas } from '@/components/Orb';

export default function Page() {
  const s = useDS();
  const user = currentUser(s);
  const [phase, setPhase] = useState<'boot' | 'app'>('boot');
  const [authView, setAuthView] = useState<'login' | 'forgot'>('login');
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setHydrated(true), 80);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (phase !== 'boot') return;
    const t = setTimeout(() => setPhase('app'), 1500); // core services < 2s (spec §17)
    return () => clearTimeout(t);
  }, [phase]);

  if (phase === 'boot' || !hydrated) {
    return (
      <div style={{ height: '100vh', display: 'grid', placeItems: 'center', background: 'var(--bg-1)' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ filter: 'drop-shadow(0 0 40px rgba(0,212,255,0.35))', display: 'inline-block' }}>
            <OrbCanvas size={120} state="idle" intensity={1.6} />
          </div>
          <div style={{ marginTop: 18, fontFamily: 'var(--font-display)', letterSpacing: '0.34em', fontSize: 13, color: 'var(--acc-1)' }}>
            DARKSIGHT
          </div>
          <div className="muted small" style={{ marginTop: 8, letterSpacing: '0.2em' }}>
            CORE SERVICES · DS-Ω · LOCAL-FIRST
          </div>
          <div className="progress" style={{ width: 220, margin: '16px auto 0' }}><i style={{ width: '82%', animation: 'none' }} /></div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div style={{ height: '100vh', position: 'relative', overflow: 'hidden', background: 'var(--bg-1)' }}>
        <div className="aurora-bg" />
        <div className="grid-overlay" />
        {authView === 'login'
          ? <LoginScreen onAuthed={() => { /* store already updated */ }} onForgot={() => setAuthView('forgot')} />
          : <ForgotPassword onBack={() => setAuthView('login')} />}
      </div>
    );
  }

  if (!user.onboarded) {
    return (
      <div style={{ height: '100vh', position: 'relative', overflow: 'hidden', background: 'var(--bg-1)' }}>
        <div className="aurora-bg" />
        <FirstLaunch
          user={user}
          onComplete={(p) => {
            s.completeOnboarding(user.id, { preferredName: p.preferredName || undefined, avatarHue: 200 });
            const cur = { professional: 'professional', friendly: 'friendly', sarcastic: 'sarcastic', mysterious: 'mysterious' } as const;
            s.updateSettings(user.id, {
              personality: (cur as any)[p.personality.toLowerCase()] || 'professional',
              proactive: (['aggressive', 'normal', 'minimal'].includes(p.proactive.toLowerCase()) ? p.proactive.toLowerCase() : 'normal') as any,
              screenCaptureAllowed: p.perms.screen,
              wakeWord: p.perms.mic,
            });
            s.logAudit(user.email, 'First launch completed', `persona: ${p.personality} · proactive: ${p.proactive}`, user.id);
          }}
        />
      </div>
    );
  }

  return <MainApp user={user} onLogout={() => s.logout()} />;
}
