'use client';
// DarkSight — User Panel / Personal Dashboard (spec §10): usage stats,
// feature pie chart, storage/voice/screen metrics, tier limits.
import React, { useEffect, useRef } from 'react';
import { Icon } from './Icons';
import { Usage, User, TIERS, Tier, FREE_QUERIES_PER_DAY, FREE_IMAGES_PER_DAY } from '@/lib/types';
import { relTime } from '@/lib/engine';

function PieChart({ data }: { data: [string, number][] }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const ctx = cv.getContext('2d')!;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const S = 150;
    cv.width = S * dpr; cv.height = S * dpr;
    cv.style.width = S + 'px'; cv.style.height = S + 'px';
    ctx.scale(dpr, dpr);
    const total = data.reduce((a, d) => a + d[1], 0) || 1;
    const colors = ['#00D4FF', '#FF2A6D', '#FFD700', '#00FF88', '#FF9500', '#FF0040', '#8A8AA0', '#00F0FF'];
    let a0 = -Math.PI / 2;
    const cx = S / 2, cy = S / 2, r = S / 2 - 8;
    ctx.clearRect(0, 0, S, S);
    data.forEach((d, i) => {
      const a1 = a0 + (d[1] / total) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a0, a1);
      ctx.closePath();
      ctx.fillStyle = colors[i % colors.length] + 'cc';
      ctx.fill();
      ctx.strokeStyle = '#050508'; ctx.lineWidth = 2; ctx.stroke();
      a0 = a1;
    });
    // donut hole
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }, [data]);
  return <canvas ref={ref} />;
}

const fmt = (n: number) => (n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(Math.round(n)));

