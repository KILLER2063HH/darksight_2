'use client';
// DarkSight — First Launch Sequence (spec §21)
import React, { useEffect, useRef, useState } from 'react';
import { User } from '@/lib/types';
import { OrbCanvas } from './Orb';
import { Icon } from './Icons';

const VOICES = ['DarkSight Core (deep, resonant)', 'DarkSight Female (clear alto)', 'Jarvis-style (British, formal)', 'User Clone (beta)'];
const THEMES = [
  { id: 'obsidian-cyan', name: 'Obsidian · Cyan', css: 'linear-gradient(135deg,#0A0A0F,#00D4FF)' },
  { id: 'crimson', name: 'Crimson Data', css: 'linear-gradient(135deg,#180510,#FF2A6D)' },
  { id: 'gold-halo', name: 'Golden Halo', css: 'linear-gradient(135deg,#1A1408,#FFD700)' },
  { id: 'aurora', name: 'Green Aurora', css: 'linear-gradient(135deg,#04180C,#00FF88)' },
];
const USES = ['Development & code', 'Writing & research', 'Design & media', 'Gaming', 'Business & productivity', 'Everything — I am chaos'];

export function FirstLaunch({ user, onComplete }: { user: User; onComplete: (p: { preferredName: string; voice: string; theme: string; useCase: string; proactive: string; personality: string; perms: { screen: boolean; mic: boolean; a11y: boolean } }) => void }) {
  const [step, setStep] = useState(0);
  const [preferredName, setPreferredName] = useState(user.username);
  const [voice, setVoice] = useState(VOICES[0]);
  const [theme, setTheme] = useState(THEMES[0].id);
  const [useCase, setUseCase] = useState(USES[0]);
  const [proactive, setProactive] = useState('Normal');
  const [personality, setPersonality] = useState('Professional');
  const [perms, setPerms] = useState({ screen: false, mic: false, a11y: false });
  const [tutorial, setTutorial] = useState({ say: false, click: false, drag: false });
  const spoke = useRef(false);

  useEffect(() => {
    if (step === 0 && !spoke.current && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      spoke.current = true;
      try {
        const u = new SpeechSynthesisUtterance("Welcome. Let's begin.");
        u.rate = 0.95; u.pitch = 0.75; u.volume = 0.9;
        window.speechSynthesis.speak(u);
      } catch { /* silent */ }
    }
  }, [step]);

  const isAdmin = user.role === 'admin';
  const steps = 6;

  return (
    <div style={{ position: 'relative', zIndex: 1, height: '100%', display: 'grid', placeItems: 'center', padding: 20 }}>
      <div style={{ width: 'min(660px, 94vw)' }} className="oni-step" key={step}>
        {/* 1 — Welcome */}
        {step === 0 && (
          <div style={{ textAlign: 'center' }}>
            <div style={{ display: 'inline-block', filter: 'drop-shadow(0 0 50px rgba(0,212,255,0.45))', animation: 'pulseGlow 4s infinite', borderRadius: '50%' }}>
              <OrbCanvas size={190} state="idle" intensity={1.4} />
            </div>
            <h1 style={{ fontSize: 24, letterSpacing: '0.14em', margin: '22px 0 10px' }}>I am DarkSight.</h1>
            <div className="muted" style={{ fontSize: 14 }}>Your digital consciousness, elevated.</div>
            <div className="small muted" style={{ marginTop: 26, lineHeight: 1.9 }}>
              Codename DS-Ω · Tier-1 Autonomous Digital Assistant<br />
              Omnipresent background agent + active interface · local-first, always private
            </div>
            <button className="btn btn-primary" style={{ marginTop: 28, padding: '12px 34px' }} onClick={() => setStep(1)}>
              LET'S BEGIN
            </button>
          </div>
        )}

        {/* 2 — Account setup */}
        {step === 1 && (
          <div className="glass" style={{ padding: 28 }}>
            <h2 style={{ fontSize: 17, letterSpacing: '0.08em' }}>ACCOUNT SETUP</h2>
            <div className="modal-sub">
              {isAdmin
                ? 'Administrator detected — ADMIN-DS-Ω-001. Immutable credentials verified. Skipping standard registration.'
                : 'Email verified ✓ · password stored (Argon2id-class) ✓. Now personalize me.'}
            </div>
            <label className="fld">What should I call you?</label>
            <input className="input" value={preferredName} onChange={(e) => setPreferredName(e.target.value)} placeholder="Your preferred name — or I'll default to Sir/Ma'am" />
            <div style={{ height: 16 }} />
            <label className="fld">Preferred voice</label>
            <select className="input" value={voice} onChange={(e) => setVoice(e.target.value)}>
              {VOICES.map((v) => <option key={v}>{v}</option>)}
            </select>
            <div style={{ height: 16 }} />
            <label className="fld">Orb color theme</label>
            <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
              {THEMES.map((t) => (
                <button key={t.id} onClick={() => setTheme(t.id)} className="btn btn-sm"
                  style={{ borderColor: theme === t.id ? 'var(--acc-1)' : 'var(--glass-brd)', padding: '8px 12px' }}>
                  <span style={{ width: 15, height: 15, borderRadius: 5, background: t.css, display: 'inline-block' }} /> {t.name}
                </button>
              ))}
            </div>
            <div className="row" style={{ marginTop: 26, justifyContent: 'flex-end' }}>
              <button className="btn" onClick={() => setStep(0)}>Back</button>
              <button className="btn btn-primary" onClick={() => setStep(isAdmin ? 2 : 2)}>Continue</button>
            </div>
          </div>
        )}

        {/* 3 — Permission setup */}
        {step === 2 && (
          <div className="glass" style={{ padding: 28 }}>
            <h2 style={{ fontSize: 17, letterSpacing: '0.08em' }}>PERMISSION SETUP</h2>
            <div className="modal-sub">Each grant unlocks a capability. Everything is local-first — screen data never leaves this device unless you explicitly allow it.</div>

            {[
              { k: 'screen' as const, icon: 'eye', title: 'Allow me to see your screen?', desc: 'Required for Screen Tools — summarize, explain, capture, OCR. Frames are processed locally and never uploaded without explicit permission.', ok: 'Screen access granted — Screen Tools armed.' },
              { k: 'mic' as const, icon: 'mic', title: 'Allow me to hear you?', desc: 'Required for wake-word ("Hey DarkSight") and voice commands. A visual indicator shows whenever I am listening. You can mute me anytime.', ok: 'Microphone granted — wake word armed.' },
              { k: 'a11y' as const, icon: 'zap', title: 'Allow me to control apps?', desc: 'Required for the App Control Matrix — launching, switching, closing apps and filling forms on your behalf. Destructive actions always ask twice.', ok: 'Accessibility granted — App Control armed.' },
            ].map((p) => (
              <div className="perm-card" key={p.k}>
                <div className="pi"><Icon name={p.icon} size={21} color="#00D4FF" /></div>
                <div className="grow">
                  <div style={{ fontWeight: 700, fontSize: 13.5 }}>{p.title}</div>
                  <div className="small muted" style={{ marginTop: 3, lineHeight: 1.55 }}>{p.desc}</div>
                  {perms[p.k] && <div className="small" style={{ color: 'var(--ok)', marginTop: 5 }}>✓ {p.ok}</div>}
                </div>
                <button className={`btn btn-sm ${perms[p.k] ? '' : 'btn-primary'}`} onClick={() => setPerms((x) => ({ ...x, [p.k]: true }))}>
                  {perms[p.k] ? 'GRANTED' : 'ALLOW'}
                </button>
              </div>
            ))}
            <div className="row" style={{ justifyContent: 'space-between', marginTop: 8 }}>
              <span className="small muted">You can change any of these later in Settings → Privacy.</span>
              <button className="btn btn-primary" onClick={() => setStep(3)}>Continue</button>
            </div>
          </div>
        )}

        {/* 4 — Tutorial */}
        {step === 3 && (
          <div className="glass" style={{ padding: 28 }}>
            <h2 style={{ fontSize: 17, letterSpacing: '0.08em' }}>TUTORIAL — TRY ME</h2>
            <div className="modal-sub">Three basics. Master these and the advanced systems unlock progressively.</div>
            {[
              { k: 'say' as const, icon: 'mic', text: 'Try saying “Hey DarkSight, what’s the weather?” — type it below to simulate the wake word.' },
              { k: 'click' as const, icon: 'target', text: 'Try clicking my orb and selecting “Summarize Screen” from the Mod Menu (long-press works too).' },
              { k: 'drag' as const, icon: 'arrow', text: 'Try dragging me to your preferred corner — I magnetically snap near edges.' },
            ].map((t) => (
              <div className="perm-card" key={t.k}>
                <div className="pi"><Icon name={t.icon} size={21} color="#00D4FF" /></div>
                <div className="grow">
                  <div className="small" style={{ lineHeight: 1.6 }}>{t.text}</div>
                  {tutorial[t.k] && <div className="small" style={{ color: 'var(--ok)', marginTop: 5 }}>✓ Completed</div>}
                  {t.k === 'say' && !tutorial.say && (
                    <input className="input" style={{ marginTop: 8 }} placeholder='Type: hey darksight, what is the weather'
                      onKeyDown={(e) => { if (e.key === 'Enter' && /darksight|omega/i.test((e.target as HTMLInputElement).value)) setTutorial((x) => ({ ...x, say: true })); }} />
                  )}
                </div>
                {t.k !== 'say' && (
                  <button className="btn btn-sm" onClick={() => setTutorial((x) => ({ ...x, [t.k]: true }))}>DONE</button>
                )}
              </div>
            ))}
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn btn-primary" onClick={() => setStep(4)} disabled={!(tutorial.say && tutorial.click && tutorial.drag)}>
                Continue {!(tutorial.say && tutorial.click && tutorial.drag) && '(complete all three)'}
              </button>
            </div>
          </div>
        )}

        {/* 5 — Personalization */}
        {step === 4 && (
          <div className="glass" style={{ padding: 28 }}>
            <h2 style={{ fontSize: 17, letterSpacing: '0.08em' }}>PERSONALIZATION</h2>
            <div className="modal-sub">This tailors my proactive suggestions and tone.</div>
            <label className="fld">What do you primarily use your computer for?</label>
            <select className="input" value={useCase} onChange={(e) => setUseCase(e.target.value)}>{USES.map((u) => <option key={u}>{u}</option>)}</select>
            <div style={{ height: 16 }} />
            <label className="fld">When should I be proactive?</label>
            <div className="row" style={{ gap: 9 }}>
              {['Aggressive', 'Normal', 'Minimal'].map((p) => (
                <button key={p} className={`btn btn-sm ${proactive === p ? 'btn-primary' : ''}`} onClick={() => setProactive(p)}>{p}</button>
              ))}
            </div>
            <div style={{ height: 16 }} />
            <label className="fld">Choose your orb's personality</label>
            <div className="row" style={{ gap: 9 }}>
              {['Professional', 'Friendly', 'Sarcastic', 'Mysterious'].map((p) => (
                <button key={p} className={`btn btn-sm ${personality === p ? 'btn-primary' : ''}`} onClick={() => setPersonality(p)}>{p}</button>
              ))}
            </div>
            <div className="row" style={{ justifyContent: 'flex-end', marginTop: 24 }}>
              <button className="btn btn-primary" onClick={() => setStep(5)}>Continue</button>
            </div>
          </div>
        )}

        {/* 6 — Completion */}
        {step === 5 && (
          <div style={{ textAlign: 'center' }}>
            <div style={{ display: 'inline-block', filter: 'drop-shadow(0 0 44px rgba(0,255,136,0.4))' }}>
              <OrbCanvas size={160} state="success" />
            </div>
            <h1 style={{ fontSize: 21, letterSpacing: '0.12em', margin: '22px 0 10px' }}>DarkSight is ready.</h1>
            <div className="muted" style={{ fontSize: 14.5 }}>“I'm always here. Just call my name.”</div>
            <div className="small muted" style={{ marginTop: 20, lineHeight: 1.9 }}>
              Orb settling into position ✓ · wake word armed ✓<br />
              First proactive suggestion will arrive within 5 minutes of real usage.
            </div>
            <button className="btn btn-primary" style={{ marginTop: 28, padding: '12px 36px' }} onClick={() =>
              onComplete({ preferredName, voice, theme, useCase, proactive, personality, perms })
            }>
              ENTER DARKSIGHT
            </button>
          </div>
        )}

        <div className="oni-dots">
          {Array.from({ length: steps }).map((_, i) => <span key={i} className={i === step ? 'on' : ''} />)}
        </div>
      </div>
    </div>
  );
}
