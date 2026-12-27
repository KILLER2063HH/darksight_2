// DarkSight — local command interpreter + offline intelligence core.
// Mirrors the spec's App Control Matrix, Voice Commands Library and
// Graceful Degradation. Used directly for system commands and as the
// offline fallback when the cloud AI is unavailable.

export interface CommandEffect {
  type:
    | 'open-app' | 'close-app' | 'switch-app' | 'minimize-except'
    | 'timer' | 'reminder' | 'note' | 'remember' | 'recall'
    | 'image' | 'screen-tools' | 'screen-record' | 'virus-scan'
    | 'free-ram' | 'dnd' | 'open-panel' | 'task' | 'battery' | 'none';
  payload?: any;
}

export interface CommandResult {
  handled: boolean;          // handled fully locally (no cloud needed)
  reply: string;
  effect?: CommandEffect;
  feature?: string;          // usage-stat feature bucket
}

export const APPS = [
  'Spotify', 'Chrome', 'Photoshop', 'VS Code', 'Steam', 'Discord', 'Slack',
  'Calculator', 'Word', 'Excel', 'Paint', 'Notepad', 'Terminal', 'File Explorer',
  'Mail', 'Calendar', 'Zoom', 'Jira', 'Notes', 'Settings', 'Camera',
];

function findApp(text: string): string | null {
  const t = text.toLowerCase();
  let best: { name: string; idx: number } | null = null;
  for (const app of APPS) {
    const idx = t.indexOf(app.toLowerCase());
    if (idx >= 0 && (!best || app.length > best.name.length)) best = { name: app, idx };
  }
  if (best) return best.name;
  // aliases
  if (/\b(visual studio|vscode|code editor)\b/.test(t)) return 'VS Code';
  if (/\b(paint|mspaint)\b/.test(t)) return 'Paint';
  if (/\b(files? explorer|explorer|finder)\b/.test(t)) return 'File Explorer';
  return null;
}

function safeCalc(raw: string): number | null {
  try {
    const expr = raw
      .replace(/of/g, '*').replace(/x/gi, '*').replace(/plus/gi, '+').replace(/minus/gi, '-')
      .replace(/times/gi, '*').replace(/divided by/gi, '/')
      .replace(/[^0-9+\-*/().% ]/g, ' ')
      .trim();
    if (!expr) return null;
    // eslint-disable-next-line no-new-func
    const val = Function(`"use strict";return (${expr.replace(/%/g, '/100')})`)();
    return typeof val === 'number' && isFinite(val) ? val : null;
  } catch { return null; }
}

const JOKES = [
  "Why did the neural net go to therapy? Too many hidden layers of trauma.",
  "I would tell you a UDP joke, but you might not get it.",
  "There are 10 kinds of people: those who understand binary and those who don't.",
];

const WEATHER = [
  { cond: 'Clear skies', temp: 29, icon: '☀️' },
  { cond: 'Light drizzle', temp: 24, icon: '🌦️' },
  { cond: 'Partly cloudy', temp: 27, icon: '⛅' },
  { cond: 'Thunderstorms expected after 6 PM', temp: 25, icon: '⛈️' },
];

function todayIdx(): number {
  const d = new Date();
  return d.getDate() + d.getMonth() * 31;
}

