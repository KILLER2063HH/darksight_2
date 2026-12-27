'use client';
// DarkSight — Floating Orb (spec §3).
// Liquid mercury-glass hybrid with internal neural-network particle animation.
// States: dormant / idle / listening / processing / speaking / alert / success / error.
import React, { useEffect, useRef, useCallback } from 'react';
import { OrbState } from '@/lib/types';
import { Icon } from './Icons';

interface P { x: number; y: number; vx: number; vy: number; sz: number; layer: number; }

const COLORS: Record<OrbState, { a: string; b: string; rgb: [number, number, number] }> = {
  dormant:   { a: '#0A0A0F', b: '#00D4FF', rgb: [0, 212, 255] },
  idle:      { a: '#0A0A0F', b: '#00D4FF', rgb: [0, 212, 255] },
  listening: { a: '#1A1408', b: '#FFD700', rgb: [255, 215, 0] },
  processing:{ a: '#180510', b: '#FF2A6D', rgb: [255, 42, 109] },
  speaking:  { a: '#041018', b: '#00F0FF', rgb: [0, 240, 255] },
  alert:     { a: '#1A1204', b: '#FF9500', rgb: [255, 149, 0] },
  success:   { a: '#04180C', b: '#00FF88', rgb: [0, 255, 136] },
  error:     { a: '#180004', b: '#FF0040', rgb: [255, 0, 64] },
};

interface CanvasProps {
  size: number;
  state: OrbState;
  intensity?: number; // settings.animIntensity 0–2
  audioLevel?: number; // 0..1 mic amplitude
  className?: string;
}

