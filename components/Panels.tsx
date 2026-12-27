'use client';
// DarkSight — Panels: Automation Studio (§18.10 DarkSight Script), Knowledge
// Base (§7), DarkSight Gallery (§6.2), About (§1).
import React, { useState } from 'react';
import { Icon } from './Icons';
import { useDS } from '@/lib/store';
import { Automation, GeneratedImage, User } from '@/lib/types';
import { relTime } from '@/lib/engine';

const EXAMPLE_SCRIPT = `when (time == "9:00 AM" and day == "Monday") {
  open("jira.com");
  say("Good morning! Here are your tasks for the week.");
}`;

const TRIGGERS = [
  { id: 'cron', label: 'Schedule (cron-like)', ph: 'Every Monday at 9 AM', icon: 'clock' },
  { id: 'trigger', label: 'Event trigger', ph: 'When I connect to home WiFi', icon: 'target' },
  { id: 'conditional', label: 'Conditional', ph: 'If CPU usage > 90% for 5 minutes', icon: 'activity' },
  { id: 'recorded', label: 'Recorded workflow', ph: 'Watch me do this once', icon: 'film' },
];

export function AutomationPanel({ user, onClose, toast }: { user: User; onClose: () => void; toast: (k: 'ok' | 'err' | 'info', s: string) => void }) {
  const s = useDS();
  const mine = s.automations.filter((a) => a.userId === user.id);
  const [name, setName] = useState('');
  const [type, setType] = useState<Automation['type']>('cron');
  const [trigger, setTrigger] = useState('');
  const [script, setScript] = useState('');
  const [tab, setTab] = useState<'list' | 'new' | 'script'>('list');

  const add = () => {
    if (!name.trim() || !trigger.trim()) return toast('err', 'Name and trigger are required.');
    s.addAutomation({ userId: user.id, name: name.trim(), type, trigger: trigger.trim(), script: script.trim() || EXAMPLE_SCRIPT, enabled: true });
    s.track(user.id, 'Automation', 'automation');
    toast('ok', `Automation “${name.trim()}” armed.`);
    setName(''); setTrigger(''); setScript(''); setTab('list');
  };

  return (
    <div className="panel-layer" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="glass modal modal-lg" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <div className="row" style={{ padding: '15px 20px', borderBottom: '1px solid var(--glass-brd)' }}>
          <Icon name="zap" size={17} color="#00D4FF" />
          <b style={{ fontFamily: 'var(--font-display)', fontSize: 14, letterSpacing: '0.14em' }}>AUTOMATION STUDIO</b>
          <div className="grow" />
          {(['list', 'new', 'script'] as const).map((t) => (
            <button key={t} className={`btn btn-sm ${tab === t ? 'btn-primary' : ''}`} onClick={() => setTab(t)}>
              {t === 'list' ? 'My automations' : t === 'new' ? 'New' : 'DarkSight Script'}
            </button>
          ))}
          <button className="btn btn-icon btn-ghost" onClick={onClose}><Icon name="x" size={15} /></button>
        </div>

        <div className="scroll" style={{ padding: 20, maxHeight: '70vh' }}>
          {tab === 'list' && (
            <>
              {mine.length === 0 && (
                <div className="small muted" style={{ lineHeight: 1.9 }}>
                  No automations yet. Examples from the spec:<br />
                  — “Every Monday at 9 AM, open Jira and show my tasks”<br />
                  — “When I connect to home WiFi, turn on lights” (IoT)<br />
                  — “If CPU usage &gt; 90% for 5 minutes, kill non-essential apps”
                </div>
              )}
              {mine.map((a) => (
                <div key={a.id} className="glass-sm" style={{ padding: 14, marginBottom: 10 }}>
                  <div className="row" style={{ gap: 10 }}>
                    <Icon name={TRIGGERS.find((t) => t.id === a.type)?.icon || 'clock'} size={14} color={a.enabled ? '#00FF88' : '#8A8AA0'} />
                    <b className="small grow">{a.name}</b>
                    <span className="badge badge-free">{a.type}</span>
                    <div className={`tgl ${a.enabled ? 'on' : ''}`} onClick={() => s.toggleAutomation(a.id)} />
                    <button className="btn btn-sm" onClick={() => { s.ranAutomation(a.id); toast('ok', `“${a.name}” executed (simulated).`); }}>Run</button>
                    <button className="btn btn-sm btn-ghost" onClick={() => s.removeAutomation(a.id)}><Icon name="trash" size={12} /></button>
                  </div>
                  <div className="small muted" style={{ marginTop: 7 }}>{a.trigger}</div>
                  {a.script && <pre className="mono" style={{ marginTop: 8, fontSize: 11, background: '#05050a', padding: 10, borderRadius: 9, border: '1px solid var(--glass-brd)', overflowX: 'auto' }}>{a.script}</pre>}
                  <div className="small muted" style={{ marginTop: 6, fontSize: 10 }}>Created {relTime(a.createdAt)}{a.lastRun ? ` · last run ${relTime(a.lastRun)}` : ''}</div>
                </div>
              ))}
            </>
          )}

          {tab === 'new' && (
            <>
              <label className="fld">Name</label>
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Monday morning standup prep" />
              <div style={{ height: 14 }} />
              <label className="fld">Type</label>
              <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                {TRIGGERS.map((t) => (
                  <button key={t.id} className={`btn btn-sm ${type === t.id ? 'btn-primary' : ''}`} onClick={() => setType(t.id as Automation['type'])}>
                    <Icon name={t.icon} size={12} /> {t.label}
                  </button>
                ))}
              </div>
              <div style={{ height: 14 }} />
              <label className="fld">Trigger — describe when it fires</label>
              <input className="input" value={trigger} onChange={(e) => setTrigger(e.target.value)} placeholder={TRIGGERS.find((t) => t.id === type)?.ph} />
              <div style={{ height: 14 }} />
              <label className="fld">Script (optional — DarkSight Script)</label>
              <textarea className="input mono" style={{ minHeight: 130 }} value={script} onChange={(e) => setScript(e.target.value)} placeholder={EXAMPLE_SCRIPT} />
              <button className="btn btn-primary" style={{ marginTop: 16 }} onClick={add}><Icon name="zap" size={13} /> Arm automation</button>
            </>
          )}

          {tab === 'script' && (
            <>
              <div className="small muted" style={{ lineHeight: 1.9 }}>
                <b style={{ color: 'var(--acc-1)' }}>DarkSight Script</b> — a simple automation language (spec §18.10). Verbs: <code>open</code>, <code>say</code>, <code>notify</code>, <code>wait</code>, <code>close</code>, <code>capture</code>. Conditions support <code>time</code>, <code>day</code>, <code>app</code>, <code>battery</code>, <code>cpu</code>.
              </div>
              <pre className="mono" style={{ marginTop: 14, background: '#05050a', border: '1px solid rgba(0,212,255,0.25)', borderRadius: 12, padding: 16, fontSize: 12.5, lineHeight: 1.8, color: '#9fe8ff' }}>{EXAMPLE_SCRIPT}</pre>
              <div className="small muted" style={{ marginTop: 10 }}>Paste a script into any automation to control exactly how it runs.</div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export function KnowledgePanel({ user, onClose }: { user: User; onClose: () => void }) {
  const s = useDS();
  const [q, setQ] = useState('');
  const [t, setT] = useState('');
  const mine = s.knowledge.filter((k) => k.userId === user.id && (k.text + (k.tag || '')).toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="panel-layer" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="glass modal">
        <div className="row" style={{ marginBottom: 14 }}>
          <Icon name="brain" size={17} color="#00D4FF" />
          <b style={{ fontFamily: 'var(--font-display)', fontSize: 14, letterSpacing: '0.14em' }}>KNOWLEDGE BASE</b>
          <div className="grow" />
          <button className="btn btn-icon btn-ghost" onClick={onClose}><Icon name="x" size={15} /></button>
        </div>
        <div className="row" style={{ gap: 8 }}>
          <input className="input grow" placeholder="Search everything I remember…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="row" style={{ gap: 8, marginTop: 10 }}>
          <input className="input grow" placeholder="Teach me something: “I prefer dark mode in all apps”" value={t} onChange={(e) => setT(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && t.trim()) { s.addKnowledge(user.id, t.trim()); setT(''); } }} />
          <button className="btn btn-primary btn-sm" onClick={() => { if (t.trim()) { s.addKnowledge(user.id, t.trim()); setT(''); } }}><Icon name="check" size={13} /></button>
        </div>
        <div style={{ marginTop: 14 }}>
          {mine.length === 0 && <div className="small muted">Nothing here yet — I learn from what you tell me to remember.</div>}
          {mine.map((k) => (
            <div key={k.id} className="row glass-sm" style={{ padding: '9px 13px', margin: '7px 0' }}>
              <Icon name="db" size={13} color="#FF2A6D" />
              <span className="small grow">{k.text}</span>
              <span className="small muted">{relTime(k.ts)}</span>
              <button className="btn btn-sm btn-ghost" onClick={() => s.removeKnowledge(k.id)}><Icon name="trash" size={12} /></button>
            </div>
          ))}
        </div>
        <div className="divider" />
        <div className="small muted">Document understanding: local files can be indexed with permission (Privacy → data retention applies).</div>
      </div>
    </div>
  );
}

export function GalleryPanel({ user, images, onClose, toast }: { user: User; images: GeneratedImage[]; onClose: () => void; toast: (k: 'ok' | 'err' | 'info', s: string) => void }) {
  const s = useDS();
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [style, setStyle] = useState('Photorealistic');

  const gen = async () => {
    if (!prompt.trim()) return;
    setBusy(true);
    try {
      const { generateImage } = await import('@/lib/ai');
      const res = await generateImage(prompt.trim(), style);
      s.addImage({ id: `img-${Date.now()}`, userId: user.id, prompt: prompt.trim(), src: res.src, ts: Date.now(), style });
      s.track(user.id, 'Image Generation', 'image');
      toast(res.offline ? 'info' : 'ok', res.offline ? 'Generated with the offline procedural engine (cloud unavailable).' : 'Image generated.');
      setPrompt('');
    } finally { setBusy(false); }
  };

  return (
    <div className="panel-layer" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="glass modal modal-lg" style={{ padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <div className="row" style={{ padding: '15px 20px', borderBottom: '1px solid var(--glass-brd)' }}>
          <Icon name="image" size={17} color="#FFD700" />
          <b style={{ fontFamily: 'var(--font-display)', fontSize: 14, letterSpacing: '0.14em' }}>DARKSIGHT GALLERY</b>
          <span className="small muted">DALL·E-3 / SDXL-class engine · metadata saved</span>
          <div className="grow" />
          <button className="btn btn-icon btn-ghost" onClick={onClose}><Icon name="x" size={15} /></button>
        </div>
        <div className="scroll" style={{ padding: 20, maxHeight: '72vh' }}>
          <div className="row" style={{ gap: 8 }}>
            <input className="input grow" placeholder="Generate [description] — e.g. a neon cyberpunk city in the rain" value={prompt}
              onChange={(e) => setPrompt(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') gen(); }} />
            <select className="input" style={{ width: 150 }} value={style} onChange={(e) => setStyle(e.target.value)}>
              {['Photorealistic', 'Anime', '3D', 'Vector', 'Painting'].map((x) => <option key={x}>{x}</option>)}
            </select>
            <button className="btn btn-primary" onClick={gen} disabled={busy}>{busy ? 'Generating…' : 'Generate'}</button>
          </div>
          <div className="small muted" style={{ marginTop: 8, marginBottom: 16 }}>
            Also supported: edit/inpaint, style transfer, 4× upscale, remove background. Free tier: 10 images/day.
          </div>
          <div className="gal-grid">
            {images.map((img) => (
              <div key={img.id} className="gal-item" onClick={() => window.open(img.src, '_blank')}>
                <img src={img.src} alt={img.prompt} />
                <div className="cap">{img.prompt}</div>
                <button className="btn btn-sm btn-danger" style={{ position: 'absolute', top: 6, right: 6, padding: '3px 7px' }}
                  onClick={(e) => { e.stopPropagation(); s.removeImage(img.id); }}><Icon name="trash" size={11} /></button>
              </div>
            ))}
            {images.length === 0 && <div className="small muted">Gallery is empty. Generate your first image above.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AboutModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="panel-layer" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="glass modal">
        <div className="row" style={{ marginBottom: 12 }}>
          <Icon name="info" size={17} color="#00D4FF" />
          <b style={{ fontFamily: 'var(--font-display)', fontSize: 14, letterSpacing: '0.14em' }}>ABOUT DARKSIGHT</b>
          <div className="grow" />
          <button className="btn btn-icon btn-ghost" onClick={onClose}><Icon name="x" size={15} /></button>
        </div>
        <div className="small muted" style={{ lineHeight: 2 }}>
          <b style={{ color: 'var(--text-1)' }}>DarkSight</b> · Codename <b style={{ color: 'var(--acc-1)' }}>DS-Ω (Omega)</b> · v1.0.0<br />
          Tier-1 Autonomous Digital Assistant<br />
          Operating mode: Omnipresent Background Agent + Active Interface<br />
          Design language: Neon Noir · 25-section system specification implemented<br />
          Local-first privacy · AES-256 class storage · zero-knowledge analytics<br /><br />
          Core directives:<br />
          1. User safety & privacy (absolute priority)<br />
          2. Command execution accuracy<br />
          3. System integrity protection<br />
          4. Proactive assistance<br />
          5. Continuous learning & adaptation
        </div>
        <div className="divider" />
        <div className="small muted">“I am DarkSight. Your digital consciousness, elevated.”</div>
      </div>
    </div>
  );
}