export function UserPanel({ user, usage, onClose, toast }: { user: User; usage: Usage; onClose: () => void; toast: (k: 'ok' | 'err' | 'info', s: string) => void }) {
  const features = Object.entries(usage.features).sort((a, b) => b[1] - a[1]).slice(0, 8) as [string, number][];
  const qPct = user.tier === 'free' ? Math.min(100, (usage.queriesDay / FREE_QUERIES_PER_DAY) * 100) : 0;
  const iPct = user.tier === 'free' ? Math.min(100, (usage.imagesDay / FREE_IMAGES_PER_DAY) * 100) : 0;
  const hours = Math.floor(usage.voiceSecs / 3600), mins = Math.floor((usage.voiceSecs % 3600) / 60);

  return (
    <div className="panel-layer" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="glass modal modal-lg page-anim" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="row" style={{ padding: '15px 20px', borderBottom: '1px solid var(--glass-brd)', gap: 12 }}>
          <Icon name="chart" size={17} color="#00D4FF" />
          <div className="grow">
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 14, letterSpacing: '0.14em' }}>PERSONAL DASHBOARD</div>
            <div className="small muted">{user.username} · {user.email} · <span className={`badge badge-${user.tier === 'free' ? 'free' : user.tier === 'pro' ? 'pro' : 'ent'}`}>{user.tier.toUpperCase()}</span></div>
          </div>
          <button className="btn btn-icon btn-ghost" onClick={onClose}><Icon name="x" size={15} /></button>
        </div>

        <div className="scroll" style={{ padding: '20px', maxHeight: '72vh' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))', gap: 12 }}>
            <div className="stat-card"><div className="stat-num">{usage.queriesDay}</div><div className="stat-label">Queries today</div></div>
            <div className="stat-card"><div className="stat-num">{usage.queriesWeek}</div><div className="stat-label">This week</div></div>
            <div className="stat-card"><div className="stat-num">{usage.queriesMonth}</div><div className="stat-label">This month</div></div>
            <div className="stat-card"><div className="stat-num">{usage.queriesAll}</div><div className="stat-label">All time</div></div>
            <div className="stat-card"><div className="stat-num" style={{ color: 'var(--ok)' }}>{Math.round(usage.timeSavedMin * 10) / 10}m</div><div className="stat-label">Time saved vs manual</div></div>
            <div className="stat-card"><div className="stat-num" style={{ color: 'var(--acc-3)' }}>{fmt(usage.tokens)}</div><div className="stat-label">AI tokens consumed</div></div>
            <div className="stat-card"><div className="stat-num">{hours}h {mins}m</div><div className="stat-label">Voice interaction time</div></div>
            <div className="stat-card"><div className="stat-num">{usage.screenCaptures}</div><div className="stat-label">Screen captures analyzed</div></div>
            <div className="stat-card"><div className="stat-num">{usage.appsControlled}</div><div className="stat-label">Apps controlled</div></div>
            <div className="stat-card"><div className="stat-num">{usage.automations}</div><div className="stat-label">Automation scripts created</div></div>
          </div>

          {user.tier === 'free' && (
            <>
              <div className="divider" />
              <div className="row small" style={{ justifyContent: 'space-between', marginBottom: 5 }}><span className="muted">Daily query quota</span><span>{usage.queriesDay}/{FREE_QUERIES_PER_DAY}</span></div>
              <div className="progress"><i style={{ width: `${qPct}%` }} /></div>
              <div className="row small" style={{ justifyContent: 'space-between', margin: '12px 0 5px' }}><span className="muted">Image generations today</span><span>{usage.imagesDay}/{FREE_IMAGES_PER_DAY}</span></div>
              <div className="progress"><i style={{ width: `${iPct}%`, background: 'linear-gradient(90deg,#FFD700,#FF2A6D)' }} /></div>
            </>
          )}

          <div className="divider" />
          <div className="row" style={{ alignItems: 'flex-start', gap: 22, flexWrap: 'wrap' }}>
            <div>
              <div className="small muted" style={{ letterSpacing: '0.14em', marginBottom: 10 }}>MOST USED FEATURES</div>
              {features.length === 0 ? (
                <div className="small muted" style={{ width: 150 }}>No usage recorded yet — give me a command.</div>
              ) : <PieChart data={features} />}
            </div>
            <div className="grow" style={{ minWidth: 220 }}>
              <div className="small muted" style={{ letterSpacing: '0.14em', marginBottom: 10 }}>LEGEND</div>
              {features.map(([k, v], i) => (
                <div key={k} className="row" style={{ gap: 8, marginBottom: 6 }}>
                  <span style={{ width: 10, height: 10, borderRadius: 3, background: ['#00D4FF', '#FF2A6D', '#FFD700', '#00FF88', '#FF9500', '#FF0040', '#8A8AA0', '#00F0FF'][i % 8] }} />
                  <span className="small grow">{k}</span>
                  <span className="small mono muted">{v}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="divider" />
          <div className="small muted" style={{ letterSpacing: '0.14em', marginBottom: 10 }}>USAGE LIMITS — CONFIGURABLE BY ADMIN (SPEC §10)</div>
          <table className="tbl">
            <thead><tr><th>Tier</th><th>Queries</th><th>Images</th><th>Voice</th><th>Extras</th><th></th></tr></thead>
            <tbody>
              {(Object.keys(TIERS) as Tier[]).map((t) => (
                <tr key={t} style={{ opacity: user.tier === t ? 1 : 0.6 }}>
                  <td><span className={`badge badge-${t === 'free' ? 'free' : t === 'pro' ? 'pro' : 'ent'}`}>{TIERS[t].label}</span>{user.tier === t && <span className="small muted" style={{ marginLeft: 7 }}>current</span>}</td>
                  <td className="small">{TIERS[t].queries}</td>
                  <td className="small">{TIERS[t].images}</td>
                  <td className="small">{TIERS[t].voice}</td>
                  <td className="small muted">{TIERS[t].extras}</td>
                  <td>{user.tier !== t && <button className="btn btn-sm btn-primary" onClick={() => toast('info', 'Billing is simulated in this build — ask the admin to change your tier.')}>Upgrade</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="small muted" style={{ marginTop: 12, lineHeight: 1.7 }}>
            Storage: generated images and recordings retained per your privacy settings · everything stored locally-first.
          </div>
        </div>
      </div>
    </div>
  );
}
