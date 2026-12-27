'use client';
// DarkSight — central persisted store ("local-first database", spec §19).
import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  User, ChatMessage, DSNotification, Usage, Settings, Automation,
  KnowledgeEntry, AuditEntry, LoginEvent, GeneratedImage, Broadcast,
  TaskItem, DEFAULT_SETTINGS,
} from './types';
import {
  hashPassword, randomSalt, genCode, uid, deviceName,
} from './security';

// Spec §9 — Admin identity. SECURITY: the admin password is NEVER stored in
// source or in the client bundle. It is verified server-side by /api/auth
// against PRIVATE environment variables (ADMIN_EMAIL / ADMIN_PASSWORD — see
// .env.example). NEXT_PUBLIC_* values are public by definition, so only a
// non-secret identifier may live here.
export const ADMIN_EMAIL = (process.env.NEXT_PUBLIC_ADMIN_EMAIL || 'admin@darksight.local').toLowerCase();
export const ADMIN_ID = 'ADMIN-DS-Ω-001';
// Sentinel passHash for the seeded admin: real verification happens on the server.
export const ADMIN_HASH_SENTINEL = 'server-verified';

const stamp = {
  day: () => new Date().toISOString().slice(0, 10),
  week: () => {
    const d = new Date();
    const start = new Date(d.getFullYear(), 0, 1);
    const wk = Math.ceil(((d.getTime() - start.getTime()) / 86400000 + start.getDay() + 1) / 7);
    return `${d.getFullYear()}-W${wk}`;
  },
  month: () => new Date().toISOString().slice(0, 7),
};

export function freshUsage(): Usage {
  return {
    queriesDay: 0, queriesWeek: 0, queriesMonth: 0, queriesAll: 0,
    tokens: 0, imagesDay: 0, imagesAll: 0, voiceSecs: 0,
    screenCaptures: 0, appsControlled: 0, automations: 0,
    features: {}, timeSavedMin: 0,
    dayStamp: stamp.day(), weekStamp: stamp.week(), monthStamp: stamp.month(),
  };
}

interface PendingReset {
  email: string; code: string; codeExpiry: number; magicExpiry: number; requestedTs: number;
}

export interface DSState {
  users: User[];
  currentUserId: string | null;
  messages: ChatMessage[];
  notifications: DSNotification[];
  usage: Record<string, Usage>;
  settings: Record<string, Settings>;
  knowledge: KnowledgeEntry[];
  automations: Automation[];
  images: GeneratedImage[];
  tasks: TaskItem[];
  audit: AuditEntry[];
  loginHistory: LoginEvent[];
  failedLogins: { email: string; ts: number }[];
  broadcasts: Broadcast[];
  pendingReset: PendingReset | null;
  emergencyShutdown: boolean;
  modelFlags: Record<string, { enabled: boolean; rollout: number }>;

  // auth
  register: (username: string, email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string; lockedFor?: number }>;
  logout: () => void;
  requestReset: (email: string) => { ok: boolean; error?: string; code?: string; expiry?: number; requestedTs?: number };
  verifyResetCode: (email: string, code: string) => { ok: boolean; error?: string };
  completeReset: (email: string, newPassword: string) => Promise<{ ok: boolean; error?: string }>;
  completeOnboarding: (userId: string, profile: { preferredName?: string; avatarHue?: number }) => void;
  addDevice: (userId: string) => void;
  revokeDevice: (userId: string, deviceId: string) => void;
  setUserSecurity: (userId: string, patch: Partial<NonNullable<User['security']>>) => void;

  // chat
  addMessage: (m: ChatMessage) => void;
  updateMessage: (id: string, patch: Partial<ChatMessage>) => void;
  clearChat: (userId: string) => void;

  // notifications
  notify: (n: Omit<DSNotification, 'id' | 'ts'>) => void;
  dismissNotification: (id: string) => void;
  remindLater: (n: DSNotification) => void;
  markRead: () => void;

  // usage
  track: (userId: string, feature: string, kind: 'query' | 'image' | 'voice' | 'capture' | 'app' | 'automation') => { limitHit?: 'queries' | 'images' };
  updateSettings: (userId: string, patch: Partial<Settings>) => void;

