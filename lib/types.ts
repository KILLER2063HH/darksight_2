// DarkSight — Core types (per DarkSight-Specification)
export type Role = 'admin' | 'user';
export type Tier = 'free' | 'pro' | 'enterprise';
export type OrbState =
  | 'dormant' | 'idle' | 'listening' | 'processing'
  | 'speaking' | 'alert' | 'success' | 'error';
export type AIMode = 'default' | 'lawyer' | 'casual' | 'genz' | 'executive';
export type AIModel = 'deepseek' | 'qwen' | 'claude';

export interface Device {
  id: string;
  name: string;
  lastSeen: number;
  current?: boolean;
}

export interface User {
  id: string;
  username: string;
  email: string;
  passHash: string;
  salt: string;
  role: Role;
  tier: Tier;
  active: boolean;
  createdAt: number;
  preferredName?: string;
  avatarHue?: number;
  onboarded?: boolean;
  security?: { totp: boolean; sms: boolean; hwkey: boolean; biometric: boolean };
  devices?: Device[];
}

export interface ChatMessage {
  id: string;
  userId: string;
  role: 'user' | 'ds';
  text: string;
  ts: number;
  mode?: AIMode;
  model?: AIModel;
  imageUrl?: string;
  meta?: string;
}

export interface DSNotification {
  id: string;
  userId: string | 'all';
  title: string;
  body: string;
  ts: number;
  read?: boolean;
  app?: string;
  intent?: 'info' | 'proactive' | 'security' | 'success' | 'warning' | 'broadcast';
  actions?: string[];
}

export interface Usage {
  queriesDay: number; queriesWeek: number; queriesMonth: number; queriesAll: number;
  tokens: number;
  imagesDay: number; imagesAll: number;
  voiceSecs: number;
  screenCaptures: number;
  appsControlled: number;
  automations: number;
  features: Record<string, number>;
  timeSavedMin: number;
  dayStamp: string; weekStamp: string; monthStamp: string;
}

export interface Automation {
  id: string;
  userId: string;
  name: string;
  type: 'cron' | 'trigger' | 'conditional' | 'recorded';
  trigger: string;
  script: string;
  enabled: boolean;
  createdAt: number;
  lastRun?: number;
}

export interface KnowledgeEntry {
  id: string; userId: string; text: string; ts: number; tag?: string;
}

export interface AuditEntry {
  id: string; userId?: string; actor: string; action: string; detail?: string; ts: number;
}

export interface LoginEvent {
  id: string; email: string; ok: boolean; ts: number; ip: string; location: string; device: string;
}

export interface GeneratedImage {
  id: string; userId: string; prompt: string; src: string; ts: number; style?: string;
}

export interface Broadcast {
  id: string; from: string; title: string; body: string; ts: number;
  level: 'info' | 'warn' | 'critical';
}

export interface TaskItem { id: string; text: string; done: boolean; ts: number; }

export interface Settings {
  language: string;
  startup: boolean;
  wakeWord: boolean;
  wakePrimary: string;
  wakeSecondary: string;
  sensitivity: 'low' | 'medium' | 'high' | 'always';
  voiceName: string;
  rate: number;          // 0.5 – 2.0
  pitchShift: number;    // -20 .. +20 (percent)
  whisperMode: boolean;
  ambientHum: boolean;
  orbSize: number;       // 32 – 128
  orbPos: { x: number; y: number }; // fraction of viewport 0..1
  animIntensity: number; // 0 – 2
  orbTransparency: number; // 0.3 – 1
  dataRetention: string; // '1 day' | '7 days' | '30 days' | '1 year' | 'forever'
  screenCaptureAllowed: boolean;
  cloudSync: boolean;
  incognito: boolean;
  aiModel: AIModel;
  creativity: number;    // 0 – 1
  responseLength: 'concise' | 'balanced' | 'detailed';
  personality: 'professional' | 'friendly' | 'sarcastic' | 'mysterious';
  proactive: 'aggressive' | 'normal' | 'minimal';
  blacklistedApps: string[];
  experimental: { ar: boolean; health: boolean; multiUser: boolean; smartHome: boolean };
  developer: { api: boolean; debug: boolean; webhooks: boolean };
}

export const DEFAULT_SETTINGS: Settings = {
  language: 'English (US)',
  startup: true,
  wakeWord: true,
  wakePrimary: 'Hey DarkSight',
  wakeSecondary: 'Omega',
  sensitivity: 'medium',
  voiceName: '',
  rate: 1.0,
  pitchShift: 0,
  whisperMode: false,
  ambientHum: false,
  orbSize: 64,
  orbPos: { x: 0.97, y: 0.06 },
  animIntensity: 1,
  orbTransparency: 1,
  dataRetention: '30 days',
  screenCaptureAllowed: false,
  cloudSync: false,
  incognito: false,
  aiModel: 'deepseek',
  creativity: 0.6,
  responseLength: 'balanced',
  personality: 'professional',
  proactive: 'normal',
  blacklistedApps: ['Banking App'],
  experimental: { ar: false, health: false, multiUser: false, smartHome: false },
  developer: { api: false, debug: false, webhooks: false },
};

export const TIERS: Record<Tier, {
  label: string; queries: string; images: string; voice: string; extras: string;
}> = {
  free: {
    label: 'Free', queries: '100 queries/day', images: '10 image generations/day',
    voice: 'Basic voice', extras: '—',
  },
  pro: {
    label: 'Pro', queries: 'Unlimited queries', images: '100 images/day',
    voice: 'Premium voices', extras: 'Custom orb themes',
  },
  enterprise: {
    label: 'Enterprise', queries: 'Everything unlimited', images: 'Unlimited images',
    voice: 'All voices + cloning', extras: 'Team management + API access',
  },
};

export const FREE_QUERIES_PER_DAY = 100;
export const FREE_IMAGES_PER_DAY = 10;