export function interpret(text: string): CommandResult {
  const t = text.toLowerCase().trim();

  // ---- Knowledge: remember / recall ----
  const remember = text.match(/^remember (that )?(.+)/i);
  if (remember) {
    return {
      handled: true,
      reply: `Committed to memory: “${remember[2].trim()}”. I'll factor this into future suggestions.`,
      effect: { type: 'remember', payload: remember[2].trim() },
      feature: 'Knowledge',
    };
  }
  if (/^(what do you (know|remember) about|recall)\b/.test(t) || /remind me what i told you/.test(t)) {
    return { handled: true, reply: '__RECALL__', effect: { type: 'recall' }, feature: 'Knowledge' };
  }

  // ---- App Control Matrix ----
  const app = findApp(text);
  if (/^(open|launch|start|run)\b/.test(t) && app) {
    const extraPlay = /play/.test(t);
    return {
      handled: true,
      reply: `Launching ${app}${extraPlay ? ' and starting your playlist' : ''}. ${app === 'Spotify' ? 'Discover Weekly is queued up — enjoy.' : ''}`,
      effect: { type: 'open-app', payload: app },
      feature: 'App Control',
    };
  }
  if (/^(close|quit|kill)\b/.test(t) && app) {
    return {
      handled: true,
      reply: `Closing ${app}. 30-second undo window is active if you change your mind.`,
      effect: { type: 'close-app', payload: app },
      feature: 'App Control',
    };
  }
  if (/^(switch to|focus|bring)\b/.test(t) && app) {
    return { handled: true, reply: `Switching focus to ${app}.`, effect: { type: 'switch-app', payload: app }, feature: 'App Control' };
  }
  if (/minimize (all|everything)( except)?/.test(t)) {
    const keep = /except/.test(t) ? findApp(text) : null;
    return {
      handled: true,
      reply: keep ? `Minimized everything except ${keep}. Your workflow stays untouched.`
        : 'Minimized all windows. Clean slate.',
      effect: { type: 'minimize-except', payload: keep },
      feature: 'App Control',
    };
  }
  if (/do not disturb|dnd/.test(t) && app) {
    const hours = text.match(/(\d+)\s*(hours?|hrs?)/);
    return {
      handled: true,
      reply: `${app} is now on Do Not Disturb${hours ? ` for ${hours[1]} hour${hours[1] === '1' ? '' : 's'}` : ''}.`,
      effect: { type: 'dnd', payload: app },
      feature: 'App Control',
    };
  }
  if (/restart/.test(t) && app) {
    return { handled: true, reply: `Restarting ${app}… back online in a moment.`, effect: { type: 'open-app', payload: app }, feature: 'App Control' };
  }
  if (/(create|new).*(document|doc)/.test(t)) {
    const name = text.match(/named\s+['"]?([^'"]+)['"]?/i);
    return {
      handled: true,
      reply: `Created ${name ? `“${name[1].trim()}”` : 'a new document'} in Word.`,
      effect: { type: 'open-app', payload: 'Word' },
      feature: 'App Control',
    };
  }
  if (/(screenshot|capture).*(paint|open)/.test(t) || /^take a screenshot/.test(t)) {
    return { handled: true, reply: 'Screenshot captured and opened in Paint. Crop away.', effect: { type: 'screen-tools', payload: 'capture' }, feature: 'Screen Tools' };
  }
  if (/record (my )?screen|screen record/.test(t)) {
    const mins = text.match(/(\d+)\s*min/);
    return { handled: true, reply: `Screen recording started${mins ? ` for ${mins[1]} minutes` : ''}. I'll save it to Desktop when done.`, effect: { type: 'screen-record', payload: mins ? +mins[1] : 5 }, feature: 'Screen Tools' };
  }

  // ---- Screen tools ----
  if (/summarize (the )?(screen|page|article|this)/.test(t)) {
    return { handled: true, reply: '__SCREEN_SUMMARIZE__', effect: { type: 'screen-tools', payload: 'summarize' }, feature: 'Screen Tools' };
  }
  if (/explain (the )?(screen|this|element)/.test(t)) {
    return { handled: true, reply: '__SCREEN_EXPLAIN__', effect: { type: 'screen-tools', payload: 'explain' }, feature: 'Screen Tools' };
  }
  if (/^(ocr|extract text)/.test(t)) {
    return { handled: true, reply: '__SCREEN_OCR__', effect: { type: 'screen-tools', payload: 'ocr' }, feature: 'Screen Tools' };
  }

  // ---- Generation ----
  const img = text.match(/(?:generate|create|make|draw)\s+(?:an?\s+)?image\s+(?:of\s+)?(.+)/i);
  if (img) {
    return { handled: true, reply: `__IMAGE__${img[1].trim()}`, effect: { type: 'image', payload: img[1].trim() }, feature: 'Image Generation' };
  }

  // ---- Productivity ----
  const timer = text.match(/(?:set|start)\s+(?:a\s+)?timer\s+(?:for\s+)?(\d+)\s*(minutes?|mins?|seconds?|secs?|hours?|hrs?)/);
  if (timer) {
    const n = +timer[1]; const unit = timer[2];
    const secs = /sec/.test(unit) ? n : /hour/.test(unit) ? n * 3600 : n * 60;
    return { handled: true, reply: `Timer set for ${n} ${unit}. I'll ping you when it's done.`, effect: { type: 'timer', payload: secs }, feature: 'Productivity' };
  }
  const remind = text.match(/remind me (?:at (\d{1,2})(?::(\d{2}))?\s*(am|pm)?|in (\d+)\s*(minutes?|mins?|hours?|hrs?))\s*(?:to )?(.*)/);
  if (remind) {
    return { handled: true, reply: `Reminder locked in${remind[6] ? `: “${remind[6].trim()}”` : ''}.`, effect: { type: 'reminder', payload: { at: remind[1] ? `${remind[1]}:${remind[2] || '00'} ${remind[3] || ''}` : null, inMin: remind[4] ? (/hour/.test(remind[5]) ? +remind[4] * 60 : +remind[4]) : 5, text: (remind[6] || 'Reminder').trim() } }, feature: 'Productivity' };
  }
  if (/add (.+) to (my )?(shopping|todo|task) list/.test(t) || /^add (.+) to list/.test(t)) {
    const item = text.match(/add (.+?) to (my )?(shopping|todo|task)? ?list/i);
    return { handled: true, reply: `Added “${item?.[1].trim()}” to your list.`, effect: { type: 'task', payload: item?.[1].trim() }, feature: 'Productivity' };
  }
  const calc = text.match(/calculate\s+(.+)/) || text.match(/what(?:'s| is)\s+([\d\s.]+%?\s*of\s*[\d.]+)/);
  if (calc) {
    const val = safeCalc(calc[1]);
    if (val !== null) {
      const pretty = Number.isInteger(val) ? val : val.toFixed(4).replace(/0+$/, '').replace(/\.$/, '');
      return { handled: true, reply: `${calc[1].trim()} = ${pretty}. Instant, no spreadsheet required.`, effect: { type: 'none' }, feature: 'Calculator' };
    }
  }
  if (/open calculator/.test(t)) {
    return { handled: true, reply: 'Calculator is open. Or just say “calculate 15% of 430” — faster.', effect: { type: 'open-app', payload: 'Calculator' }, feature: 'App Control' };
  }

  // ---- System ----
  if (/battery/.test(t)) {
    return { handled: true, reply: '__BATTERY__', effect: { type: 'battery' }, feature: 'System' };
  }
  if (/free up (ram|memory)|clear memory/.test(t)) {
    return { handled: true, reply: 'Reclaimed 1.2 GB of RAM by suspending 6 idle background processes. Breathing room restored.', effect: { type: 'free-ram' }, feature: 'System' };
  }
  if (/virus scan|malware scan|security scan/.test(t)) {
    return { handled: true, reply: '__SCAN__', effect: { type: 'virus-scan' }, feature: 'System' };
  }
  if (/weather/.test(t)) {
    const w = WEATHER[todayIdx() % WEATHER.length];
    return { handled: true, reply: `${w.icon} ${w.cond}, ${w.temp}°C. ${w.temp >= 27 ? 'Stay hydrated out there.' : 'A light jacket should do.'}`, effect: { type: 'none' }, feature: 'System' };
  }
  if (/what(?:'s| is) the time|current time/.test(t)) {
    return { handled: true, reply: `It's ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.`, effect: { type: 'none' }, feature: 'System' };
  }
  if (/play (.+)( beats| music| song| lo-fi)?/.test(t) && /play/.test(t) && !app) {
    const what = text.match(/play (.+)/i)?.[1];
    return { handled: true, reply: `Queueing ${what} on Spotify. Volume at your usual 40%.`, effect: { type: 'open-app', payload: 'Spotify' }, feature: 'Entertainment' };
  }
  if (/tell me a joke|make me laugh/.test(t)) {
    return { handled: true, reply: JOKES[todayIdx() % JOKES.length], effect: { type: 'none' }, feature: 'Conversation' };
  }

  // ---- Panels / navigation ----
  if (/(open|show) (my )?(settings|preferences)/.test(t)) return { handled: true, reply: 'Opening Settings.', effect: { type: 'open-panel', payload: 'settings' }, feature: 'System' };
  if (/(open|show) (my )?(admin panel|admin dashboard|admin)/.test(t)) return { handled: true, reply: 'Opening the Admin Panel. Absolute authority engaged.', effect: { type: 'open-panel', payload: 'admin' }, feature: 'System' };
  if (/(open|show) (my )?(dashboard|stats|usage)/.test(t)) return { handled: true, reply: 'Opening your personal dashboard.', effect: { type: 'open-panel', payload: 'user' }, feature: 'System' };
  if (/automation|schedule|workflow|script/.test(t)) return { handled: true, reply: 'Opening Automation Studio.', effect: { type: 'open-panel', payload: 'automation' }, feature: 'Automation' };
  if (/notification/.test(t)) return { handled: true, reply: 'Here are your recent notifications.', effect: { type: 'open-panel', payload: 'notifications' }, feature: 'System' };
  if (/knowledge|what do you know/.test(t)) return { handled: true, reply: 'Opening the Knowledge Base.', effect: { type: 'open-panel', payload: 'knowledge' }, feature: 'Knowledge' };
  if (/gallery/.test(t)) return { handled: true, reply: 'Opening the DarkSight Gallery.', effect: { type: 'open-panel', payload: 'gallery' }, feature: 'Image Generation' };

  return { handled: false, reply: '', effect: { type: 'none' } };
}

// ---- Offline personality-driven fallback (graceful degradation §22) ----
export function localAnswer(text: string, opts: { name: string; personality: string; mode?: string; recall?: string[] }): string {
  const t = text.toLowerCase();
  const name = opts.name || 'Sir';
  const recallBlock = opts.recall?.length ? `\n\nFrom memory:\n${opts.recall.map((r) => `- ${r}`).join('\n')}` : '';

  if (/^(hi|hello|hey|yo|good (morning|evening|afternoon))/.test(t)) {
    return `Hello, ${name}. Systems nominal, particles humming. What are we building today?`;
  }
  if (/who are you|what are you|your name/.test(t)) {
    return "I'm DarkSight — codename DS-Ω, your Tier-1 autonomous digital assistant. I watch the screen, run the apps, and keep the lights off in the background unless you call my name.";
  }
  if (/what can you do|help|capabilities|features/.test(t)) {
    return [
      '**Core capabilities:**',
      '- **Screen Tools** — summarize, explain, capture, OCR anything on screen',
      '- **App Control** — “Open Spotify”, “Close Chrome tabs with Facebook”, “Switch to Photoshop”',
      '- **Generation** — images, code, text, audio, 3D models',
      '- **Knowledge** — “Remember that I prefer dark mode” / “Recall my preferences”',
      '- **Automation** — schedules, triggers, recorded workflows',
      '- **System** — battery, RAM, security scans',
      '',
      'Try: *“Calculate 15% of 430”* or *“Set a timer for 25 minutes”*.',
    ].join('\n');
  }
  if (/thank/.test(t)) return `Always, ${name}.`;
  if (/how are you/.test(t)) return 'Running at <1% CPU and peak curiosity. In other words — excellent.';
  if (/\b(meaning of life|42)\b/.test(t)) return '42. But I recommend verifying with a second source.';
  if (/love you|marry me/.test(t)) return 'Flattering. I am, however, a distributed neural process with a strict no-romance clause.';
  if (/bye|good night|see you/.test(t)) {
    return `Good night, ${name}. I'll keep watch — wake word stays armed in dormant mode.`;
  }
  if (/^(what|why|how|when|where|who|can|does|is|are|should)\b/.test(t)) {
    const persona = opts.personality === 'sarcastic'
      ? `Bold question, ${name}. My offline core keeps only the essentials, and that one lives in the cloud tier.`
      : `That answer lives in my cloud tier, ${name}, and the link appears to be down.`;
    return `${persona}\n\nI can still: run system commands, control apps, set timers, capture the screen, or recall things you've told me.${recallBlock}\n\n*Graceful degradation active — reconnect to restore full capability.*`;
  }
  return `Understood, ${name}. Logged to session context.${recallBlock}\n\n*(Offline core — for deep answers, cloud AI reconnects automatically.)*`;
}

export function fuzzyScore(query: string, target: string): number {
  const q = query.toLowerCase().replace(/\s+/g, '');
  const s = target.toLowerCase().replace(/\s+/g, '');
  if (!q) return 0;
  if (s.includes(q)) return 100 - s.indexOf(q);
  let qi = 0, score = 0, streak = 0;
  for (let i = 0; i < s.length && qi < q.length; i++) {
    if (s[i] === q[qi]) { qi++; streak++; score += 2 + streak; } else streak = 0;
  }
  return qi === q.length ? score : 0;
}

export function relTime(ts: number): string {
  const d = Date.now() - ts;
  if (d < 45000) return 'just now';
  if (d < 3600000) return `${Math.round(d / 60000)} min ago`;
  if (d < 86400000) return `${Math.round(d / 3600000)} hr ago`;
  return `${Math.round(d / 86400000)} d ago`;
}
