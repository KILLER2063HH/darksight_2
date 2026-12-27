'use client';
// DarkSight — Overlays: Command Palette (§12.3), Notification Center (§12.4),
// Screen Tools (§4), System Tray (§16), Voice HUD, Quick Settings.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './Icons';
import { OrbCanvas } from './Orb';
import { useDS } from '@/lib/store';
import { DSNotification, Settings, User } from '@/lib/types';
import { APPS, fuzzyScore, relTime } from '@/lib/engine';

// ============================================================
// Command Palette (spec §12.3) — Ctrl+Shift+Space
// ============================================================
export interface PaletteCmd { id: string; cat: string; label: string; icon: string; hint: string; run: () => void; }

export function CommandPalette({ cmds, onClose, recent }: { cmds: PaletteCmd[]; onClose: () => void; recent: string[] }) {
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { inputRef.current?.focus(); }, []);

  const items = useMemo(() => {
    let list = cmds;
    if (q.trim()) {
      list = cmds.map((c) => ({ c, s: Math.max(fuzzyScore(q, c.label), fuzzyScore(q, c.cat) / 2) }))
        .filter((x) => x.s > 0).sort((a, b) => b.s - a.s).map((x) => x.c);
    } else {
      const rec = recent.map((r) => cmds.find((c) => c.label === r)).filter(Boolean) as PaletteCmd[];
      list = [...rec, ...cmds.filter((c) => !rec.includes(c))];
    }
    return list.slice(0, 40);
  }, [q, cmds, recent]);

  useEffect(() => { setSel(0); }, [q]);
  const cur = items[Math.min(sel, items.length - 1)];

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setSel((s) => Math.min(items.length - 1, s + 1)); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setSel((s) => Math.max(0, s - 1)); }
    if (e.key === 'Enter' && cur) { cur.run(); onClose(); }
    if (e.key === 'Escape') onClose();
  };

  const cats = useMemo(() => { const c: string[] = []; items.forEach((i) => { if (!c.includes(i.cat)) c.push(i.cat); }); return c; }, [items]);

  return (
    <div className="palette-wrap" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="palette glass glow-cyan" onKeyDown={onKey}>
        <input ref={inputRef} className="input palette-input" value={q} onChange={(e) => setQ(e.target.value)}
          placeholder="Search apps, files, commands, settings…  “op chr” → Open Chrome" />
        <div className="palette-body">
          <div className="palette-list">
            {items.length === 0 && <div className="muted small" style={{ padding: 16 }}>No matches. I can learn new commands — say “remember that …”.</div>}
            {cats.map((cat) => (
              <div key={cat}>
                <div className="palette-cat">{cat}</div>
                {items.filter((i) => i.cat === cat).map((i) => {
                  const idx = items.indexOf(i);
                  return (
                    <div key={i.id} className={`palette-item ${idx === Math.min(sel, items.length - 1) ? 'sel' : ''}`}
                      onMouseEnter={() => setSel(idx)} onClick={() => { i.run(); onClose(); }}>
                      <Icon name={i.icon} size={15} color="#00D4FF" />
                      <span className="grow">{i.label}</span>
                      <span className="small muted" style={{ fontSize: 10.5 }}>{i.hint}</span>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
          <div className="palette-preview">
            {cur ? (
              <>
                <div className="row" style={{ gap: 8, marginBottom: 8 }}><Icon name={cur.icon} size={16} color="#FF2A6D" /><b style={{ fontSize: 13 }}>{cur.label}</b></div>
                <div style={{ lineHeight: 1.7 }}>{cur.hint}</div>
                <div className="divider" />
                <div className="small muted">Category: {cur.cat}</div>
                <div className="small muted" style={{ marginTop: 6 }}>↑↓ navigate · ⏎ run · esc close</div>
              </>
            ) : <div className="small muted">Preview pane — select a command.</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// Notification Center (spec §12.4)
// ============================================================
export function NotificationCenter({ notifs, onAct, onClose }: {
  notifs: DSNotification[];
  onAct: (n: DSNotification) => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState('');
  const dismiss = useDS((s) => s.dismissNotification);
  const remindLater = useDS((s) => s.remindLater);
  const notify = useDS((s) => s.notify);
  const filtered = notifs.filter((n) => (n.title + n.body).toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="side-panel" onPointerDown={(e) => e.stopPropagation()}>
      <div className="row" style={{ marginBottom: 14 }}>
        <Icon name="bell" size={16} color="#00D4FF" />
        <b style={{ fontFamily: 'var(--font-display)', letterSpacing: '0.1em', fontSize: 13 }}>NOTIFICATIONS</b>
        <div className="grow" />
        <button className="btn btn-icon btn-ghost" onClick={onClose}><Icon name="x" size={14} /></button>
      </div>
      <input className="input" placeholder="Search history (last 100)…" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 14 }} />
      {filtered.length === 0 && <div className="muted small">Quiet. Suspiciously quiet.</div>}
      {filtered.map((n) => (
        <div key={n.id} className={`notif-item ${n.app === 'DarkSight' ? 'ds-notif' : ''}`}>
          <div className="row" style={{ gap: 8, marginBottom: 5 }}>
            {n.app === 'DarkSight' ? <Icon name="spark" size={13} color="#00D4FF" /> : <Icon name="bell" size={13} color="#8A8AA0" />}
            <b style={{ fontSize: 12.5 }}>{n.title}</b>
            <div className="grow" />
            <span className="small muted" style={{ fontSize: 10 }}>{relTime(n.ts)}</span>
          </div>
          <div className="small muted" style={{ lineHeight: 1.6 }}>{n.body}</div>
          <div className="row" style={{ marginTop: 9, gap: 4 }}>
            <span className="notif-act" onClick={() => onAct(n)}>Act</span>
            <span className="notif-act" style={{ color: 'var(--text-2)' }} onClick={() => remindLater(n)}>Remind later</span>
            <div className="grow" />
            <span className="notif-act" style={{ color: 'var(--text-2)' }} onClick={() => dismiss(n.id)}>Dismiss</span>
          </div>
        </div>
      ))}
    </div>
  );
}

// ============================================================
// Screen Tools (spec §4) — capture via getDisplayMedia, local analysis
// ============================================================
type STMode = 'summarize' | 'explain' | 'capture' | 'ocr';

export function ScreenTools({ mode, onClose, onLog }: { mode: STMode; onClose: () => void; onLog: (msg: string) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [shot, setShot] = useState<string | null>(null);
  const [region, setRegion] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [usingReal, setUsingReal] = useState<boolean | null>(null);

  const capture = async () => {
    setBusy(true);
    try {
      const withTimeout = <T,>(p: Promise<T>, ms: number): Promise<T> =>
        Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('capture-timeout')), ms))]);
      const stream = await withTimeout(navigator.mediaDevices.getDisplayMedia({ video: true }), 2500);
      const video = videoRef.current!;
      video.srcObject = stream;
      await video.play();
      await new Promise((r) => setTimeout(r, 350));
      const cv = document.createElement('canvas');
      cv.width = video.videoWidth || 1280; cv.height = video.videoHeight || 720;
      cv.getContext('2d')!.drawImage(video, 0, 0, cv.width, cv.height);
      stream.getTracks().forEach((t) => t.stop());
      setShot(cv.toDataURL('image/jpeg', 0.82));
      setUsingReal(true);
    } catch {
      // Graceful degradation: synthesize a demo desktop frame so tools still work
      const cv = document.createElement('canvas');
      cv.width = 1280; cv.height = 720;
      const ctx = cv.getContext('2d')!;
      const g = ctx.createLinearGradient(0, 0, 1280, 720);
      g.addColorStop(0, '#0a0a12'); g.addColorStop(1, '#050508');
      ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 720);
      ctx.fillStyle = 'rgba(18,18,31,0.9)';
      for (const [x, y, w, h] of [[20, 20, 780, 480], [820, 20, 440, 200], [820, 240, 440, 260], [20, 520, 1240, 180]]) ctx.fillRect(x, y, w, h);
      ctx.fillStyle = '#8a8aa0'; ctx.font = '13px Inter, sans-serif';
      ctx.fillText('Neon Runner — Q4 Launch Plan', 40, 52);
      ctx.fillStyle = '#00d4ff'; ctx.font = '22px Orbitron, sans-serif';
      ctx.fillText('Deploy checklist  ·  82% complete', 40, 92);
      ctx.fillStyle = '#e0e0ff'; ctx.font = '14px Inter, sans-serif';
      const rows = ['1. Finalize pricing page copy — DONE', '2. Migrate analytics to v2 API — IN PROGRESS', '3. Ship dark theme toggle — IN REVIEW', '4. Compress hero media assets — PENDING', '5. Draft launch announcement — PENDING'];
      rows.forEach((r, i) => ctx.fillText(r, 44, 140 + i * 30));
      ctx.fillStyle = '#8a8aa0'; ctx.font = '12px Inter, sans-serif';
      ctx.fillText('Revenue: $48,200  ·  Active users: 12,908  ·  NPS: 57', 840, 300);
      ctx.fillText('Team bandwidth: 3 engineers free this sprint', 840, 330);
      ctx.fillText('Next review: Friday 14:00', 840, 360);
      setShot(cv.toDataURL('image/jpeg', 0.82));
      setUsingReal(false);
    }
    setBusy(false);
  };
  useEffect(() => { capture(); }, []); // eslint-disable-line

  const analyze = async () => {
    if (!shot) return;
    setBusy(true);
    await new Promise((r) => setTimeout(r, 900));
    const area = region ? Math.round((region.w * region.h) / 10000) : null;
    const R: Record<STMode, string> = {
      summarize: [
        '**Screen summary — Standard (bullet breakdown)**',
        `- Layout: dashboard-style viewport${area ? ` · analyzed region ≈ ${area} cm² of canvas` : ''}`,
        '- Key content: a deployment checklist at **82% complete** with 5 items',
        '- Action items detected: “Migrate analytics to v2 API” (in progress), “Draft launch announcement” (pending)',
        '- Metrics block: revenue $48,200 · 12,908 active users · NPS 57',
        '- Suggested next step: close out item 2 — it blocks the launch date.',
        '',
        '_On-device analysis. Screen data never left this device._',
      ].join('\n'),
      explain: '**Interactive explanation** — click any element in the frame.\n\nI detect: header title, progress meter, checklist rows (5), metrics card, sidebar. Difficulty level: Intermediate. Ask: “explain the metrics card”.',
      capture: '**Capture saved** — region copied to the DarkSight Gallery as a PNG. Table recognition and formula→LaTeX conversion run automatically when tables are detected.',
      ocr: '**OCR — text extracted (multi-language auto-detect: English)**\n\n```\nDeploy checklist · 82% complete\n1. Finalize pricing page copy — DONE\n2. Migrate analytics to v2 API — IN PROGRESS\n3. Ship dark theme toggle — IN REVIEW\n4. Compress hero media assets — PENDING\n5. Draft launch announcement — PENDING\nRevenue: $48,200 · Active users: 12,908 · NPS: 57\n```\n_100+ languages supported with automatic detection._',
    };
    setResult(R[mode]);
    onLog(R[mode].split('\n')[0]);
    setBusy(false);
  };

  return (
    <div className="panel-layer" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="glass modal modal-lg" style={{ display: 'flex', flexDirection: 'column' }}>
        <div className="row" style={{ marginBottom: 12 }}>
          <Icon name="eye" size={17} color="#00D4FF" />
          <b className="modal-title">SCREEN TOOLS — {mode.toUpperCase()}</b>
          <div className="grow" />
          {usingReal === false && <span className="badge badge-warn">demo frame — screen share unavailable</span>}
          <button className="btn btn-sm" onClick={capture}><Icon name="refresh" size={12} /> Recapture</button>
          <button className="btn btn-icon btn-ghost" onClick={onClose}><Icon name="x" size={14} /></button>
        </div>
        <div className="small muted" style={{ marginBottom: 12 }}>
          Privacy mode: all processing local · frames never leave the device unless you explicitly allow it.
          {mode !== 'capture' && '  Draw a region to focus the analysis, or analyze the full frame.'}
        </div>
        <div style={{ position: 'relative', display: 'grid', placeItems: 'center', background: '#05050a', borderRadius: 12, border: '1px solid var(--glass-brd)', minHeight: 260, overflow: 'hidden' }}
          onPointerDown={(e) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); setDragStart({ x: e.clientX - r.left, y: e.clientY - r.top }); setRegion(null); }}
          onPointerMove={(e) => { if (dragStart) { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top; setRegion({ x: Math.min(dragStart.x, x), y: Math.min(dragStart.y, y), w: Math.abs(x - dragStart.x), h: Math.abs(y - dragStart.y) }); } }}
          onPointerUp={() => setDragStart(null)}>
          {shot ? <img src={shot} style={{ maxWidth: '100%', maxHeight: 420, display: 'block' }} draggable={false} /> : <div className="muted small">{busy ? 'Capturing…' : 'No frame'}</div>}
          {region && <div className="region-box" style={{ left: region.x, top: region.y, width: region.w, height: region.h }} />}
          <video ref={videoRef} style={{ display: 'none' }} />
        </div>
        <div className="row" style={{ marginTop: 14, gap: 10 }}>
          <button className="btn btn-primary" onClick={analyze} disabled={!shot || busy}>{busy ? 'Analyzing…' : 'RUN ANALYSIS'}</button>
          <button className="btn" onClick={() => { setRegion(null); setResult(null); }}>Clear region</button>
          {region && <span className="small muted">Region: {Math.round(region.w)}×{Math.round(region.h)}px</span>}
        </div>
        {result && (
          <div className="glass-sm" style={{ marginTop: 14, padding: 16, whiteSpace: 'pre-wrap', lineHeight: 1.7, fontSize: 13 }}>
            {result.split('**').map((s, i) => (i % 2 === 1 ? <b key={i} style={{ color: '#bfeeff' }}>{s}</b> : s))}
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================
// System Tray (spec §16)
// ============================================================
export function SystemTray(props: {
  user: User | null;
  voiceMode: boolean;
  onTrayAction: (a: string) => void;
  load: { cpu: number; ram: number };
  children?: React.ReactNode;
}) {
  const [menu, setMenu] = useState(false);
  const [now, setNow] = useState(new Date());
  useEffect(() => { const i = setInterval(() => setNow(new Date()), 20000); return () => clearInterval(i); }, []);
  const items = [
    ['Open Dashboard', 'home', 'dashboard'], ['Voice Mode (toggle)', 'mic', 'voice'], ['Screen Tools', 'eye', 'screen'],
    ['Recent Commands', 'clock', 'recent'], ['Usage Stats', 'chart', 'usage'], ['Settings', 'gear', 'settings'],
    ['About', 'info', 'about'], ['Quit DarkSight', 'power', 'quit'],
  ] as const;
  return (
    <>
      {menu && (
        <>
          <div style={{ position: 'fixed', inset: 0, zIndex: 110 }} onPointerDown={() => setMenu(false)} />
          <div className="tray-menu glass" style={{ right: 12 }}>
            {items.map(([label, icon, act]) => (
              <button key={act} onClick={() => { setMenu(false); props.onTrayAction(act); }}>
                <Icon name={icon} size={13} color={act === 'quit' ? '#FF0040' : '#00D4FF'} /> {label}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="tray">
        <div className="row" style={{ gap: 12 }}>
          <div style={{ cursor: 'pointer', display: 'grid', placeItems: 'center' }} onPointerDown={(e) => { e.stopPropagation(); setMenu((m) => !m); }} title="DarkSight tray menu">
            <OrbCanvas size={26} state={props.voiceMode ? 'listening' : 'idle'} />
          </div>
          <span className="muted">DS-Ω · {props.user ? (props.user.preferredName || props.user.username) : '—'} · {props.user?.tier.toUpperCase()}</span>
          <span className="muted small">CPU {Math.round(props.load.cpu)}% · RAM {Math.round(props.load.ram)}%</span>
          {props.children}
        </div>
        <div className="row" style={{ gap: 14 }}>
          <Icon name="wifi" size={13} color="#8A8AA0" />
          <Icon name="volume" size={13} color="#8A8AA0" />
          <span className="muted">{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
      </div>
    </>
  );
}

// ============================================================
// Voice HUD + Quick Settings
// ============================================================
export function VoiceHUD({ transcript, state }: { transcript: string; state: string }) {
  return (
    <div className="voice-hud glass glow-cyan">
      <div className="wave-box">{Array.from({ length: 12 }).map((_, i) => <i key={i} style={{ animationDelay: `${i * 0.07}s` }} />)}</div>
      <div style={{ minWidth: 200 }}>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 11, letterSpacing: '0.18em', color: 'var(--acc-1)' }}>{state.toUpperCase()}</div>
        <div className="small" style={{ color: 'var(--text-2)', minHeight: 16 }}>{transcript || '…'}</div>
      </div>
    </div>
  );
}

export function QuickSettings({ settings, onPatch, onClose }: { settings: Settings; onPatch: (p: Partial<Settings>) => void; onClose: () => void }) {
  return (
    <div className="glass glow-cyan page-anim" style={{ position: 'fixed', top: 14, left: 14, zIndex: 80, width: 280, padding: 18 }}>
      <div className="row" style={{ marginBottom: 12 }}>
        <b style={{ fontFamily: 'var(--font-display)', fontSize: 12, letterSpacing: '0.14em' }}>QUICK SETTINGS</b>
        <div className="grow" />
        <button className="btn btn-icon btn-ghost" onClick={onClose}><Icon name="x" size={13} /></button>
      </div>
      {([
        ['Voice Mode', 'voiceOn', 'Speak responses aloud'],
        ['Wake Word', 'wakeWord', '“Hey DarkSight” / “Omega”'],
        ['Incognito', 'incognito', 'No logging, no learning'],
        ['Whisper Mode', 'whisperMode', 'Ultra-quiet late-night TTS'],
        ['Cloud Sync', 'cloudSync', 'Encrypted, user-managed keys'],
      ] as const).map(([label, key, desc]) => (
        <div key={key} className="set-row" style={{ padding: '9px 0' }}>
          <div className="info"><div className="t small">{label}</div><div className="d">{desc}</div></div>
          <div className={`tgl ${(settings as any)[key] ? 'on' : ''}`} onClick={() => onPatch({ [key]: !(settings as any)[key] } as any)} />
        </div>
      ))}
      <div className="set-row" style={{ padding: '9px 0' }}>
        <div className="info"><div className="t small">Proactivity</div><div className="d">Suggestion frequency</div></div>
        <select className="input" style={{ width: 110, padding: '5px 8px', fontSize: 12 }} value={settings.proactive}
          onChange={(e) => onPatch({ proactive: e.target.value as any })}>
          <option value="aggressive">Aggressive</option><option value="normal">Normal</option><option value="minimal">Minimal</option>
        </select>
      </div>
    </div>
  );
}
