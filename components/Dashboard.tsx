'use client';
// DarkSight — Launch Dashboard (spec §12.1): full-screen, central orb,
// orbiting widgets, bottom command bar, live wireframe background, hot corners.
import React, { useEffect, useRef, useState } from 'react';
import { OrbCanvas } from './Orb';
import { Icon } from './Icons';
import { OrbState, TaskItem, User } from '@/lib/types';
import { relTime } from '@/lib/engine';

// ---------- Live wireframe Earth / data-viz background ----------
function WireEarth() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current!;
    const ctx = cv.getContext('2d')!;
    let raf = 0; let t = 0;
    const resize = () => { cv.width = window.innerWidth; cv.height = window.innerHeight; };
    resize();
    window.addEventListener('resize', resize);
    const P = Math.PI;
    const draw = () => {
      t += 0.0035;
      const W = cv.width, H = cv.height;
      ctx.clearRect(0, 0, W, H);
      const cx = W / 2, cy = H * 0.46, R = Math.min(W, H) * 0.36;
      // data lattice behind
      ctx.strokeStyle = 'rgba(0,212,255,0.05)';
      for (let x = 0; x < W; x += 90) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y < H; y += 90) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
      // wireframe sphere
      const rotY = t, tilt = 0.35;
      const proj = (lat: number, lon: number) => {
        const x = Math.cos(lat) * Math.sin(lon + rotY);
        const y = Math.sin(lat);
        const z = Math.cos(lat) * Math.cos(lon + rotY);
        const y2 = y * Math.cos(tilt) - z * Math.sin(tilt);
        const z2 = y * Math.sin(tilt) + z * Math.cos(tilt);
        return { x: cx + x * R, y: cy - y2 * R, z: z2 };
      };
      ctx.lineWidth = 1;
      for (let lat = -80; lat <= 80; lat += 20) {
        ctx.beginPath();
        for (let lon = 0; lon <= 360; lon += 4) {
          const p = proj((lat * P) / 180, (lon * P) / 180);
          if (p.z > 0) { ctx.strokeStyle = 'rgba(0,212,255,0.20)'; } else { ctx.strokeStyle = 'rgba(0,212,255,0.05)'; }
          if (lon === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
        }
        ctx.stroke();
      }
      for (let lon = 0; lon < 360; lon += 20) {
        ctx.beginPath();
        for (let lat = -90; lat <= 90; lat += 4) {
          const p = proj((lat * P) / 180, (lon * P) / 180);
          if (lon === 0 && lat === -90) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
        }
        ctx.strokeStyle = lon % 60 === 0 ? 'rgba(255,42,109,0.16)' : 'rgba(0,212,255,0.12)';
        ctx.stroke();
      }
      // nodes
      for (let i = 0; i < 26; i++) {
        const lat = Math.sin(i * 12.9898) * 75;
        const lon = (i * 137.5 + t * 40) % 360;
        const p = proj((lat * P) / 180, (lon * P) / 180);
        if (p.z > 0.1) {
          ctx.fillStyle = 'rgba(0,240,255,0.8)';
          ctx.beginPath(); ctx.arc(p.x, p.y, 1.8, 0, P * 2); ctx.fill();
        }
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); };
  }, []);
  return <canvas ref={ref} style={{ position: 'fixed', inset: 0, zIndex: 0, opacity: 0.8 }} />;
}

const APP_ICONS: Record<string, string> = {
  Spotify: 'music', Chrome: 'globe', 'VS Code': 'code', Photoshop: 'image', Steam: 'box',
  Discord: 'chat', Slack: 'chat', Calculator: 'cpu', Word: 'file', Excel: 'chart', Paint: 'image',
  Notepad: 'file', Terminal: 'terminal', 'File Explorer': 'folder', Mail: 'mail', Calendar: 'calendar',
  Zoom: 'phone2', Jira: 'target', Notes: 'file', Settings: 'gear', Camera: 'camera',
};
const APP_HUES: Record<string, number> = { Spotify: 130, Chrome: 210, 'VS Code': 195, Photoshop: 30, Steam: 220, Discord: 235, Slack: 45, Calculator: 160, Word: 215, Excel: 140, Paint: 350, Notepad: 50, Terminal: 0, 'File Explorer': 45, Mail: 10, Calendar: 260, Zoom: 190, Jira: 220, Notes: 55, Settings: 200, Camera: 300 };

