// DarkSight — security utilities (client-side demo grade).
// Production would use Argon2id server-side (spec §User Panel); here we use
// salted SHA-256 via WebCrypto with a JS fallback when crypto.subtle is absent.

const enc = new TextEncoder();

function fnv1a(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  // widen
  let h2 = 0x1b873593;
  for (let i = str.length - 1; i >= 0; i--) {
    h2 ^= str.charCodeAt(i) ^ i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return (h.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0')).repeat(4);
}

export async function sha256(text: string): Promise<string> {
  try {
    if (typeof crypto !== 'undefined' && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', enc.encode(text));
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0')).join('');
    }
  } catch { /* fall through */ }
  return fnv1a(text);
}

export function randomSalt(): string {
  const arr = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) crypto.getRandomValues(arr);
  else for (let i = 0; i < arr.length; i++) arr[i] = Math.floor(Math.random() * 256);
  return Array.from(arr).map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function hashPassword(password: string, salt: string): Promise<string> {
  return sha256(`darksight::${salt}::${password}`);
}

export function genCode(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

export interface PwStrength { level: 'weak' | 'medium' | 'strong' | 'unbreakable'; score: number; }

export function passwordStrength(pw: string): PwStrength {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (pw.length >= 16 && score >= 4) score++;
  if (score <= 2) return { level: 'weak', score };
  if (score === 3) return { level: 'medium', score };
  if (score === 4) return { level: 'strong', score };
  return { level: 'unbreakable', score };
}

export function validNewPassword(pw: string): boolean {
  return pw.length >= 12 && /[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw) && /[^A-Za-z0-9]/.test(pw);
}

// ---- Device / environment fingerprint (demo-grade) ----
export function deviceName(): string {
  if (typeof navigator === 'undefined') return 'Unknown device';
  const ua = navigator.userAgent;
  const os = /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'macOS'
    : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS'
    : /Linux/.test(ua) ? 'Linux' : 'Web';
  const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome'
    : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  return `${br} on ${os}`;
}

let cachedIp: string | null = null;
export function pseudoIp(): string {
  if (cachedIp) return cachedIp;
  if (typeof localStorage !== 'undefined') {
    const saved = localStorage.getItem('darksight-ip');
    if (saved) { cachedIp = saved; return cachedIp; }
    const ip = `103.${Math.floor(Math.random() * 200 + 10)}.${Math.floor(Math.random() * 250 + 10)}.${Math.floor(Math.random() * 250 + 10)}`;
    localStorage.setItem('darksight-ip', ip);
    cachedIp = ip;
    return ip;
  }
  return '10.0.0.1';
}

const LOCATIONS = ['Mumbai, India', 'Bengaluru, India', 'Delhi, India', 'Hyderabad, India', 'Pune, India'];
export function pseudoLocation(ip: string): string {
  let h = 0; for (let i = 0; i < ip.length; i++) h = (h * 31 + ip.charCodeAt(i)) >>> 0;
  return LOCATIONS[h % LOCATIONS.length];
}

export function timeLeft(expiry: number): string {
  const ms = expiry - Date.now();
  if (ms <= 0) return 'expired';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return `${m}m ${s}s`;
}