export function OrbCanvas({ size, state, intensity = 1, audioLevel = 0, className }: CanvasProps) {
  const ref = useRef<HTMLCanvasElement>(null);
  const raf = useRef(0);
  const stateRef = useRef(state);
  stateRef.current = state;
  const audioRef = useRef(audioLevel);
  audioRef.current = audioLevel;
  const intenRef = useRef(intensity);
  intenRef.current = intensity;

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    ctx.scale(dpr, dpr);

    const R = size / 2;
    const n = Math.max(180, Math.min(1500, Math.round(size * size / 14)));
    const parts: P[] = [];
    const spawn = (p?: P): P => {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * R * 0.62;
      return {
        x: R + Math.cos(a) * r, y: R + Math.sin(a) * r,
        vx: 0, vy: 0, sz: 0.7 + Math.random() * 1.4,
        layer: Math.random() < 0.3 ? 1 : 0,
      };
    };
    for (let i = 0; i < n; i++) parts.push(spawn());

    let t = 0;
    let stateStart = 0;
    let prevState = '';
    const render = () => {
      const st = stateRef.current;
      if (st !== prevState) { prevState = st; stateStart = t; }
      const it = intenRef.current;
      const audio = audioRef.current;
      const [rr, gg, bb] = COLORS[st].rgb;
      const C = COLORS[st];
      t += 0.016;

      ctx.clearRect(0, 0, size, size);
      ctx.globalCompositeOperation = 'lighter';

      // ---- state-driven physics parameters ----
      let pull = 0.015, jitter = 0.05, spin = 0.004, breathe = 0, ripple = 0, implode = 0, burst = 0;
      if (st === 'dormant') { pull = 0.02; jitter = 0.012; spin = 0.002; breathe = Math.max(0, Math.sin((t % 4) * (Math.PI * 2 / 4))) * 0.06; }
      if (st === 'idle') { pull = 0.016; jitter = 0.05; spin = 0.011; }
      if (st === 'listening') { pull = 0.008; jitter = 0.06; ripple = 0.9 + audio * 2.2; }
      if (st === 'processing') { pull = 0.03; jitter = 0.02; spin = 0.13; }
      if (st === 'speaking') { pull = 0.014; jitter = 0.035; spin = 0.006; breathe = Math.sin(t * 2.4) * 0.08; }
      if (st === 'alert') { pull = 0.02; jitter = 0.12; spin = 0.02; }
      if (st === 'success') { const k = Math.min(1, (t - stateStart) / 1.1); burst = (1 - k) * 1.6; pull = 0.02 + k * 0.006; jitter = 0.05; }
      if (st === 'error') { const k = Math.min(1, (t - stateStart) / 0.9); implode = (1 - k) * 0.5; pull = 0.05; jitter = 0.16; }

      // ---- update particles ----
      for (const p of parts) {
        // brownian
        p.vx += (Math.random() - 0.5) * jitter * it;
        p.vy += (Math.random() - 0.5) * jitter * it;
        // gravitational center
        const dx = R - p.x, dy = R - p.y;
        const dist = Math.sqrt(dx * dx + dy * dy) || 1;
        p.vx += (dx / dist) * pull * it * (p.layer ? 1.25 : 1);
        p.vy += (dy / dist) * pull * it * (p.layer ? 1.25 : 1);
        // orbital spin (tangential)
        p.vx += (-dy / dist) * spin * it * 2.4;
        p.vy += (dx / dist) * spin * it * 2.4;
        // listening — ripple outward, waveform-modulated
        if (ripple > 0) {
          const wave = Math.sin(t * 7 - dist / 9) * (0.35 + audio * 1.5);
          p.vx += (dx / dist) * -wave * ripple * 0.9;
          p.vy += (dy / dist) * -wave * ripple * 0.9;
        }
        // processing — hyper-speed tunnel
        if (st === 'processing') {
          const tunnel = Math.sin(dist / 7 - t * 9) * 0.55;
          p.vx += (dx / dist) * tunnel * 1.7;
          p.vy += (dy / dist) * tunnel * 1.7;
        }
        // success burst / error implosion
        if (burst > 0) { p.vx += (p.x - R) / dist * burst * 1.8; p.vy += (p.y - R) / dist * burst * 1.8; }
        if (implode > 0) { p.vx += (dx / dist) * implode * 1.6; p.vy += (dy / dist) * implode * 1.6; }

        p.vx *= 0.86; p.vy *= 0.86;
        p.x += p.vx; p.y += p.vy;

        // keep inside sphere (soft wall)
        const d2 = Math.sqrt((p.x - R) ** 2 + (p.y - R) ** 2);
        const maxR = R * 0.66 * (1 + breathe);
        if (d2 > maxR) {
          p.x = R + ((p.x - R) / d2) * maxR;
          p.y = R + ((p.y - R) / d2) * maxR;
          p.vx *= -0.4; p.vy *= -0.4;
        }
        if (d2 < 2) { const a2 = Math.random() * Math.PI * 2; p.x = R + Math.cos(a2) * R * 0.5; p.y = R + Math.sin(a2) * R * 0.5; }
      }

      // ---- neural veins (pulsing connections, idle-family states) ----
      if (st === 'idle' || st === 'dormant') {
        const veinAlpha = 0.16 + Math.sin(t * 1.7) * 0.08;
        ctx.lineWidth = 0.6;
        for (let i = 0; i < 220; i++) {
          const a = parts[(i * 7) % n], b = parts[(i * 13 + 5) % n];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (d < 26) {
            ctx.strokeStyle = `rgba(${rr},${gg},${bb},${veinAlpha * (1 - d / 26)})`;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
      }

      // ---- particles ----
      for (const p of parts) {
        const fore = p.layer === 1;
        const pr = p.sz * (fore ? 1.2 : 1);
        const alpha = (fore ? 0.6 : 0.4) * (st === 'dormant' ? 0.5 : 1);
        ctx.fillStyle = `rgba(${rr},${gg},${bb},${alpha})`;
        ctx.beginPath(); ctx.arc(p.x, p.y, pr, 0, Math.PI * 2); ctx.fill();
        if (st === 'processing') { // data-stream streaks
          ctx.strokeStyle = `rgba(${rr},${gg},${bb},0.3)`;
          ctx.beginPath(); ctx.moveTo(p.x - p.vx * 2.6, p.y - p.vy * 2.6); ctx.lineTo(p.x, p.y); ctx.stroke();
        }
      }

      // ---- glass core ----
      ctx.globalCompositeOperation = 'source-over';
      const corePulse = 1 + breathe + (st === 'listening' ? audio * 0.14 : 0);
      const grad = ctx.createRadialGradient(R, R - R * 0.25, R * 0.1, R, R, R * corePulse);
      grad.addColorStop(0, 'rgba(255,255,255,0.16)');
      grad.addColorStop(0.45, C.a);
      grad.addColorStop(1, 'rgba(0,0,0,0.9)');
      ctx.beginPath(); ctx.arc(R, R, R * corePulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(R, R, R * corePulse, 0, Math.PI * 2); ctx.fill();
      // rim
      const strobe = st === 'alert' ? (Math.sin(t * 26) > 0 ? 0.95 : 0.25) : 0.5;
      ctx.strokeStyle = `rgba(${rr},${gg},${bb},${strobe})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(R, R, R * corePulse - 1, 0, Math.PI * 2); ctx.stroke();
      // highlight
      ctx.fillStyle = 'rgba(255,255,255,0.13)';
      ctx.beginPath(); ctx.ellipse(R - R * 0.34, R - R * 0.42, R * 0.26, R * 0.16, -0.5, 0, Math.PI * 2); ctx.fill();

      raf.current = requestAnimationFrame(render);
    };
    raf.current = requestAnimationFrame(render);
    return () => cancelAnimationFrame(raf.current);
  }, [size]);

  return <canvas ref={ref} className={`orb-canvas ${className || ''}`} style={{ width: size, height: size }} />;
}

// ============================================================
// Floating draggable orb wrapper (spec §3 Movement & Positioning)
// ============================================================
export function FloatingOrb(props: {
  size: number;
  state: OrbState;
  pos: { x: number; y: number };
  onMove: (p: { x: number; y: number }) => void;
  onActivate?: () => void;
  onModMenu?: (e: { clientX: number; clientY: number }) => void;
  onResize?: (delta: number) => void;
  faded?: boolean;
  label?: string;
}) {
  const { size, state, pos, onMove, onActivate, onModMenu, onResize, faded } = props;
  const hostRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);
  const pressTimer = useRef<any>(null);
  const longPressed = useRef(false);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
    drag.current = { sx: e.clientX, sy: e.clientY, ox: pos.x, oy: pos.y, moved: false };
    longPressed.current = false;
    pressTimer.current = setTimeout(() => {
      if (drag.current && !drag.current.moved && onModMenu) {
        longPressed.current = true;
        onModMenu({ clientX: e.clientX, clientY: e.clientY });
        drag.current = null;
      }
    }, 480);
  }, [pos.x, pos.y, onModMenu]);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    if (!drag.current) return;
    const dx = e.clientX - drag.current.sx, dy = e.clientY - drag.current.sy;
    if (Math.abs(dx) + Math.abs(dy) > 6) {
      drag.current.moved = true;
      clearTimeout(pressTimer.current);
    }
    const nx = Math.min(0.99, Math.max(0.01, drag.current.ox + dx / window.innerWidth));
    const ny = Math.min(0.99, Math.max(0.01, drag.current.oy + dy / window.innerHeight));
    onMove({ x: nx, y: ny });
  }, [onMove]);

  const onPointerUp = useCallback((e: React.PointerEvent) => {
    clearTimeout(pressTimer.current);
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    // magnetic snap-to-edge when released within 40px (spec)
    const px = pos.x * window.innerWidth, py = pos.y * window.innerHeight;
    let { x, y } = pos;
    if (px < 40) x = 0.02; else if (px > window.innerWidth - 40) x = 0.98;
    if (py < 40) y = 0.03; else if (py > window.innerHeight - 70) y = 0.955;
    if (x !== pos.x || y !== pos.y) onMove({ x, y });
    if (!d.moved && !longPressed.current && onActivate) onActivate();
  }, [pos, onMove, onActivate]);

  const onWheel = useCallback((e: React.WheelEvent) => {
    if (onResize) { e.preventDefault(); onResize(e.deltaY < 0 ? 8 : -8); }
  }, [onResize]);

  const px = pos.x * 100, py = pos.y * 100;
  return (
    <div
      ref={hostRef}
      className="orb-root"
      style={{
        left: `calc(${px}vw - ${size / 2}px)`,
        top: `calc(${py}vh - ${size / 2}px)`,
        width: size, height: size,
        opacity: faded ? 0.3 : undefined,
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onWheel={onWheel}
      title="DarkSight — click to activate, long-press for Mod Menu, drag to move"
    >
      {(state === 'listening') && (
        <>
          <div className="orb-ring" style={{ inset: -10 }} />
          <div className="orb-ring" style={{ inset: -10, animationDelay: '0.8s' }} />
        </>
      )}
      <OrbCanvas size={size} state={state} />
      {props.label && <div className="orb-label">{props.label}</div>}
    </div>
  );
}

// ============================================================
// Mod Menu — 320px radial command wheel (spec §3.6)
// ============================================================
export const MOD_SECTORS: { name: string; icon: string; items: { label: string; icon: string; act: string }[] }[] = [
  { name: 'Screen Tools', icon: 'eye', items: [
    { label: 'Summarize', icon: 'file', act: 'screen:summarize' }, { label: 'Explain', icon: 'info', act: 'screen:explain' },
    { label: 'Capture', icon: 'camera', act: 'screen:capture' }, { label: 'OCR', icon: 'search', act: 'screen:ocr' }] },
  { name: 'App Control', icon: 'grid', items: [
    { label: 'Launch', icon: 'play', act: 'apps:launch' }, { label: 'Close', icon: 'x', act: 'apps:close' },
    { label: 'Switch', icon: 'refresh', act: 'apps:switch' }, { label: 'Configure', icon: 'gear', act: 'panel:settings-apps' }] },
  { name: 'Generate', icon: 'spark', items: [
    { label: 'Image', icon: 'image', act: 'gen:image' }, { label: 'Code', icon: 'code', act: 'gen:code' },
    { label: 'Text', icon: 'file', act: 'gen:text' }, { label: 'Audio', icon: 'music', act: 'gen:audio' }] },
  { name: 'System', icon: 'cpu', items: [
    { label: 'Settings', icon: 'gear', act: 'panel:settings' }, { label: 'Performance', icon: 'activity', act: 'panel:user' },
    { label: 'Security', icon: 'shield', act: 'panel:settings-security' }, { label: 'Updates', icon: 'refresh', act: 'sys:updates' }] },
  { name: 'Knowledge', icon: 'brain', items: [
    { label: 'Search', icon: 'search', act: 'kb:search' }, { label: 'Remember', icon: 'db', act: 'kb:remember' },
    { label: 'Recall', icon: 'book', act: 'kb:recall' }, { label: 'Learn', icon: 'file', act: 'kb:learn' }] },
  { name: 'Communication', icon: 'mail', items: [
    { label: 'Email', icon: 'mail', act: 'comm:email' }, { label: 'Message', icon: 'chat', act: 'comm:message' },
    { label: 'Call', icon: 'phone', act: 'comm:call' }, { label: 'Translate', icon: 'languages', act: 'comm:translate' }] },
  { name: 'Automation', icon: 'zap', items: [
    { label: 'Script', icon: 'terminal', act: 'panel:automation' }, { label: 'Schedule', icon: 'clock', act: 'panel:automation' },
    { label: 'Trigger', icon: 'target', act: 'panel:automation' }, { label: 'Workflow', icon: 'workflow', act: 'panel:automation' }] },
  { name: 'DarkSight', icon: 'spark', items: [
    { label: 'Status', icon: 'activity', act: 'ds:status' }, { label: 'Personality', icon: 'smile', act: 'panel:settings-ai' },
    { label: 'Voice', icon: 'mic', act: 'panel:settings-voice' }, { label: 'About', icon: 'info', act: 'ds:about' }] },
];

function sectorPath(cx: number, cy: number, r1: number, r2: number, a1: number, a2: number): string {
  const p = (r: number, a: number) => `${(cx + r * Math.cos(a)).toFixed(2)} ${(cy + r * Math.sin(a)).toFixed(2)}`;
  const large = a2 - a1 > Math.PI ? 1 : 0;
  return `M ${p(r1, a1)} L ${p(r2, a1)} A ${r2} ${r2} 0 ${large} 1 ${p(r2, a2)} L ${p(r1, a2)} A ${r1} ${r1} 0 ${large} 0 ${p(r1, a1)} Z`;
}

export function ModMenu(props: { origin: { clientX: number; clientY: number }; onAction: (act: string, label: string) => void; onClose: () => void }) {
  const { origin, onAction, onClose } = props;
  const [hover, setHover] = React.useState<number | null>(null);
  const cx = Math.min(Math.max(origin.clientX, 190), window.innerWidth - 190);
  const cy = Math.min(Math.max(origin.clientY, 190), window.innerHeight - 190);
  const gap = 0.035;

  return (
    <div className="wheel-overlay" onPointerDown={onClose} onWheel={(e) => e.preventDefault()}>
      <div className="wheel-blur" />
      <div className="wheel" style={{ left: cx, top: cy }} onPointerDown={(e) => e.stopPropagation()}>
        <svg width={320} height={320} style={{ position: 'absolute', inset: 0 }}>
          <circle cx={160} cy={160} r={158} fill="rgba(10,10,18,0.85)" stroke="rgba(0,212,255,0.2)" />
          {MOD_SECTORS.map((s, i) => {
            const a1 = -Math.PI / 2 + i * (Math.PI / 4) + gap;
            const a2 = -Math.PI / 2 + (i + 1) * (Math.PI / 4) - gap;
            return (
              <path key={s.name} className="wheel-sector" style={{ position: 'absolute' }}
                d={sectorPath(160, 160, 52, 150, a1, a2)}
                fill={hover === i ? 'rgba(0,212,255,0.18)' : 'rgba(18,18,31,0.75)'} stroke="rgba(255,255,255,0.09)"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover((h) => (h === i ? null : h))}
                onClick={() => onAction(s.items[0].act, s.items[0].label)}
              />
            );
          })}
        </svg>
        {MOD_SECTORS.map((s, i) => {
          const mid = -Math.PI / 2 + (i + 0.5) * (Math.PI / 4);
          const lx = 160 + Math.cos(mid) * 104, ly = 160 + Math.sin(mid) * 104;
          return (
            <div key={s.name} style={{ position: 'absolute', left: lx, top: ly, transform: 'translate(-50%,-50%)', textAlign: 'center', pointerEvents: 'none' }}>
              <div style={{ display: 'grid', placeItems: 'center', marginBottom: 3 }}>
                <Icon name={s.icon} size={15} color={hover === i ? '#00D4FF' : '#9aa0c0'} />
              </div>
              <div style={{ fontSize: 7.6, letterSpacing: '0.06em', color: hover === i ? '#bfeeff' : '#cfd4ee', fontWeight: 600 }}>
                {s.name.toUpperCase()}
              </div>
            </div>
          );
        })}
        <div className="wheel-title">
          <div className="t1">DARKSIGHT</div>
          <div className="t2">MOD MENU · DS-Ω</div>
        </div>
        {hover !== null && (
          <div
            className="wheel-submenu glass"
            style={{
              left: Math.max(-150, Math.min(320, 160 + Math.cos(-Math.PI / 2 + (hover + 0.5) * (Math.PI / 4)) * 200 - 85)),
              top: Math.max(-6, Math.min(320, 160 + Math.sin(-Math.PI / 2 + (hover + 0.5) * (Math.PI / 4)) * 200 - 12)),
            }}
            onMouseEnter={() => setHover(hover)}
            onMouseLeave={() => setHover(null)}
          >
            <div className="small muted" style={{ padding: '4px 12px', letterSpacing: '0.1em', fontSize: 10 }}>{MOD_SECTORS[hover].name.toUpperCase()}</div>
            {MOD_SECTORS[hover].items.map((it) => (
              <button key={it.label} onClick={() => onAction(it.act, it.label)}>
                <Icon name={it.icon} size={13} color="#00D4FF" /> {it.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
