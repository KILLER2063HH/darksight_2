'use client';
// DarkSight — Settings Panel (spec §12.5): 9 sections, wired to persisted settings.
import React, { useEffect, useMemo, useState } from 'react';
import { Icon } from './Icons';
import { Settings, User, Tier } from '@/lib/types';
import { useDS } from '@/lib/store';
import { deviceName, passwordStrength, validNewPassword, pseudoIp, pseudoLocation } from '@/lib/security';
import { APPS, relTime } from '@/lib/engine';

const SECTIONS = [
  { id: 'general', label: 'General', icon: 'gear' },
  { id: 'voice', label: 'Voice', icon: 'mic' },
  { id: 'orb', label: 'Orb', icon: 'spark' },
  { id: 'privacy', label: 'Privacy', icon: 'shield' },
  { id: 'ai', label: 'AI', icon: 'brain' },
  { id: 'apps', label: 'Apps', icon: 'grid' },
  { id: 'shortcuts', label: 'Shortcuts', icon: 'sliders' },
  { id: 'account', label: 'Account', icon: 'user' },
  { id: 'advanced', label: 'Advanced', icon: 'terminal' },
] as const;

const CONNECTED_APPS = [
  { name: 'Spotify', icon: 'music', perm: 'Playback control', on: true },
  { name: 'Chrome', icon: 'globe', perm: 'Tab control + page context', on: true },
  { name: 'VS Code', icon: 'code', perm: 'File context, code actions', on: true },
  { name: 'Discord', icon: 'chat', perm: 'Messages (read/reply)', on: true },
  { name: 'Slack', icon: 'chat', perm: 'Messages + DND control', on: true },
  { name: 'Zoom', icon: 'phone2', perm: 'Meeting join (calendar)', on: false },
  { name: 'Banking App', icon: 'lock', perm: 'BLACKLISTED by default (spec §5)', on: false },
];

function Row({ t, d, children }: { t: string; d?: string; children: React.ReactNode }) {
  return (
    <div className="set-row">
      <div className="info"><div className="t">{t}</div>{d && <div className="d">{d}</div>}</div>
      {children}
    </div>
  );
}
function Toggle({ v, set }: { v: boolean; set: (b: boolean) => void }) {
  return <div className={`tgl ${v ? 'on' : ''}`} onClick={() => set(!v)} />;
}