export function AppLauncher({ onLaunch }: { onLaunch: (app: string) => void }) {
  const apps = Object.keys(APP_ICONS);
  return (
    <div className="glass glow-cyan" style={{ padding: 20 }}>
      <div className="small muted" style={{ letterSpacing: '0.16em', marginBottom: 12, fontFamily: 'var(--font-display)' }}>APP LAUNCHER</div>
      <div className="launcher-grid">
        {apps.map((a) => (
          <div key={a} className="launcher-app" onClick={() => onLaunch(a)}>
            <div className="ic" style={{
              width: 42, height: 42, borderRadius: 12, display: 'grid', placeItems: 'center',
              background: `linear-gradient(135deg, hsla(${APP_HUES[a] || 200},80%,55%,0.25), hsla(${APP_HUES[a] || 200},80%,45%,0.08))`,
              border: `1px solid hsla(${APP_HUES[a] || 200},80%,60%,0.35)`,
            }}>
              <Icon name={APP_ICONS[a]} size={20} color={`hsl(${APP_HUES[a] || 200},85%,68%)`} />
            </div>
            <div className="nm">{a}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------- Widgets ----------
function ClockWidget() {
  const [now, setNow] = useState(new Date());
  useEffect(() => { const i = setInterval(() => setNow(new Date()), 1000); return () => clearInterval(i); }, []);
  return (
    <div className="widget glass">
      <div className="w-head"><Icon name="clock" size={11} /> TIME</div>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, color: 'var(--acc-1)' }}>
        {now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
      </div>
      <div className="muted small">{now.toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' })}</div>
    </div>
  );
}

function WeatherWidget({ city }: { city: string }) {
  const d = new Date();
  const set = [
    { cond: 'Partly cloudy', temp: 27, icon: 'sun' },
    { cond: 'Clear skies', temp: 29, icon: 'sun' },
    { cond: 'Light drizzle', temp: 24, icon: 'cloud' },
    { cond: 'Thunderstorms after 6 PM', temp: 25, icon: 'cloud' },
  ][(d.getDate() + d.getMonth() * 2) % 4];
  return (
    <div className="widget glass">
      <div className="w-head"><Icon name="sun" size={11} /> WEATHER · {city}</div>
      <div className="row" style={{ gap: 10 }}>
        <Icon name={set.icon} size={22} color="#FFD700" />
        <div>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: 18 }}>{set.temp}°C</div>
          <div className="muted small">{set.cond}</div>
        </div>
      </div>
    </div>
  );
}

function TasksWidget({ tasks, onToggle }: { tasks: TaskItem[]; onToggle: (id: string) => void }) {
  return (
    <div className="widget glass" style={{ minWidth: 210 }}>
      <div className="w-head"><Icon name="list" size={11} /> TASKS</div>
      {tasks.length === 0 && <div className="muted small">No open tasks. Ask me to add one.</div>}
      {tasks.slice(0, 4).map((t) => (
        <div key={t.id} className="row small" style={{ gap: 8, marginBottom: 6, cursor: 'pointer' }} onClick={() => onToggle(t.id)}>
          <span className={`chk-box ${t.done ? 'done' : ''}`} style={{
            width: 13, height: 13, borderRadius: 4, border: '1px solid rgba(0,212,255,0.5)',
            background: t.done ? 'rgba(0,255,136,0.25)' : 'transparent', display: 'grid', placeItems: 'center',
          }}>{t.done && <Icon name="check" size={9} color="#00FF88" />}</span>
          <span style={{ textDecoration: t.done ? 'line-through' : 'none', color: t.done ? 'var(--text-2)' : 'var(--text-1)' }}>{t.text}</span>
        </div>
      ))}
    </div>
  );
}

function SysStatusWidget() {
  const [load, setLoad] = useState({ cpu: 8, ram: 34, net: 12 });
  useEffect(() => {
    const i = setInterval(() => setLoad((l) => ({
      cpu: Math.max(2, Math.min(90, l.cpu + (Math.random() - 0.5) * 14)),
      ram: Math.max(18, Math.min(85, l.ram + (Math.random() - 0.5) * 8)),
      net: Math.max(1, Math.min(99, l.net + (Math.random() - 0.5) * 24)),
    })), 1800);
    return () => clearInterval(i);
  }, []);
  return (
    <div className="widget glass" style={{ minWidth: 190 }}>
      <div className="w-head"><Icon name="cpu" size={11} /> SYSTEM STATUS</div>
      {[['CPU', load.cpu], ['RAM', load.ram], ['NET', load.net]].map(([k, v]) => (
        <div key={k as string} className="row" style={{ gap: 8, marginBottom: 6 }}>
          <span className="small muted" style={{ width: 30 }}>{k}</span>
          <div className="progress grow"><i style={{ width: `${v}%` }} /></div>
          <span className="small mono" style={{ width: 34, textAlign: 'right' }}>{Math.round(v as number)}%</span>
        </div>
      ))}
    </div>
  );
}

export function Dashboard(props: {
  user: User;
  tasks: TaskItem[];
  onToggleTask: (id: string) => void;
  orbState: OrbState;
  thinking: boolean;
  onCommand: (text: string) => void;
  onMic: () => void;
  onLaunch: (app: string) => void;
  onHotCorner: (corner: 'tl' | 'tr' | 'bl' | 'br') => void;
  recentCommand?: string | null;
}) {
  const [cmd, setCmd] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (props.recentCommand !== null) inputRef.current?.focus(); }, [props.recentCommand]);

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!cmd.trim()) return;
    props.onCommand(cmd.trim());
    setCmd('');
  };

  return (
    <>
      <WireEarth />
      <div className="grid-overlay" />

      {/* Central orb + orbiting widgets */}
      <div style={{ position: 'relative', zIndex: 1, height: 'calc(100% - 120px)', display: 'grid', placeItems: 'center' }}>
        <div style={{ position: 'relative', width: 620, height: 480 }}>
          {/* orbit rings */}
          <div className="orbit-host">
            <div className="orbit-spin" style={{ position: 'absolute', width: 460, height: 460, left: -230, top: -230, borderRadius: '50%', border: '1px dashed rgba(0,212,255,0.14)' }} />
            <div className="orbit-spin-r" style={{ position: 'absolute', width: 600, height: 600, left: -300, top: -300, borderRadius: '50%', border: '1px dashed rgba(255,42,109,0.1)' }} />
            <div className="orbit-spin" style={{ position: 'absolute' }}>
              <div className="orbit-item orbit-counter" style={{ left: 0, top: -230 }}><ClockWidget /></div>
              <div className="orbit-item orbit-counter" style={{ left: 230, top: 0 }}><WeatherWidget city="Mumbai" /></div>
            </div>
            <div className="orbit-spin-r" style={{ position: 'absolute' }}>
              <div className="orbit-item orbit-counter-r" style={{ left: -300, top: 0 }}><TasksWidget tasks={props.tasks} onToggle={props.onToggleTask} /></div>
              <div className="orbit-item orbit-counter-r" style={{ left: 0, top: 300 }}><SysStatusWidget /></div>
            </div>
          </div>
          {/* center orb */}
          <div style={{ position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', textAlign: 'center' }}>
            <div style={{ filter: 'drop-shadow(0 0 60px rgba(0,212,255,0.35))' }}>
              <OrbCanvas size={256} state={props.orbState} intensity={1.25} />
            </div>
            <div style={{ marginTop: 16, fontFamily: 'var(--font-display)', letterSpacing: '0.3em', fontSize: 11, color: 'var(--text-2)' }}>
              {props.thinking ? 'PROCESSING' : props.orbState.toUpperCase()}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom command bar */}
      <div style={{ position: 'fixed', bottom: 58, left: 0, right: 0, zIndex: 5, display: 'grid', placeItems: 'center' }}>
        <form className="cmd-bar glass glow-cyan" onSubmit={submit}>
          <Icon name="spark" size={17} color="#00D4FF" />
          <input ref={inputRef} value={cmd} onChange={(e) => setCmd(e.target.value)}
            placeholder="Type or say a command...  ( “Open Spotify”, “Calculate 15% of 430”, “Remember that I prefer dark mode” )" />
          <button type="button" className="btn btn-icon btn-ghost" title="Voice input" onClick={props.onMic}>
            <Icon name="mic" size={16} color="#00D4FF" />
          </button>
        </form>
        <div className="small muted" style={{ marginTop: 9, fontSize: 10.5, letterSpacing: '0.1em' }}>
          CTRL+SHIFT+SPACE COMMAND PALETTE · LONG-PRESS ORB FOR MOD MENU
        </div>
      </div>

      {/* Hot corners (spec §12.1) */}
      {([
        { k: 'tl', style: { top: 0, left: 0 }, dot: { top: 12, left: 12 }, tip: 'Quick settings', tipPos: { top: 12, left: 54 } },
        { k: 'tr', style: { top: 0, right: 0 }, dot: { top: 12, right: 12 }, tip: 'Notifications', tipPos: { top: 12, right: 54 } },
        { k: 'bl', style: { bottom: 0, left: 0 }, dot: { bottom: 52, left: 12 }, tip: 'App launcher', tipPos: { bottom: 56, left: 54 } },
        { k: 'br', style: { bottom: 0, right: 0 }, dot: { bottom: 52, right: 12 }, tip: 'Voice activation', tipPos: { bottom: 56, right: 54 } },
      ] as const).map((c) => (
        <div key={c.k} className="hot-corner" style={c.style} onClick={() => props.onHotCorner(c.k)} title={c.tip}>
          <div className="corner-dot" style={c.dot} />
          <div className="corner-tip" style={c.tipPos}>{c.tip}</div>
        </div>
      ))}
    </>
  );
}