  // knowledge / tasks / automations / images
  addKnowledge: (userId: string, text: string, tag?: string) => void;
  removeKnowledge: (id: string) => void;
  addTask: (userId: string, text: string) => void;
  toggleTask: (id: string) => void;
  addAutomation: (a: Omit<Automation, 'id' | 'createdAt'>) => Automation;
  toggleAutomation: (id: string) => void;
  removeAutomation: (id: string) => void;
  ranAutomation: (id: string) => void;
  addImage: (img: GeneratedImage) => void;
  removeImage: (id: string) => void;

  // admin
  adminSetTier: (userId: string, tier: User['tier']) => void;
  adminSetActive: (userId: string, active: boolean) => void;
  adminResetPassword: (userId: string, newPassword: string) => Promise<void>;
  adminDeleteUser: (userId: string) => void;
  adminBroadcast: (title: string, body: string, level: Broadcast['level']) => void;
  adminRollbackModel: (model: string) => void;
  adminToggleFlag: (model: string) => void;
  setEmergencyShutdown: (v: boolean) => void;
  logAudit: (actor: string, action: string, detail?: string, userId?: string) => void;
}

function mkAdmin(): User {
  const salt = randomSalt();
  return {
    id: 'user-admin-omega',
    username: 'ADMIN-Ω',
    email: ADMIN_EMAIL,
    passHash: ADMIN_HASH_SENTINEL, // verified server-side via /api/auth, never locally
    salt,
    role: 'admin',
    tier: 'enterprise',
    active: true,
    createdAt: Date.now(),
    preferredName: 'Commander',
    avatarHue: 350,
    onboarded: true,
    security: { totp: false, sms: false, hwkey: false, biometric: false },
    devices: [],
  };
}

