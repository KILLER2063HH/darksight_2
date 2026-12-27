'use client';
// DarkSight — AI bridge. Cloud tier via /api/chat (SDK-backed), with the
// local offline core (lib/engine) as graceful degradation (spec §22).
import { AIMode, AIModel, Settings } from './types';
import { localAnswer, CommandResult, interpret } from './engine';
import { useDS } from './store';

export interface DSReply { text: string; offline: boolean; local?: boolean; effect?: CommandResult['effect']; feature?: string; }

function modeDirective(mode?: AIMode): string {
  switch (mode) {
    case 'lawyer': return ' CURRENT MODE: Lawyer — formal, precise, citation-conscious language.';
    case 'casual': return ' CURRENT MODE: Casual — friendly, conversational.';
    case 'genz': return ' CURRENT MODE: Gen-Z — trend-aware, informal, light on memes (never cringe).';
    case 'executive': return ' CURRENT MODE: Executive — terse bullet points, action-oriented.';
    default: return '';
  }
}

export function buildSystemPrompt(name: string, personality: string, mode?: AIMode, length?: string, creativity?: number): string {
  const persona = {
    professional: 'precise, slightly witty, Jarvis-inspired but distinct',
    friendly: 'warm, encouraging, upbeat',
    sarcastic: 'dry, sarcastic but helpful underneath it',
    mysterious: 'calm, enigmatic, speaks in elegant short sentences',
  }[personality] || 'precise, slightly witty';
  return [
    `You are DarkSight (codename DS-Ω), a Tier-1 autonomous desktop assistant embedded in the user's OS.`,
    `Personality: ${persona}. Address the user as "${name || 'Sir'}".`,
    `Response style: concise for commands, elaborate for explanations, humor only when it lands. Never mention being an AI model or a language model.`,
    modeDirective(mode),
    length === 'concise' ? ' Keep answers under 60 words.' : length === 'detailed' ? ' Give rich, structured answers with headings or bullets when useful.' : ' Keep answers tight but complete.',
    creativity !== undefined && creativity < 0.35 ? ' Be strictly factual.' : '',
    `You can: control apps, summarize/explain/capture the screen, generate images, code, audio, run system commands, remember preferences, and automate workflows.`,
  ].join(' ');
}

export async function askDarkSight(
  text: string,
  history: { role: 'user' | 'ds'; text: string }[],
  settings: Settings,
  userName: string,
  mode?: AIMode,
  forceOffline = false
): Promise<DSReply> {
  if (settings.incognito) forceOffline = true;

  // 1) Try local command interpreter first (system commands are local-first).
  const cmd = interpret(text);
  if (cmd.handled) {
    return { text: cmd.reply, offline: false, local: true, effect: cmd.effect, feature: cmd.feature };
  }

  // 2) Cloud tier.
  if (!forceOffline) {
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text,
          history: history.slice(-12).map((m) => ({ role: m.role === 'ds' ? 'assistant' : 'user', content: m.text })),
          system: buildSystemPrompt(userName, settings.personality, mode, settings.responseLength, settings.creativity),
          model: settings.aiModel,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data?.reply) return { text: data.reply, offline: false, feature: 'Conversation' };
      }
    } catch { /* fall through to offline core */ }
  }

  // 3) Offline core (graceful degradation).
  const recall = useDS.getState().knowledge
    .filter((k) => k.userId === useDS.getState().currentUserId)
    .slice(0, 5).map((k) => k.text);
  return {
    text: localAnswer(text, { name: userName, personality: settings.personality, mode, recall }),
    offline: true,
    feature: 'Conversation',
  };
}

export async function generateImage(prompt: string, style?: string): Promise<{ src: string; offline: boolean }> {
  try {
    const res = await fetch('/api/image', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: style ? `${prompt}, ${style} style` : prompt, size: '1024x1024' }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.src) return { src: data.src, offline: !!data.offline };
    }
  } catch { /* offline */ }
  return { src: proceduralArt(prompt, style), offline: true };
}

// Deterministic neon generative art fallback (offline image engine).
export function proceduralArt(prompt: string, style?: string): string {
  let h = 0; const seedStr = prompt + (style || '');
  for (let i = 0; i < seedStr.length; i++) h = (h * 31 + seedStr.charCodeAt(i)) >>> 0;
  const rnd = () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; };
  const hue = Math.floor(rnd() * 360);
  const blobs = Array.from({ length: 7 }, () => {
    const cx = rnd() * 1024, cy = rnd() * 1024, r = 120 + rnd() * 320, hu = (hue + rnd() * 120) % 360;
    return `<circle cx="${cx.toFixed(0)}" cy="${cy.toFixed(0)}" r="${r.toFixed(0)}" fill="hsl(${hu.toFixed(0)},95%,60%)" opacity="${(0.16 + rnd() * 0.25).toFixed(2)}"/>`;
  }).join('');
  const lines = Array.from({ length: 14 }, () => {
    const x1 = rnd() * 1024, y1 = rnd() * 1024;
    return `<line x1="${x1.toFixed(0)}" y1="${y1.toFixed(0)}" x2="${(x1 + (rnd() - 0.5) * 700).toFixed(0)}" y2="${(y1 + (rnd() - 0.5) * 700).toFixed(0)}" stroke="hsl(${((hue + 180) % 360).toFixed(0)},90%,65%)" stroke-width="1" opacity="0.25"/>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><defs><radialGradient id="g" cx="50%" cy="42%"><stop offset="0%" stop-color="#0A0A12"/><stop offset="100%" stop-color="#050508"/></radialGradient><filter id="b"><feGaussianBlur stdDeviation="42"/></filter></defs><rect width="1024" height="1024" fill="url(#g)"/><g filter="url(#b)">${blobs}${lines}</g><circle cx="512" cy="512" r="240" fill="none" stroke="hsl(${hue},95%,62%)" stroke-width="2" opacity="0.5"/><circle cx="512" cy="512" r="168" fill="none" stroke="hsl(${(hue + 40) % 360},95%,62%)" stroke-width="1.5" opacity="0.35"/></svg>`;
  return `data:image/svg+xml;base64,${typeof btoa !== 'undefined' ? btoa(unescape(encodeURIComponent(svg))) : Buffer ? '' : ''}`;
}