export function SettingsPanel({ user, settings, onPatch, initialSection, onClose, toast }: {
  user: User;
  settings: Settings;
  onPatch: (p: Partial<Settings>) => void;
  initialSection?: string;
  onClose: () => void;
  toast: (kind: 'ok' | 'err' | 'info', text: string) => void;
}) {
  const [sec, setSec] = useState<string>(initialSection || 'general');
  const [voices, setVoices] = useState<string[]>([]);
  const { loginHistory, knowledge, addKnowledge, removeKnowledge, users, revokeDevice, setUserSecurity, adminSetTier } = useDS();
  const [newPw, setNewPw] = useState('');
  const [kbText, setKbText] = useState('');
  const me = users.find((u) => u.id === user.id) || user;
  const hist = loginHistory.slice(0, 50);

  useEffect(() => {
    try {
      const v = window.speechSynthesis?.getVoices?.() || [];
      setVoices(v.map((x) => x.name).slice(0, 12));
    } catch { setVoices([]); }
  }, []);

  const exp = settings.experimental, dev = settings.developer;

  return (
    <div className="panel-layer" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="glass modal-lg" style={{ height: '86vh', display: 'flex', padding: 0, overflow: 'hidden' }}>
        <div className="settings-shell" style={{ width: '100%' }}>
          <div className="settings-nav">
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 13, letterSpacing: '0.16em', padding: '10px 13px 16px', color: 'var(--acc-1)' }}>SETTINGS</div>
            {SECTIONS.map((s) => (
              <button key={s.id} className={sec === s.id ? 'act' : ''} onClick={() => setSec(s.id)}>
                <Icon name={s.icon} size={14} /> {s.label}
              </button>
            ))}
            <div className="grow" />
            <button className="btn btn-sm" style={{ margin: '10px 13px' }} onClick={onClose}>Close</button>
          </div>

          <div className="settings-body">
            {sec === 'general' && (
              <>
                <h2>General</h2><div className="sub">Language, theme, startup behavior (spec §12.5 — General).</div>
                <Row t="Language" d="Assistant language + STT/TTS locale"><select className="input" style={{ width: 200 }} value={settings.language} onChange={(e) => onPatch({ language: e.target.value })}>
                  {['English (US)', 'English (UK)', 'हिन्दी', 'Español', 'Français', 'Deutsch', '日本語', 'العربية'].map((l) => <option key={l}>{l}</option>)}
                </select></Row>
                <Row t="Theme" d="Neon Noir is the only true way"><span className="chip">Neon Noir (locked)</span></Row>
                <Row t="Start with OS" d="Boot option — core services < 2 s, full AI < 10 s (spec §17)"><Toggle v={settings.startup} set={(b) => onPatch({ startup: b })} /></Row>
                <Row t="Proactivity" d="How eagerly I anticipate your needs"><select className="input" style={{ width: 200 }} value={settings.proactive} onChange={(e) => onPatch({ proactive: e.target.value as any })}>
                  <option value="aggressive">Aggressive</option><option value="normal">Normal</option><option value="minimal">Minimal</option>
                </select></Row>
              </>
            )}

            {sec === 'voice' && (
              <>
                <h2>Voice</h2><div className="sub">Wake word, voices, speech speed (spec §8 architecture).</div>
                <Row t="Wake word" d="Always listening — processed locally, no cloud"><Toggle v={settings.wakeWord} set={(b) => onPatch({ wakeWord: b })} /></Row>
                <Row t="Primary wake phrase"><input className="input" style={{ width: 200 }} value={settings.wakePrimary} onChange={(e) => onPatch({ wakePrimary: e.target.value })} /></Row>
                <Row t="Secondary wake phrase"><input className="input" style={{ width: 200 }} value={settings.wakeSecondary} onChange={(e) => onPatch({ wakeSecondary: e.target.value })} /></Row>
                <Row t="Sensitivity"><select className="input" style={{ width: 200 }} value={settings.sensitivity} onChange={(e) => onPatch({ sensitivity: e.target.value as any })}>
                  {['low', 'medium', 'high', 'always'].map((x) => <option key={x} value={x}>{x[0].toUpperCase() + x.slice(1)}</option>)}
                </select></Row>
                <Row t="Voice selection" d="System voices available in this browser">
                  <select className="input" style={{ width: 260 }} value={settings.voiceName} onChange={(e) => onPatch({ voiceName: e.target.value })}>
                    <option value="">DarkSight Core (default)</option>
                    {voices.map((v) => <option key={v} value={v}>{v}</option>)}
                  </select>
                </Row>
                <Row t="Speech speed" d={`${settings.rate.toFixed(2)}× (0.5 – 2.0)`}>
                  <input type="range" min={0.5} max={2} step={0.05} value={settings.rate} onChange={(e) => onPatch({ rate: +e.target.value })} style={{ width: 200 }} />
                </Row>
                <Row t="Pitch" d={`${settings.pitchShift > 0 ? '+' : ''}${settings.pitchShift}% of 85 Hz base`}>
                  <input type="range" min={-20} max={20} step={1} value={settings.pitchShift} onChange={(e) => onPatch({ pitchShift: +e.target.value })} style={{ width: 200 }} />
                </Row>
                <Row t="Whisper mode" d="Ultra-quiet output for late-night usage"><Toggle v={settings.whisperMode} set={(b) => onPatch({ whisperMode: b })} /></Row>
                <Row t="Ambient hum" d="Optional idle sound from the orb"><Toggle v={settings.ambientHum} set={(b) => onPatch({ ambientHum: b })} /></Row>
              </>
            )}

            {sec === 'orb' && (
              <>
                <h2>Orb</h2><div className="sub">Size, position, animation intensity, transparency (spec §3).</div>
                <Row t="Size" d={`${settings.orbSize}px (32 – 128, scroll wheel also works)`}>
                  <input type="range" min={32} max={128} step={1} value={settings.orbSize} onChange={(e) => onPatch({ orbSize: +e.target.value })} style={{ width: 200 }} />
                </Row>
                <Row t="Position" d="Magnetic snap engages within 40px of edges">
                  <button className="btn btn-sm" onClick={() => onPatch({ orbPos: { x: 0.97, y: 0.06 } })}>Top-right</button>
                  <button className="btn btn-sm" style={{ marginLeft: 6 }} onClick={() => onPatch({ orbPos: { x: 0.03, y: 0.06 } })}>Top-left</button>
                </Row>
                <Row t="Animation intensity" d={`${Math.round(settings.animIntensity * 100)}% particle energy`}>
                  <input type="range" min={0} max={2} step={0.1} value={settings.animIntensity} onChange={(e) => onPatch({ animIntensity: +e.target.value })} style={{ width: 200 }} />
                </Row>
                <Row t="Transparency" d="Auto-fades to 30% during intensive typing regardless">
                  <input type="range" min={0.3} max={1} step={0.05} value={settings.orbTransparency} onChange={(e) => onPatch({ orbTransparency: +e.target.value })} style={{ width: 200 }} />
                </Row>
              </>
            )}

            {sec === 'privacy' && (
              <>
                <h2>Privacy</h2><div className="sub">Local-first storage, encryption, retention (spec §19).</div>
                <Row t="Data retention" d="AES-256 at rest · TLS 1.3 in transit · zero-knowledge">
                  <select className="input" style={{ width: 200 }} value={settings.dataRetention} onChange={(e) => onPatch({ dataRetention: e.target.value })}>
                    {['1 day', '7 days', '30 days', '1 year', 'forever'].map((x) => <option key={x}>{x}</option>)}
                  </select>
                </Row>
                <Row t="Screen capture permission" d="Explicit per-session grant; a visual indicator shows while active"><Toggle v={settings.screenCaptureAllowed} set={(b) => onPatch({ screenCaptureAllowed: b })} /></Row>
                <Row t="Cloud sync" d="Optional, encrypted with user-managed keys"><Toggle v={settings.cloudSync} set={(b) => onPatch({ cloudSync: b })} /></Row>
                <Row t="Incognito mode" d="No logging, no learning, no history"><Toggle v={settings.incognito} set={(b) => onPatch({ incognito: b })} /></Row>
                <Row t="Third-party sharing" d="Opt-in only, granular permissions"><span className="badge badge-ok">Opt-in — currently none</span></Row>
                <div className="divider" />
                <div className="small muted" style={{ lineHeight: 1.8 }}>
                  GDPR / CCPA: right to deletion, data export, transparency. A full audit log of every action is stored locally — see Security Center in the Admin Panel.
                </div>
              </>
            )}

            {sec === 'ai' && (
              <>
                <h2>AI</h2><div className="sub">Model selection, creativity, response length (spec §6).</div>
                <Row t="Text engine" d="Switches automatically when a usage limit is hit">
                  <select className="input" style={{ width: 200 }} value={settings.aiModel} onChange={(e) => onPatch({ aiModel: e.target.value as any })}>
                    <option value="deepseek">DeepSeek</option><option value="qwen">Qwen</option><option value="claude">Claude</option>
                  </select>
                </Row>
                <Row t="Creativity" d={`${Math.round(settings.creativity * 100)}%`}>
                  <input type="range" min={0} max={1} step={0.05} value={settings.creativity} onChange={(e) => onPatch({ creativity: +e.target.value })} style={{ width: 200 }} />
                </Row>
                <Row t="Response length"><select className="input" style={{ width: 200 }} value={settings.responseLength} onChange={(e) => onPatch({ responseLength: e.target.value as any })}>
                  <option value="concise">Concise</option><option value="balanced">Balanced</option><option value="detailed">Detailed</option>
                </select></Row>
                <Row t="Personality" d="Orb persona chosen at first launch"><select className="input" style={{ width: 200 }} value={settings.personality} onChange={(e) => onPatch({ personality: e.target.value as any })}>
                  {['professional', 'friendly', 'sarcastic', 'mysterious'].map((x) => <option key={x} value={x}>{x[0].toUpperCase() + x.slice(1)}</option>)}
                </select></Row>
                <div className="divider" />
                <label className="fld">Persistent knowledge — “Remember that …”</label>
                <div className="row" style={{ gap: 8 }}>
                  <input className="input grow" value={kbText} placeholder="e.g. I prefer dark mode in all apps" onChange={(e) => setKbText(e.target.value)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && kbText.trim()) { addKnowledge(user.id, kbText.trim()); setKbText(''); toast('ok', 'Committed to memory.'); } }} />
                  <button className="btn btn-primary btn-sm" onClick={() => { if (kbText.trim()) { addKnowledge(user.id, kbText.trim()); setKbText(''); toast('ok', 'Committed to memory.'); } }}>Add</button>
                </div>
                <div style={{ marginTop: 10 }}>
                  {knowledge.filter((k) => k.userId === user.id).length === 0 && <div className="small muted">Nothing learned yet. Teach me a preference above.</div>}
                  {knowledge.filter((k) => k.userId === user.id).slice(0, 6).map((k) => (
                    <div key={k.id} className="row" style={{ margin: '6px 0', background: 'rgba(0,212,255,0.05)', borderRadius: 9, padding: '8px 12px' }}>
                      <Icon name="brain" size={13} color="#00D4FF" />
                      <span className="small grow">{k.text}</span>
                      <button className="btn btn-sm btn-ghost" onClick={() => removeKnowledge(k.id)}><Icon name="trash" size={12} /></button>
                    </div>
                  ))}
                </div>
              </>
            )}

            {sec === 'apps' && (
              <>
                <h2>Apps</h2><div className="sub">Connected apps, permissions, and the control blacklist (spec §5).</div>
                {CONNECTED_APPS.map((a) => (
                  <Row key={a.name} t={a.name} d={a.perm}>
                    {a.name === 'Banking App'
                      ? <span className="badge badge-err">BLOCKED</span>
                      : <Toggle v={a.on} set={() => toast('info', `${a.name} integration ${a.on ? 'disabled' : 'enabled'} (demo).`)} />}
                  </Row>
                ))}
                <div className="divider" />
                <label className="fld">Blacklist — apps DarkSight may never control</label>
                <div className="row" style={{ flexWrap: 'wrap', gap: 8 }}>
                  {APPS.slice(0, 10).map((app) => {
                    const on = settings.blacklistedApps.includes(app);
                    return (
                      <span key={app} className={`chip ${on ? '' : 'muted'}`} style={{ cursor: 'pointer', opacity: on ? 1 : 0.55 }}
                        onClick={() => onPatch({ blacklistedApps: on ? settings.blacklistedApps.filter((x) => x !== app) : [...settings.blacklistedApps, app] })}>
                        {on ? <Icon name="lock" size={11} color="#FF2A6D" /> : null} {app}
                      </span>
                    );
                  })}
                </div>
                <div className="small muted" style={{ marginTop: 10 }}>Banking apps are blocked from DarkSight control by the safety protocol (spec §5 — Safety).</div>
              </>
            )}

            {sec === 'shortcuts' && (
              <>
                <h2>Shortcuts</h2><div className="sub">Keyboard bindings & gestures (spec §12.5 — Shortcuts).</div>
                {[
                  ['Command palette', 'Ctrl + Shift + Space'],
                  ['Push-to-talk', 'Right Ctrl (hold)'],
                  ['Wake word', settings.wakePrimary + ' / ' + settings.wakeSecondary],
                  ['Activate orb', 'Click'],
                  ['Mod menu', 'Long-press orb (480 ms)'],
                  ['Resize orb', 'Scroll wheel over orb'],
                  ['Move orb', 'Drag — magnetic edge snap'],
                  ['Escape', 'Close topmost overlay'],
                ].map(([a, b]) => <Row key={a} t={a}><span className="kbd">{b}</span></Row>)}
              </>
            )}

            {sec === 'account' && (
              <>
                <h2>Account</h2><div className="sub">Profile, subscription, security (spec §10, §11).</div>
                <Row t="Username"><span>{me.username}</span></Row>
                <Row t="Email (primary identifier)"><span className="mono small">{me.email}</span></Row>
                <Row t="Subscription" d="Usage limits configurable by admin">
                  <select className="input" style={{ width: 170 }} value={me.tier} onChange={(e) => { adminSetTier(me.id, e.target.value as Tier); toast('ok', `Subscription → ${e.target.value.toUpperCase()}.`); }}>
                    <option value="free">Free</option><option value="pro">Pro</option><option value="enterprise">Enterprise</option>
                  </select>
                </Row>
                <div className="divider" />
                <h3 style={{ fontSize: 13, marginBottom: 6 }}>Two-factor authentication</h3>
                {([['totp', 'Authenticator app (TOTP)'], ['sms', 'SMS verification'], ['hwkey', 'Hardware key (YubiKey)'], ['biometric', 'Biometrics — Windows Hello / Touch ID']] as const).map(([k, label]) => (
                  <Row key={k} t={label} d={k === 'totp' ? 'Demo build: any 6-digit code verifies.' : undefined}>
                    <Toggle v={!!me.security?.[k]} set={(b) => { setUserSecurity(me.id, { [k]: b }); toast('ok', `${label} ${b ? 'enabled' : 'disabled'}.`); }} />
                  </Row>
                ))}
                <div className="divider" />
                <h3 style={{ fontSize: 13, marginBottom: 6 }}>Active sessions & devices</h3>
                {(me.devices || []).length === 0 && <div className="small muted">No registered devices yet.</div>}
                {(me.devices || []).map((d) => (
                  <Row key={d.id} t={d.name + (d.current ? ' — this device' : '')} d={`Last seen ${relTime(d.lastSeen)}`}>
                    <button className="btn btn-sm btn-danger" onClick={() => { revokeDevice(me.id, d.id); toast('ok', 'Access revoked.'); }}>Revoke</button>
                  </Row>
                ))}
                <div className="divider" />
                <h3 style={{ fontSize: 13, marginBottom: 6 }}>Login history — last 50</h3>
                <div style={{ maxHeight: 200, overflowY: 'auto' }}>
                  <table className="tbl">
                    <thead><tr><th>Time</th><th>Device</th><th>IP</th><th>Location</th><th>Status</th></tr></thead>
                    <tbody>
                      {hist.filter((h) => h.email === me.email).slice(0, 12).map((h) => (
                        <tr key={h.id}>
                          <td className="small">{new Date(h.ts).toLocaleString()}</td>
                          <td className="small">{h.device}</td>
                          <td className="small mono">{h.ip}</td>
                          <td className="small">{pseudoLocation(h.ip)}</td>
                          <td><span className={`badge ${h.ok ? 'badge-ok' : 'badge-err'}`}>{h.ok ? 'OK' : 'FAILED'}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            {sec === 'advanced' && (
              <>
                <h2>Advanced</h2><div className="sub">Developer options, debug mode, experimental features (spec §18).</div>
                <Row t="API access" d="Developer API for custom integrations"><Toggle v={dev.api} set={(b) => onPatch({ developer: { ...dev, api: b } })} /></Row>
                <Row t="Debug mode" d="Verbose console diagnostics"><Toggle v={dev.debug} set={(b) => onPatch({ developer: { ...dev, debug: b } })} /></Row>
                <Row t="Webhooks" d="External event triggers"><Toggle v={dev.webhooks} set={(b) => onPatch({ developer: { ...dev, webhooks: b } })} /></Row>
                <div className="divider" />
                <h3 style={{ fontSize: 13, marginBottom: 6 }}>Experimental capabilities (spec §18)</h3>
                <Row t="AR Mode" d="Webcam overlay orb, gesture control, object recognition"><Toggle v={exp.ar} set={(b) => onPatch({ experimental: { ...exp, ar: b } })} /></Row>
                <Row t="Health & Wellness" d="Posture detection, 20-20-20 eye-strain reminders"><Toggle v={exp.health} set={(b) => onPatch({ experimental: { ...exp, health: b } })} /></Row>
                <Row t="Multi-User Collaboration" d="Team mode, roles, shared workspaces"><Toggle v={exp.multiUser} set={(b) => onPatch({ experimental: { ...exp, multiUser: b } })} /></Row>
                <Row t="Smart Home" d="Philips Hue, Nest, Ring, Alexa, Google Home"><Toggle v={exp.smartHome} set={(b) => onPatch({ experimental: { ...exp, smartHome: b } })} /></Row>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