// Admin hash is computed with the seeded account's own salt (deterministic per account).
export const useDS = create<DSState>()(
  persist(
    (set, get) => ({
      users: [],
      currentUserId: null,
      messages: [],
      notifications: [],
      usage: {},
      settings: {},
      knowledge: [],
      automations: [],
      images: [],
      tasks: [],
      audit: [],
      loginHistory: [],
      failedLogins: [],
      broadcasts: [],
      pendingReset: null,
      emergencyShutdown: false,
      modelFlags: { 'deepseek-v3': { enabled: true, rollout: 100 }, 'qwen-2.5': { enabled: true, rollout: 60 }, 'claude-haiku': { enabled: false, rollout: 0 } },

      register: async (username, email, password) => {
        const em = email.trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) return { ok: false, error: 'Enter a valid email address.' };
        if (get().users.some((u) => u.email === em)) return { ok: false, error: 'An account with this email already exists.' };
        if (password.length < 12) return { ok: false, error: 'Password must be at least 12 characters.' };
        const salt = randomSalt();
        const user: User = {
          id: uid('user'), username: username.trim() || em.split('@')[0], email: em,
          passHash: await hashPassword(password, salt), salt,
          role: 'user', tier: 'free', active: true, createdAt: Date.now(),
          onboarded: false, avatarHue: Math.floor(Math.random() * 360),
          security: { totp: false, sms: false, hwkey: false, biometric: false },
          devices: [],
        };
        set((s) => ({
          users: [...s.users, user],
          usage: { ...s.usage, [user.id]: freshUsage() },
          settings: { ...s.settings, [user.id]: { ...DEFAULT_SETTINGS } },
          audit: [...s.audit, { id: uid('a'), actor: user.email, action: 'Account created', ts: Date.now(), userId: user.id }].slice(-500),
        }));
        return { ok: true };
      },

      login: async (email, password) => {
        const em = email.trim().toLowerCase();
        const users = get().users;
        let admin = users.find((u) => u.role === 'admin');
        if (!admin) {
          const a = mkAdmin();
          set((s) => ({ users: [...s.users, a], usage: { ...s.usage, [a.id]: freshUsage() }, settings: { ...s.settings, [a.id]: { ...DEFAULT_SETTINGS } } }));
          admin = a;
        }

        const user = users.find((u) => u.email === em) ?? (em === ADMIN_EMAIL ? admin : undefined);
        const hist: LoginEvent = {
          id: uid('l'), email: em, ok: false, ts: Date.now(),
          ip: (typeof localStorage !== 'undefined' && localStorage.getItem('darksight-ip')) || '10.0.0.1',
          location: 'Mumbai, India', device: deviceName(),
        };
        const fail = (error: string, lockedFor?: number) => {
          set((s) => ({
            loginHistory: [...s.loginHistory, hist].slice(-50),
            failedLogins: [...s.failedLogins, { email: em, ts: Date.now() }].slice(-100),
          }));
          return { ok: false, error, lockedFor } as { ok: boolean; error: string; lockedFor?: number };
        };

        if (!user) return fail('No account found with this email. Try creating one?');
        if (!user.active) return fail('This account has been deactivated by the administrator.');

        if (user.role === 'admin') {
          // SECURITY: the admin password never exists in the client bundle.
          // Verify server-side against the private ADMIN_EMAIL/ADMIN_PASSWORD
          // environment variables; accept a locally reset hash only if the
          // admin themself completed an in-browser password reset.
          let serverOk = false;
          let serverErr = 'Admin verification failed.';
          try {
            const res = await fetch('/api/auth', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ email: em, password }),
            });
            const data = await res.json().catch(() => null);
            serverOk = res.ok && !!data?.ok;
            if (!serverOk) serverErr = String(data?.error || 'Admin verification failed.');
          } catch {
            serverErr = 'Admin verification service unreachable.';
          }
          const localResetOk = !!user.passHash
            && user.passHash !== ADMIN_HASH_SENTINEL
            && (await hashPassword(password, user.salt)) === user.passHash;
          if (!serverOk && !localResetOk) return fail(serverErr);
        } else {
          const hash = await hashPassword(password, user.salt);
          if (hash !== user.passHash) return fail('Incorrect password. 5 failed attempts trigger a 30-second lockout.');
        }
        if (user.security?.totp) {
          // Demo TOTP: any 6-digit code is accepted, noted as simulated.
        }

        const devId = uid('dev');
        const device = { id: devId, name: deviceName(), lastSeen: Date.now(), current: true };
        set((s) => ({
          currentUserId: user.id,
          loginHistory: [...s.loginHistory, { ...hist, ok: true }].slice(-50),
          users: s.users.map((u) => u.id === user.id
            ? { ...u, devices: [...(u.devices || []).filter((d) => !d.current), device] } : u),
          audit: [...s.audit, { id: uid('a'), actor: em, action: 'Signed in', detail: device.name, ts: Date.now(), userId: user.id }].slice(-500),
        }));
        return { ok: true };
      },

      logout: () => set((s) => ({
        currentUserId: null,
        users: s.users.map((u) => ({ ...u, devices: (u.devices || []).map((d) => ({ ...d, current: false })) })),
      })),

      requestReset: (email) => {
        const em = email.trim().toLowerCase();
        const user = get().users.find((u) => u.email === em);
        if (!user) return { ok: false, error: 'No registered account uses this email address.' };
        const code = genCode();
        const now = Date.now();
        set({ pendingReset: { email: em, code, codeExpiry: now + 15 * 60000, magicExpiry: now + 60 * 60000, requestedTs: now } });
        get().logAudit(em, 'Password reset requested', `IP (see email) — code valid 15 min`, user.id);
        return { ok: true, code, expiry: now + 15 * 60000, requestedTs: now };
      },

      verifyResetCode: (email, code) => {
        const pr = get().pendingReset;
        if (!pr || pr.email !== email.trim().toLowerCase()) return { ok: false, error: 'No pending reset request for this email.' };
        if (Date.now() > pr.codeExpiry) return { ok: false, error: 'This code has expired. Request a new one.' };
        if (code.trim() !== pr.code) return { ok: false, error: 'Incorrect verification code.' };
        return { ok: true };
      },

      completeReset: async (email, newPassword) => {
        const pr = get().pendingReset;
        const em = email.trim().toLowerCase();
        if (!pr || pr.email !== em) return { ok: false, error: 'No pending reset request.' };
        if (Date.now() > pr.magicExpiry) return { ok: false, error: 'Reset window expired.' };
        const salt = randomSalt();
        const passHash = await hashPassword(newPassword, salt);
        set((s) => ({
          users: s.users.map((u) => (u.email === em ? { ...u, passHash, salt, devices: [] } : u)),
          pendingReset: null,
          currentUserId: s.currentUserId && s.users.find((u) => u.id === s.currentUserId)?.email === em ? null : s.currentUserId,
          audit: [...s.audit, { id: uid('a'), actor: em, action: 'Password reset completed', detail: 'All sessions logged out', ts: Date.now(), userId: s.users.find((u) => u.email === em)?.id }].slice(-500),
        }));
        return { ok: true };
      },

      completeOnboarding: (userId, profile) => set((s) => ({
        users: s.users.map((u) => (u.id === userId ? { ...u, onboarded: true, ...profile } : u)),
      })),

      addDevice: (userId) => set((s) => ({
        users: s.users.map((u) => u.id === userId
          ? { ...u, devices: [...(u.devices || []).filter((d) => !d.current), { id: uid('dev'), name: deviceName(), lastSeen: Date.now(), current: true }] }
          : u),
      })),

      revokeDevice: (userId, deviceId) => set((s) => ({
        users: s.users.map((u) => u.id === userId
          ? { ...u, devices: (u.devices || []).filter((d) => d.id !== deviceId) } : u),
      })),

      setUserSecurity: (userId, patch) => set((s) => ({
        users: s.users.map((u) => u.id === userId
          ? { ...u, security: { totp: false, sms: false, hwkey: false, biometric: false, ...(u.security || {}), ...patch } }
          : u),
      })),

      addMessage: (m) => set((s) => ({ messages: [...s.messages, m].slice(-300) })),
      updateMessage: (id, patch) => set((s) => ({ messages: s.messages.map((m) => (m.id === id ? { ...m, ...patch } : m)) })),
      clearChat: (userId) => set((s) => ({ messages: s.messages.filter((m) => m.userId !== userId) })),

      notify: (n) => set((s) => ({
        notifications: [{ ...n, id: uid('n'), ts: Date.now() }, ...s.notifications].slice(0, 100),
      })),
      dismissNotification: (id) => set((s) => ({ notifications: s.notifications.filter((n) => n.id !== id) })),
      remindLater: (n) => set((s) => ({ notifications: s.notifications.filter((x) => x.id !== n.id) })),
      markRead: () => set((s) => ({ notifications: s.notifications.map((n) => ({ ...n, read: true })) })),

      track: (userId, feature, kind) => {
        const state = get();
        const u = state.users.find((x) => x.id === userId);
        const usage = { ...(state.usage[userId] || freshUsage()) };
        const s = { ...usage.features };
        s[feature] = (s[feature] || 0) + 1;
        usage.features = s;
        usage.dayStamp = stamp.day(); usage.weekStamp = stamp.week(); usage.monthStamp = stamp.month();
        if (kind === 'query') {
          if (u?.tier === 'free' && usage.queriesDay >= 100) return { limitHit: 'queries' };
          usage.queriesDay += 1; usage.queriesWeek += 1; usage.queriesMonth += 1; usage.queriesAll += 1;
          usage.tokens += Math.floor(180 + Math.random() * 400);
          usage.timeSavedMin += 0.8;
        }
        if (kind === 'image') {
          if (u?.tier === 'free' && usage.imagesDay >= 10) return { limitHit: 'images' };
          usage.imagesDay += 1; usage.imagesAll += 1; usage.timeSavedMin += 3;
        }
        if (kind === 'voice') usage.voiceSecs += 1;
        if (kind === 'capture') { usage.screenCaptures += 1; usage.timeSavedMin += 2; }
        if (kind === 'app') { usage.appsControlled += 1; usage.timeSavedMin += 0.5; }
        if (kind === 'automation') usage.automations += 1;
        set((st) => ({ usage: { ...st.usage, [userId]: usage } }));
        return {};
      },

      updateSettings: (userId, patch) => set((s) => ({
        settings: { ...s.settings, [userId]: { ...(s.settings[userId] || DEFAULT_SETTINGS), ...patch } },
      })),

      addKnowledge: (userId, text, tag) => set((s) => ({
        knowledge: [{ id: uid('k'), userId, text, ts: Date.now(), tag }, ...s.knowledge].slice(0, 200),
      })),
      removeKnowledge: (id) => set((s) => ({ knowledge: s.knowledge.filter((k) => k.id !== id) })),

      addTask: (userId, text) => set((s) => ({
        tasks: [{ id: uid('t'), text, done: false, ts: Date.now(), userId }, ...s.tasks] as any,
      })),
      toggleTask: (id) => set((s) => ({ tasks: s.tasks.map((t) => (t.id === id ? { ...t, done: !t.done } : t)) })),

      addAutomation: (a) => {
        const auto: Automation = { ...a, id: uid('au'), createdAt: Date.now() };
        set((s) => ({ automations: [auto, ...s.automations] }));
        return auto;
      },
      toggleAutomation: (id) => set((s) => ({ automations: s.automations.map((a) => (a.id === id ? { ...a, enabled: !a.enabled } : a)) })),
      removeAutomation: (id) => set((s) => ({ automations: s.automations.filter((a) => a.id !== id) })),
      ranAutomation: (id) => set((s) => ({ automations: s.automations.map((a) => (a.id === id ? { ...a, lastRun: Date.now() } : a)) })),

      addImage: (img) => set((s) => ({ images: [img, ...s.images].slice(0, 12) })),
      removeImage: (id) => set((s) => ({ images: s.images.filter((i) => i.id !== id) })),

      adminSetTier: (userId, tier) => set((s) => ({
        users: s.users.map((u) => (u.id === userId ? { ...u, tier } : u)),
      })),
      adminSetActive: (userId, active) => set((s) => ({
        users: s.users.map((u) => (u.id === userId ? { ...u, active } : u)),
      })),
      adminResetPassword: async (userId, newPassword) => {
        const salt = randomSalt();
        const passHash = await hashPassword(newPassword, salt);
        set((s) => ({
          users: s.users.map((u) => (u.id === userId ? { ...u, passHash, salt, devices: [] } : u)),
        }));
      },
      adminDeleteUser: (userId) => set((s) => ({
        users: s.users.filter((u) => u.id !== userId),
        currentUserId: s.currentUserId === userId ? null : s.currentUserId,
      })),
      adminBroadcast: (title, body, level) => {
        const b: Broadcast = { id: uid('b'), from: 'ADMIN-Ω', title, body, level, ts: Date.now() };
        const n: DSNotification = { id: uid('n'), userId: 'all', title: `📢 ${title}`, body, ts: Date.now(), app: 'DarkSight', intent: 'broadcast' };
        set((s) => ({
          broadcasts: [b, ...s.broadcasts],
          notifications: [n, ...s.notifications].slice(0, 100),
        }));
      },
      adminRollbackModel: (model) => set((s) => ({ audit: [...s.audit, { id: uid('a'), actor: 'ADMIN-Ω', action: 'Model rollback', detail: model, ts: Date.now() }].slice(-500) })),
      adminToggleFlag: (model) => set((s) => ({
        modelFlags: { ...s.modelFlags, [model]: { ...s.modelFlags[model], enabled: !s.modelFlags[model]?.enabled } },
      })),
      setEmergencyShutdown: (v) => set({ emergencyShutdown: v }),
      logAudit: (actor, action, detail, userId) => set((s) => ({
        audit: [...s.audit, { id: uid('a'), actor, action, detail, ts: Date.now(), userId }].slice(-500),
      })),
    }),
    {
      name: 'darksight-db',
      version: 2,
      // v2: repair admin accounts seeded by v1 (hash computed with a mismatched salt)
      migrate: (state: any) => ({
        ...state,
        users: (state?.users || []).map((u: User) => (u.role === 'admin' ? { ...u, passHash: '' } : u)),
      }),
      onRehydrateStorage: () => (state) => {
        if (state && !state.users.some((u) => u.role === 'admin')) {
          // will be seeded on first login attempt
        }
      },
    }
  )
);

// Convenience selectors
export function currentUser(s: DSState): User | null {
  return s.users.find((u) => u.id === s.currentUserId) || null;
}
export function userSettings(s: DSState, userId: string | null): Settings {
  return (userId && s.settings[userId]) || DEFAULT_SETTINGS;
}
export function userUsage(s: DSState, userId: string | null): Usage {
  return (userId && s.usage[userId]) || freshUsage();
}
