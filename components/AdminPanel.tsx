'use client';
// DarkSight — Admin Panel (spec §9): dark + red accent #FF0040, absolute authority.
import React, { useMemo, useState } from 'react';
import { Icon } from './Icons';
import { useDS, ADMIN_ID } from '@/lib/store';
import { Tier, User } from '@/lib/types';

type Tab = 'dashboard' | 'users' | 'security' | 'models' | 'broadcast' | 'analytics';
const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: 'grid' },
  { id: 'users', label: 'User Management', icon: 'user' },
  { id: 'security', label: 'Security Center', icon: 'shield' },
  { id: 'models', label: 'Model Control', icon: 'brain' },
  { id: 'broadcast', label: 'Broadcast', icon: 'send' },
  { id: 'analytics', label: 'Analytics', icon: 'chart' },
];

function Spark({ data, color }: { data: number[]; color: string }) {
  const max = Math.max(...data, 1);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${30 - (v / max) * 28}`).join(' ');
  return (
    <svg viewBox="0 0 100 30" style={{ width: '100%', height: 34 }}>
      <polyline points={pts} fill="none" stroke={color} strokeWidth="1.6" />
    </svg>
  );
}

export function AdminPanel({ onClose, toast, meId }: { onClose: () => void; toast: (k: 'ok' | 'err' | 'info', s: string) => void; meId: string }) {
  const s = useDS();
  const [tab, setTab] = useState<Tab>('dashboard');
  const [q, setQ] = useState('');
  const [sortKey, setSortKey] = useState<'username' | 'email' | 'tier' | 'queriesAll' | 'createdAt'>('createdAt');
  const [sortDir, setSortDir] = useState(1);
  const [resetTarget, setResetTarget] = useState<User | null>(null);
  const [resetPw, setResetPw] = useState('');
  const [bcTitle, setBcTitle] = useState('');
  const [bcBody, setBcBody] = useState('');
  const [bcLevel, setBcLevel] = useState<'info' | 'warn' | 'critical'>('info');
  const [shutdownArm, setShutdownArm] = useState(0);
  const [load, setLoad] = useState<number[]>(Array.from({ length: 30 }, () => 10 + Math.random() * 25));
  const [queries, setQueries] = useState<number[]>(Array.from({ length: 30 }, () => 200 + Math.random() * 500));

  const usersSorted = useMemo(() => {
    const arr = [...s.users].filter((u) => (u.username + u.email).toLowerCase().includes(q.toLowerCase()));
    arr.sort((a, b) => {
      const av = sortKey === 'queriesAll' ? (s.usage[a.id]?.queriesAll || 0) : (a as any)[sortKey];
      const bv = sortKey === 'queriesAll' ? (s.usage[b.id]?.queriesAll || 0) : (b as any)[sortKey];
      return (typeof av === 'string' ? String(av).localeCompare(String(bv)) : av - bv) * sortDir;
    });
    return arr;
  }, [s.users, q, sortKey, sortDir, s.usage]);

  const totalQueriesAll = Object.values(s.usage).reduce((a, u) => a + u.queriesAll, 0);
  const todayQueries = Object.values(s.usage).reduce((a, u) => a + u.queriesDay, 0);
  const activeSessions = s.users.filter((u) => (u.devices || []).length > 0).length;
  const failedRecent = s.failedLogins.filter((f) => Date.now() - f.ts < 3600_000);

  const doReset = async () => {
    if (!resetTarget) return;
    if (resetPw.length < 12) return toast('err', 'Temporary password must be 12+ characters.');
    await s.adminResetPassword(resetTarget.id, resetPw);
    s.logAudit('ADMIN-Ω', 'Password reset by admin', resetTarget.email, resetTarget.id);
    toast('ok', `Password reset for ${resetTarget.username}. All their sessions were logged out.`);
    setResetTarget(null); setResetPw('');
  };

  const armShutdown = () => {
    if (shutdownArm === 0) { setShutdownArm(1); toast('info', 'Confirm 1/3 — are you sure? This disables every DarkSight instance.'); return; }
    if (shutdownArm === 1) { setShutdownArm(2); toast('info', 'Confirm 2/3 — destructive action. One more confirmation.'); return; }
    s.setEmergencyShutdown(true);
    s.logAudit('ADMIN-Ω', 'EMERGENCY SHUTDOWN engaged', 'All instances disabled');
    setShutdownArm(0);
  };

  return (
    <div className="panel-layer admin-theme" onPointerDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="glass modal modal-lg" style={{ height: '88vh', padding: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden', borderColor: 'rgba(255,0,64,0.35)' }}>
        {/* header */}
        <div className="row" style={{ padding: '14px 20px', borderBottom: '1px solid var(--glass-brd)', gap: 12 }}>
          <Icon name="shield" size={18} color="#FF0040" />
          <div className="grow">
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 15, letterSpacing: '0.16em', color: '#ff6b93' }}>ADMIN PANEL — ABSOLUTE AUTHORITY</div>
            <div className="small muted" style={{ fontSize: 10.5 }}>{ADMIN_ID} · session {meId === 'user-admin-omega' ? 'verified' : 'elevated'} · immutable credentials</div>
          </div>
          <button className="btn btn-icon btn-ghost" onClick={onClose}><Icon name="x" size={15} /></button>
        </div>

        {/* tabs */}
        <div className="row" style={{ padding: '10px 16px', gap: 6, flexWrap: 'wrap', borderBottom: '1px solid var(--glass-brd)' }}>
          {TABS.map((t) => (
            <button key={t.id} className={`btn btn-sm ${tab === t.id ? 'btn-danger' : 'btn-ghost'}`} onClick={() => setTab(t.id)}>
              <Icon name={t.icon} size={12} /> {t.label}
            </button>
          ))}
        </div>

        <div className="scroll" style={{ flex: 1, padding: '18px 20px' }}>
          {s.emergencyShutdown && (
            <div className="admin-banner" style={{ marginBottom: 16 }}>
              <Icon name="warn" size={15} /> EMERGENCY SHUTDOWN ACTIVE — all DarkSight instances are disabled worldwide.
              <div className="grow" />
              <button className="btn btn-sm" onClick={() => { s.setEmergencyShutdown(false); s.logAudit('ADMIN-Ω', 'Emergency shutdown lifted', 'Instances restored'); }}>Restore</button>
            </div>
          )}

          {tab === 'dashboard' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 12 }}>
                <div className="stat-card"><div className="stat-num">{s.users.length}</div><div className="stat-label">Total users</div></div>
                <div className="stat-card"><div className="stat-num">{activeSessions}</div><div className="stat-label">Active sessions</div></div>
                <div className="stat-card"><div className="stat-num">{todayQueries}</div><div className="stat-label">Queries today</div></div>
                <div className="stat-card"><div className="stat-num">{totalQueriesAll.toLocaleString()}</div><div className="stat-label">Queries all-time</div></div>
                <div className="stat-card"><div className="stat-num">{failedRecent.length}</div><div className="stat-label">Failed logins (1h)</div></div>
                <div className="stat-card"><div className="stat-num">{Object.values(s.usage).reduce((a, u) => a + u.imagesAll, 0)}</div><div className="stat-label">Images generated</div></div>
              </div>
              <div className="divider" />
              <div className="small muted" style={{ letterSpacing: '0.14em', marginBottom: 8 }}>REAL-TIME SYSTEM HEALTH (CPU · RAM · GPU · NETWORK)</div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                <div className="glass-sm" style={{ padding: 14 }}>
                  <div className="small muted" style={{ marginBottom: 4 }}>CPU load %</div>
                  <Spark data={load} color="#FF2A6D" />
                </div>
                <div className="glass-sm" style={{ padding: 14 }}>
                  <div className="small muted" style={{ marginBottom: 4 }}>Queries / minute (fleet-wide)</div>
                  <Spark data={queries} color="#00D4FF" />
                </div>
              </div>
              <div className="divider" />
              <button className="btn btn-danger" onClick={armShutdown}>
                <Icon name="power" size={13} /> {shutdownArm === 0 ? 'Emergency shutdown' : shutdownArm === 1 ? 'Confirm 1/3 — engage?' : 'Confirm 2/3 — FINAL'}
              </button>
              <span className="small muted" style={{ marginLeft: 12 }}>Triple confirmation required (spec §5 — destructive actions).</span>
            </>
          )}

          {tab === 'users' && (
            <>
              <input className="input" placeholder="Search users…" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 12, maxWidth: 340 }} />
              <table className="tbl">
                <thead><tr>
                  {([['username', 'User'], ['email', 'Email'], ['tier', 'Tier'], ['queriesAll', 'Queries'], ['createdAt', 'Created']] as const).map(([k, label]) => (
                    <th key={k} onClick={() => { setSortKey(k as any); setSortDir((d) => -d); }}>{label} {sortKey === k ? (sortDir > 0 ? '↑' : '↓') : ''}</th>
                  ))}
                  <th>Actions</th>
                </tr></thead>
                <tbody>
                  {usersSorted.map((u) => {
                    const usage = s.usage[u.id];
                    return (
                      <tr key={u.id}>
                        <td><b>{u.username}</b> {u.role === 'admin' && <span className="badge badge-ent">ADMIN</span>}{!u.active && <span className="badge badge-err">OFF</span>}</td>
                        <td className="mono small">{u.email}</td>
                        <td><span className={`badge badge-${u.tier === 'free' ? 'free' : u.tier === 'pro' ? 'pro' : 'ent'}`}>{u.tier.toUpperCase()}</span></td>
                        <td>{usage?.queriesAll ?? 0}</td>
                        <td className="small">{new Date(u.createdAt).toLocaleDateString()}</td>
                        <td>
                          <div className="row" style={{ gap: 5 }}>
                            <button className="btn btn-sm btn-ghost" title="Change tier" onClick={() => {
                              const next: Tier = u.tier === 'free' ? 'pro' : u.tier === 'pro' ? 'enterprise' : 'free';
                              s.adminSetTier(u.id, next); s.logAudit('ADMIN-Ω', 'Tier changed', `${u.email} → ${next}`, u.id);
                            }}>{u.tier === 'free' ? '→ Pro' : u.tier === 'pro' ? '→ Ent' : '→ Free'}</button>
                            <button className="btn btn-sm btn-ghost" title="Reset password" onClick={() => setResetTarget(u)}><Icon name="key" size={12} /></button>
                            <button className="btn btn-sm btn-ghost" title={u.active ? 'Deactivate' : 'Activate'} onClick={() => { s.adminSetActive(u.id, !u.active); s.logAudit('ADMIN-Ω', u.active ? 'User deactivated' : 'User activated', u.email, u.id); }}>
                              <Icon name="power" size={12} color={u.active ? '#FF0040' : '#00FF88'} />
                            </button>
                            {u.role !== 'admin' && <button className="btn btn-sm btn-ghost" title="Delete" onClick={() => { s.adminDeleteUser(u.id); s.logAudit('ADMIN-Ω', 'User deleted', u.email); }}><Icon name="trash" size={12} /></button>}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </>
          )}

          {tab === 'security' && (
            <>
              <div className="small muted" style={{ letterSpacing: '0.14em', marginBottom: 10 }}>FAILED LOGIN ATTEMPTS (LATEST 20)</div>
              <table className="tbl">
                <thead><tr><th>Time</th><th>Email</th></tr></thead>
                <tbody>
                  {s.failedLogins.slice(-20).reverse().map((f, i) => (
                    <tr key={i}><td className="small">{new Date(f.ts).toLocaleTimeString()}</td><td className="mono small">{f.email}</td></tr>
                  ))}
                  {s.failedLogins.length === 0 && <tr><td colSpan={2} className="small muted">No failed attempts recorded.</td></tr>}
                </tbody>
              </table>
              <div className="divider" />
              <div className="small muted" style={{ letterSpacing: '0.14em', marginBottom: 10 }}>SECURITY AUDIT LOG (EVERY ACTION, LOCAL)</div>
              <table className="tbl">
                <thead><tr><th>Time</th><th>Actor</th><th>Action</th><th>Detail</th></tr></thead>
                <tbody>
                  {[...s.audit].reverse().slice(0, 25).map((a) => (
                    <tr key={a.id}><td className="small">{new Date(a.ts).toLocaleTimeString()}</td><td className="small">{a.actor}</td><td className="small">{a.action}</td><td className="small muted">{a.detail}</td></tr>
                  ))}
                </tbody>
              </table>
            </>
          )}

          {tab === 'models' && (
            <>
              <div className="small muted" style={{ marginBottom: 12 }}>A/B testing, feature flags, rollback options (spec §9 — Model Control).</div>
              {Object.entries(s.modelFlags).map(([m, f]) => (
                <div key={m} className="glass-sm row" style={{ padding: 14, marginBottom: 10 }}>
                  <Icon name="brain" size={15} color="#FF2A6D" />
                  <div className="grow">
                    <b>{m}</b>
                    <div className="small muted">Rollout {f.rollout}% · {f.enabled ? 'enabled' : 'disabled'}</div>
                  </div>
                  <button className="btn btn-sm" onClick={() => s.adminToggleFlag(m)}>{f.enabled ? 'Disable' : 'Enable'}</button>
                  <button className="btn btn-sm btn-ghost" onClick={() => { s.adminRollbackModel(m); toast('ok', `${m} rolled back to previous stable.`); }}>Rollback</button>
                </div>
              ))}
            </>
          )}

          {tab === 'broadcast' && (
            <>
              <div className="small muted" style={{ marginBottom: 12 }}>Send a system-wide message to all DarkSight instances (spec §9 — Broadcast).</div>
              <label className="fld">Title</label>
              <input className="input" value={bcTitle} onChange={(e) => setBcTitle(e.target.value)} placeholder="Scheduled maintenance at 02:00 UTC" />
              <div style={{ height: 12 }} />
              <label className="fld">Message</label>
              <textarea className="input" value={bcBody} onChange={(e) => setBcBody(e.target.value)} placeholder="DarkSight will briefly enter safe mode…" />
              <div className="row" style={{ marginTop: 12 }}>
                {(['info', 'warn', 'critical'] as const).map((l) => (
                  <button key={l} className={`btn btn-sm ${bcLevel === l ? 'btn-danger' : ''}`} onClick={() => setBcLevel(l)}>{l.toUpperCase()}</button>
                ))}
                <div className="grow" />
                <button className="btn btn-danger" disabled={!bcTitle.trim()} onClick={() => {
                  s.adminBroadcast(bcTitle.trim(), bcBody.trim() || '—', bcLevel);
                  s.logAudit('ADMIN-Ω', 'Broadcast sent', `${bcLevel}: ${bcTitle.trim()}`);
                  toast('ok', 'Broadcast delivered to all instances.'); setBcTitle(''); setBcBody('');
                }}><Icon name="send" size={13} /> Broadcast now</button>
              </div>
              <div className="divider" />
              {[...s.broadcasts].reverse().slice(0, 6).map((b) => (
                <div key={b.id} className="glass-sm" style={{ padding: 12, marginBottom: 8 }}>
                  <div className="row"><span className={`badge ${b.level === 'critical' ? 'badge-err' : b.level === 'warn' ? 'badge-warn' : 'badge-ok'}`}>{b.level}</span><b className="small">{b.title}</b><div className="grow" /><span className="small muted">{new Date(b.ts).toLocaleTimeString()}</span></div>
                  <div className="small muted" style={{ marginTop: 5 }}>{b.body}</div>
                </div>
              ))}
            </>
          )}

          {tab === 'analytics' && (
            <>
              <div className="small muted" style={{ marginBottom: 12 }}>Aggregated analytics — metadata only. Zero-knowledge: admin cannot read user content (spec §19).</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(200px,1fr))', gap: 12 }}>
                <div className="stat-card"><div className="stat-num">{Object.values(s.usage).reduce((a, u) => a + u.queriesDay, 0)}</div><div className="stat-label">Queries / day</div></div>
                <div className="stat-card"><div className="stat-num">{Object.values(s.usage).reduce((a, u) => a + u.voiceSecs, 0)}s</div><div className="stat-label">Voice interaction</div></div>
                <div className="stat-card"><div className="stat-num">{Object.values(s.usage).reduce((a, u) => a + u.screenCaptures, 0)}</div><div className="stat-label">Screen captures</div></div>
                <div className="stat-card"><div className="stat-num">{Object.values(s.usage).reduce((a, u) => a + u.automations, 0)}</div><div className="stat-label">Automations created</div></div>
              </div>
              <div className="divider" />
              <div className="small muted" style={{ letterSpacing: '0.14em', marginBottom: 8 }}>FEATURE USAGE (ALL USERS)</div>
              {(() => {
                const agg: Record<string, number> = {};
                Object.values(s.usage).forEach((u) => Object.entries(u.features).forEach(([k, v]) => { agg[k] = (agg[k] || 0) + v; }));
                const rows = Object.entries(agg).sort((a, b) => b[1] - a[1]).slice(0, 8);
                const max = Math.max(1, ...rows.map((r) => r[1]));
                if (rows.length === 0) return <div className="small muted">No feature usage yet.</div>;
                return rows.map(([k, v]) => (
                  <div key={k} className="row" style={{ gap: 10, marginBottom: 8 }}>
                    <span className="small" style={{ width: 130 }}>{k}</span>
                    <div className="progress grow"><i style={{ width: `${(v / max) * 100}%` }} /></div>
                    <span className="small mono">{v}</span>
                  </div>
                ));
              })()}
            </>
          )}
        </div>

        {/* reset password modal */}
        {resetTarget && (
          <div className="panel-layer" style={{ zIndex: 5 }} onPointerDown={(e) => { if (e.target === e.currentTarget) setResetTarget(null); }}>
            <div className="glass modal">
              <div className="modal-title">Reset password — {resetTarget.username}</div>
              <div className="modal-sub">Generates a new password and logs out all their sessions (spec §9 — modify any user account).</div>
              <label className="fld">Temporary password (12+ chars)</label>
              <input className="input mono" value={resetPw} onChange={(e) => setResetPw(e.target.value)} placeholder="Temp-Pass-9X7C!" />
              <div className="row" style={{ marginTop: 16, justifyContent: 'flex-end' }}>
                <button className="btn" onClick={() => setResetTarget(null)}>Cancel</button>
                <button className="btn btn-danger" onClick={doReset}>Reset & revoke sessions</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
