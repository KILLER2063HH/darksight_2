'use client';
// DarkSight — Main application orchestrator.
// Wires the orb, dashboard, chat, panels, voice pipeline, proactive engine,
// tray, palette, notifications, effects (spec §3–§18).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDS, currentUser, userSettings } from '@/lib/store';
import { AIMode, AIModel, DSNotification, OrbState, Settings } from '@/lib/types';
import { askDarkSight, generateImage } from '@/lib/ai';
import { FloatingOrb, ModMenu } from './Orb';
import { Dashboard, AppLauncher } from './Dashboard';
import { Chat } from './Chat';
import { CommandPalette, NotificationCenter, ScreenTools, SystemTray, VoiceHUD, QuickSettings, PaletteCmd } from './Overlays';
import { SettingsPanel } from './SettingsPanel';
import { AdminPanel } from './AdminPanel';
import { UserPanel } from './UserPanel';
import { AutomationPanel, KnowledgePanel, GalleryPanel, AboutModal } from './Panels';
import { Icon } from './Icons';
import { User } from '@/lib/types';
import { uid } from '@/lib/security';

type Toast = { id: string; kind: 'ok' | 'err' | 'info'; text: string; actionLabel?: string; actionCb?: () => void };
type PanelId = null | 'settings' | 'admin' | 'user' | 'automation' | 'knowledge' | 'gallery' | 'about' | 'launcher'
  | 'screen:summarize' | 'screen:explain' | 'screen:capture' | 'screen:ocr';

interface SR { lang?: string; continuous?: boolean; interimResults?: boolean; onresult?: (e: any) => void; onend?: () => void; onerror?: (e: any) => void; start: () => void; stop: () => void; }

function getSR(): any {
  if (typeof window === 'undefined') return null;
  return (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition || null;
}

export function MainApp({ user, onLogout }: { user: User; onLogout: () => void }) {
  const s = useDS();
  const settings = userSettings(s, user.id);
  const usage = s.usage[user.id];
  const patch = (p: Partial<Settings>) => s.updateSettings(user.id, p);

  const [view, setView] = useState<'dashboard' | 'chat'>('dashboard');
  const [panel, setPanel] = useState<PanelId>(null);
  const [settingsSec, setSettingsSec] = useState<string>('general');
  const [modMenu, setModMenu] = useState<{ clientX: number; clientY: number } | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [thinking, setThinking] = useState(false);
  const [flash, setFlash] = useState<OrbState | null>(null);
  const [faded, setFaded] = useState(false);
  const [voiceMode, setVoiceMode] = useState(true);
  const [mode, setMode] = useState<AIMode>('default');
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [recent, setRecent] = useState<string[]>([]);
  const [chatSeed, setChatSeed] = useState<string | null>(null);
  const [load, setLoad] = useState({ cpu: 6, ram: 30 });
  const lastActivity = useRef(Date.now());
  const lastProactive = useRef(Date.now());
  const pending = useRef<{ text: string; mode: AIMode } | null>(null);
  const ptt = useRef<SR | null>(null);
  const wake = useRef<SR | null>(null);
  const micDenied = useRef(false);
  const micToasted = useRef(false);
  const lastToast = useRef({ text: '', ts: 0 });

  const myMessages = useMemo(() => s.messages.filter((m) => m.userId === user.id), [s.messages, user.id]);
  const myNotifs = useMemo(() => s.notifications.filter((n) => n.userId === user.id || n.userId === 'all'), [s.notifications, user.id]);
  const unread = myNotifs.filter((n) => !n.read).length;

  // ---------- helpers ----------
  const toast = useCallback((kind: Toast['kind'], text: string, actionLabel?: string, actionCb?: () => void) => {
    const now = Date.now();
    if (lastToast.current.text === text && now - lastToast.current.ts < 2500) return; // dedupe
    lastToast.current = { text, ts: now };
    const id = uid('t');
    setToasts((ts) => [...ts.slice(-3), { id, kind, text, actionLabel, actionCb }]);
    setTimeout(() => setToasts((ts) => ts.filter((t) => t.id !== id)), 4200);
    if (kind === 'ok') { setFlash('success'); setTimeout(() => setFlash(null), 1100); }
    if (kind === 'err') { setFlash('error'); setTimeout(() => setFlash(null), 1100); }
  }, []);

  const speak = useCallback((raw: string) => {
    if (!voiceMode || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const clean = raw.replace(/```[\s\S]*?```/g, ' code block ').replace(/[*_#>`]/g, '').slice(0, 600);
      const u = new SpeechSynthesisUtterance(clean);
      u.rate = settings.rate;
      u.pitch = Math.max(0.5, Math.min(1.6, 1 + settings.pitchShift / 100 * 0.5));
      u.volume = settings.whisperMode ? 0.18 : 0.95;
      if (settings.voiceName) {
        const v = window.speechSynthesis.getVoices().find((x) => x.name === settings.voiceName);
        if (v) u.voice = v;
      }
      window.speechSynthesis.speak(u);
    } catch { /* silent */ }
  }, [voiceMode, settings]);

  const pushMessage = useCallback((role: 'user' | 'ds', text: string, extra?: Partial<{ imageUrl: string; meta: string }>) => {
    s.addMessage({ id: uid('m'), userId: user.id, role, text, ts: Date.now(), mode, model: settings.aiModel, ...extra });
  }, [s, user.id, mode, settings.aiModel]);

  // ---------- one-shot speech recognition (push-to-talk / orb click) ----------
  const startPTT = useCallback(() => {
    const SRc = getSR();
    if (!SRc) { toast('err', 'Speech recognition is unavailable in this browser — type instead.'); return; }
    if (micDenied.current) { if (!micToasted.current) { micToasted.current = true; toast('err', 'Microphone unavailable — voice input disabled. Typing works everywhere.'); } return; }
    try {
      if (ptt.current) { try { ptt.current.stop(); } catch { } }
      const r: SR = new SRc();
      r.continuous = false; r.interimResults = true; r.lang = 'en-US';
      r.onresult = (e: any) => {
        let txt = '';
        for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) txt += e.results[i][0].transcript;
        if (txt.trim()) setTranscript(txt.trim());
      };
      r.onend = () => {
        setListening(false);
        setTranscript((tr) => { if (tr.trim()) setTimeout(() => runCommandRef.current(tr.trim(), 'voice'), 60); return ''; });
      };
      r.onerror = (e: any) => {
        setListening(false);
        if (e.error === 'not-allowed') {
          micDenied.current = true;
          if (!micToasted.current) { micToasted.current = true; toast('err', 'Microphone unavailable — voice input disabled. Typing works everywhere.'); }
        }
        else if (e.error !== 'aborted') toast('info', 'Voice recognition hiccup — try again or type.');
      };
      ptt.current = r;
      setTranscript('');
      setListening(true);
      r.start();
    } catch { toast('err', 'Could not start the microphone.'); }
  }, [toast]);

  // ---------- wake word (continuous, local) ----------
  useEffect(() => {
    const SRc = getSR();
    if (!SRc || !settings.wakeWord || micDenied.current) return;
    let stopped = false;
    const boot = () => {
      if (stopped || micDenied.current) return;
      try {
        const r: SR = new SRc();
        r.continuous = true; r.interimResults = true; r.lang = 'en-US';
        const phrases = [settings.wakePrimary.toLowerCase(), 'hey darksight', 'dark sight', 'darksight', 'hey omega', 'omega', 'ds'];
        r.onresult = (e: any) => {
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const t = e.results[i][0].transcript.toLowerCase().trim();
            for (const p of phrases) {
              const idx = t.indexOf(p);
              if (idx >= 0) {
                const cmd = t.slice(idx + p.length).replace(/^[,.\s]+/, '');
                setFlash('listening');
                setTimeout(() => setFlash(null), 900);
                if (cmd.length > 2) { setTimeout(() => runCommandRef.current(cmd, 'voice-wake'), 60); }
                else { setListening(true); setTranscript('I am listening…'); setTimeout(() => { setListening(false); setTranscript(''); }, 3500); }
                return;
              }
            }
          }
        };
        r.onend = () => { if (!stopped && !micDenied.current) setTimeout(() => { try { r.start(); } catch { } }, 400); };
        r.onerror = (e: any) => {
          if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
            micDenied.current = true;
            stopped = true;
            if (!micToasted.current) { micToasted.current = true; toast('err', 'Microphone unavailable — wake word disabled. Typing and clicks work everywhere.'); }
          }
        };
        wake.current = r;
        r.start();
      } catch { /* unsupported */ }
    };
    boot();
    return () => { stopped = true; try { wake.current?.stop(); } catch { } wake.current = null; };
  }, [settings.wakeWord, settings.wakePrimary, settings.wakeSecondary]); // eslint-disable-line

  // ---------- command router ----------
  const runCommand = useCallback(async (text: string, source: 'text' | 'voice' | 'voice-wake' = 'text') => {
    lastActivity.current = Date.now();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel(); // barge-in
    setView('chat');
    setPaletteOpen(false);
    if (settings.incognito) toast('info', 'Incognito mode — nothing is logged or learned.');

    // usage limits (Free tier)
    const limit = s.track(user.id, 'Conversation', 'query');
    if (limit.limitHit === 'queries') {
      pushMessage('user', text);
      pushMessage('ds', 'You have hit the **Free tier limit of 100 queries/day**. Upgrade to Pro for unlimited queries — I can ping the admin, or you can change tier in Settings → Account.');
      toast('err', 'Free tier limit reached (100 queries/day).');
      return;
    }

    pushMessage('user', text);
    setThinking(true);
    const reply = await askDarkSight(text, myMessages.slice(-12).map((m) => ({ role: m.role, text: m.text })), settings, user.preferredName || user.username, mode);
    setThinking(false);

    let finalText = reply.text;
    let extra: { imageUrl?: string; meta?: string } = {
      meta: reply.local ? 'on-device command core' : reply.offline ? 'offline core — graceful degradation active' : `engine: ${settings.aiModel}${source !== 'text' ? ` · via ${source}` : ''}`,
    };
    const eff = reply.effect;

    // ---- effects ----
    if (finalText.startsWith('__RECALL__')) {
      const kb = s.knowledge.filter((k) => k.userId === user.id);
      finalText = kb.length
        ? `Here is everything I remember:\n${kb.map((k) => `- ${k.text}`).join('\n')}\n\n${kb.length} entries · stored locally, encrypted at rest.`
        : 'My knowledge base is empty so far. Say “Remember that …” to teach me your first preference.';
      s.track(user.id, 'Knowledge', 'query');
    }
    if (finalText.startsWith('__BATTERY__')) {
      let bat = 84, charging = false;
      try {
        const b = await (navigator as any).getBattery?.();
        if (b) { bat = Math.round(b.level * 100); charging = b.charging; }
      } catch { }
      finalText = `Battery at **${bat}%**${charging ? ' — charging' : ''}. ${bat <= 20 && !charging ? 'Shall I enable power saving mode?' : 'Plenty of runway.'}`;
    }
    if (finalText.startsWith('__SCAN__')) {
      finalText = 'Security scan running — checking downloads, URLs and running processes…';
      setTimeout(() => {
        const threats = Math.random() < 0.15 ? 1 : 0;
        s.notify({ userId: user.id, title: threats ? 'Malware quarantined' : 'Security scan complete', body: threats ? 'One suspicious file was found and quarantined before execution.' : 'No threats found. 214 files verified clean.', app: 'DarkSight', intent: threats ? 'warning' : 'success' });
        toast(threats ? 'err' : 'ok', threats ? 'Threat quarantined before execution.' : 'Scan complete — no threats found.');
      }, 2400);
    }
    const imgMatch = finalText.match(/^__IMAGE__(.+)/s);
    if (imgMatch) {
      const prompt = imgMatch[1].trim();
      const imgLimit = s.track(user.id, 'Image Generation', 'image');
      if (imgLimit.limitHit === 'images') {
        finalText = 'You have used all **10 free image generations for today**. Pro tier raises this to 100/day.';
      } else {
        finalText = `Generating: “${prompt}”`;
        generateImage(prompt).then((res) => {
          s.addImage({ id: uid('img'), userId: user.id, prompt, src: res.src, ts: Date.now() });
          s.addMessage({ id: uid('m'), userId: user.id, role: 'ds', text: prompt, ts: Date.now(), imageUrl: res.src, meta: res.offline ? 'offline procedural engine' : 'cloud image engine' });
          toast(res.offline ? 'info' : 'ok', res.offline ? 'Image ready (offline procedural engine).' : 'Image ready — saved to DarkSight Gallery.');
        });
      }
    }
    if (finalText.startsWith('__SCREEN_SUMMARIZE__') || finalText.startsWith('__SCREEN_EXPLAIN__') || finalText.startsWith('__SCREEN_OCR__')) {
      const m = finalText.startsWith('__SCREEN_SUMMARIZE__') ? 'screen:summarize' : finalText.startsWith('__SCREEN_EXPLAIN__') ? 'screen:explain' : 'screen:ocr';
      finalText = 'Opening the Screen Tools overlay. Frames stay on-device.';
      setTimeout(() => setPanel(m as PanelId), 350);
    }
    if (eff?.type === 'remember') s.addKnowledge(user.id, eff.payload, 'preference');
    if (eff?.type === 'timer') {
      const secs = eff.payload as number;
      setTimeout(() => {
        s.notify({ userId: user.id, title: 'Timer finished', body: 'Your timer just went off.', app: 'DarkSight', intent: 'info' });
        toast('ok', 'Timer finished.');
        speak('Timer finished.');
      }, secs * 1000);
    }
    if (eff?.type === 'reminder') {
      const p = eff.payload as { inMin: number; text: string };
      setTimeout(() => {
        s.notify({ userId: user.id, title: 'Reminder', body: p.text, app: 'DarkSight', intent: 'info' });
        toast('ok', `Reminder: ${p.text}`);
        speak(`Reminder: ${p.text}`);
      }, p.inMin * 60000);
    }
    if (eff?.type === 'task') s.addTask(user.id, eff.payload);
    if (eff?.type === 'open-app' || eff?.type === 'switch-app') {
      const app = eff.payload as string;
      if (settings.blacklistedApps.some((b) => app.toLowerCase().includes(b.toLowerCase()))) {
        finalText = `${app} is on your control blacklist (safety protocol). I will not touch it — remove it in Settings → Apps if that was a mistake.`;
      } else {
        s.track(user.id, 'App Control', 'app');
        toast('ok', `${app} launched`, 'UNDO', () => toast('info', 'Action undone — previous window state restored.'));
      }
    }
    if (eff?.type === 'close-app') {
      s.track(user.id, 'App Control', 'app');
      toast('ok', `${eff.payload} closed`, 'UNDO', () => toast('info', 'Action undone — app relaunched.'));
    }
    if (eff?.type === 'minimize-except') s.track(user.id, 'App Control', 'app');
    if (eff?.type === 'open-panel') setTimeout(() => openPanel(String(eff.payload)), 250);
    if (eff?.type === 'screen-record') {
      toast('ok', `Screen recording started (${eff.payload} min) — auto-saves to Desktop.`);
      setTimeout(() => s.notify({ userId: user.id, title: 'Screen recording saved', body: `${eff.payload}-minute capture saved to Desktop. Auto-zoom on clicks enabled.`, app: 'DarkSight', intent: 'success' }), (eff.payload as number) * 60000);
    }
    if (reply.feature && reply.feature !== 'Conversation') s.track(user.id, reply.feature, 'query');

    pushMessage('ds', finalText, extra);
    setRecent((r) => [text, ...r.filter((x) => x !== text)].slice(0, 8));
    speak(finalText);
  }, [s, user, settings, mode, myMessages, pushMessage, speak, toast]);

  const runCommandRef = useRef(runCommand);
  runCommandRef.current = runCommand;

  // ---------- panels ----------
  const openPanel = useCallback((p: string) => {
    lastActivity.current = Date.now();
    if (p.startsWith('settings')) {
      const sec = p.split('-')[1] || 'general';
      setSettingsSec(['general', 'voice', 'orb', 'privacy', 'ai', 'apps', 'shortcuts', 'account', 'advanced'].includes(sec) ? sec : 'general');
      setPanel('settings');
      return;
    }
    if (p === 'admin') { setPanel(user.role === 'admin' ? 'admin' : 'settings'); if (user.role !== 'admin') toast('err', 'Admin area requires the immutable admin credentials.'); else return; return; }
    const map: Record<string, PanelId> = { user: 'user', usage: 'user', automation: 'automation', knowledge: 'knowledge', gallery: 'gallery', about: 'about', notifications: null };
    if (p === 'notifications') { setNotifOpen(true); return; }
    if (map[p] !== undefined) { setPanel(map[p]); return; }
  }, [user.role, toast]);

  // ---------- mod menu actions ----------
  const modAction = useCallback((act: string, label: string) => {
    setModMenu(null);
    lastActivity.current = Date.now();
    if (act.startsWith('screen:')) { setPanel(act as PanelId); return; }
    if (act.startsWith('panel:')) { openPanel(act.slice(6)); return; }
    if (act === 'apps:launch' || act === 'apps:close' || act === 'apps:switch') { setPanel('launcher'); return; }
    if (act === 'gen:image') { setPanel('gallery'); return; }
    if (act === 'gen:code') { setView('chat'); setChatSeed('Write a Python script that renames all files in this folder with a date prefix'); return; }
    if (act === 'gen:text') { setView('chat'); setChatSeed('Draft a professional email requesting project feedback'); return; }
    if (act === 'gen:audio') { setPanel('gallery'); toast('info', 'Audio generation: music, sound effects and voice cloning live in the Generation engines (demo stub).'); return; }
    if (act === 'sys:updates') { toast('ok', 'DarkSight is up to date (v1.0.0). Background update check ran 2 min ago.'); return; }
    if (act === 'kb:search' || act === 'kb:recall' || act === 'kb:learn') { setPanel('knowledge'); return; }
    if (act === 'kb:remember') { setView('chat'); setChatSeed('Remember that '); return; }
    if (act === 'ds:status') {
      toast('ok', `All systems nominal · CPU ${Math.round(load.cpu)}% · RAM ${Math.round(load.ram)}% · uptime stable · privacy: local-first.`);
      return;
    }
    if (act === 'ds:about') { setPanel('about'); return; }
    if (act.startsWith('comm:')) {
      setView('chat');
      const seeds: Record<string, string> = { 'comm:email': 'Draft an email to ', 'comm:message': 'Message ', 'comm:call': 'Call ', 'comm:translate': 'Translate to French: ' };
      setChatSeed(seeds[act] || '');
      toast('info', 'Communication integrations are simulated in this build — I will draft the content.');
      return;
    }
    toast('info', `${label} — action routed.`);
  }, [openPanel, toast, load]);

  // ---------- keyboard ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      lastActivity.current = Date.now();
      if (e.ctrlKey && e.shiftKey && (e.code === 'Space' || e.key === ' ')) { e.preventDefault(); setPaletteOpen((v) => !v); return; }
      if (e.key === 'Escape') { setPaletteOpen(false); setNotifOpen(false); setQuickOpen(false); setModMenu(null); setPanel(null); return; }
      if (e.code === 'ControlRight') { e.preventDefault(); startPTT(); return; }
      setFaded(true);
    };
    const onKeyUp = (e: KeyboardEvent) => { if (e.key === 'Control') setFaded(false); };
    const onClick = () => { lastActivity.current = Date.now(); setFaded(false); };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('pointerdown', onClick);
    return () => { window.removeEventListener('keydown', onKey); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('pointerdown', onClick); };
  }, [startPTT]);

  // ---------- ambient hum ----------
  const humRef = useRef<{ ctx: AudioContext; osc: OscillatorNode; gain: GainNode } | null>(null);
  useEffect(() => {
    if (settings.ambientHum && !humRef.current) {
      try {
        const ctx = new (window as any).AudioContext();
        const osc = ctx.createOscillator(); const gain = ctx.createGain();
        osc.frequency.value = 55; gain.gain.value = 0.02;
        osc.connect(gain); gain.connect(ctx.destination); osc.start();
        humRef.current = { ctx, osc, gain };
      } catch { }
    } else if (!settings.ambientHum && humRef.current) {
      try { humRef.current.osc.stop(); humRef.current.ctx.close(); } catch { }
      humRef.current = null;
    }
  }, [settings.ambientHum]);

  // ---------- dormancy, load metrics, proactive engine ----------
  useEffect(() => {
    const i = setInterval(() => {
      const idle = Date.now() - lastActivity.current;
      setLoad((l) => ({ cpu: Math.max(2, Math.min(95, l.cpu + (Math.random() - 0.5) * 9)), ram: Math.max(15, Math.min(90, l.ram + (Math.random() - 0.5) * 6)) }));
      // proactive suggestions (spec §Background: Proactive Assistant)
      const pool = settings.proactive === 'minimal' ? [] : [
        ['Meeting in 5 minutes', 'Shall I open Zoom and mute Slack for the duration?'],
        ['Battery at 20%', 'I can enable power saving mode now.'],
        ['3 unread emails from your boss', 'Priority inbox ready — want the summary?'],
        ['Traffic is heavy on your usual route', 'Leave 15 minutes early to stay on schedule.'],
        ['You usually order lunch at 12:30', 'Want me to open your usual order page?'],
        ['I have been watching your workflow', 'A repeated 4-step task would make a good automation. Want me to draft it?'],
        ['Eye-strain check (20-20-20)', 'You have been focused for 40 minutes. Blink. Stretch. I will hold your spot.'],
      ] as const;
      const cooldown = settings.proactive === 'aggressive' ? 90_000 : 170_000;
      const chance = settings.proactive === 'aggressive' ? 0.5 : 0.26;
      if (pool.length && Date.now() - lastProactive.current > cooldown && Math.random() < chance && Date.now() - lastActivity.current > 25_000) {
        lastProactive.current = Date.now();
        const [title, body] = pool[Math.floor(Math.random() * pool.length)];
        s.notify({ userId: user.id, title, body, app: 'DarkSight', intent: 'proactive' });
        if (settings.proactive === 'aggressive') toast('info', `${title} — ${body}`);
      }
    }, 20000);
    return () => clearInterval(i);
  }, [settings.proactive, s, user.id, toast]);

  // ---------- welcome + first proactive after onboarding ----------
  useEffect(() => {
    const t = setTimeout(() => {
      s.notify({ userId: user.id, title: 'I am here', body: 'Just call my name — or click the orb. Try: “Open Spotify and play my Discover Weekly”.', app: 'DarkSight', intent: 'info' });
    }, 90000);
    return () => clearTimeout(t);
  }, []); // eslint-disable-line

  // ---------- orb state ----------
  const [dormant, setDormant] = useState(false);
  useEffect(() => {
    const i = setInterval(() => setDormant(Date.now() - lastActivity.current > 5 * 60000), 20000);
    return () => clearInterval(i);
  }, []);
  const orbState: OrbState = flash || (listening ? 'listening' : thinking ? 'processing' : dormant && !panel && !modMenu && !paletteOpen ? 'dormant' : 'idle');

  // ---------- palette commands ----------
  const paletteCmds: PaletteCmd[] = useMemo(() => [
    ...['Spotify', 'Chrome', 'VS Code', 'Photoshop', 'Steam', 'Discord', 'Slack', 'Calculator', 'Word', 'Excel', 'Terminal'].map((a) => ({
      id: 'app-' + a, cat: 'Apps', label: 'Open ' + a, icon: 'grid', hint: 'App Control — launch', run: () => runCommandRef.current(`Open ${a}`),
    })),
    { id: 'c-sum', cat: 'Commands', label: 'Summarize this screen', icon: 'eye', hint: 'Screen Tools', run: () => runCommandRef.current('summarize screen') },
    { id: 'c-capture', cat: 'Commands', label: 'Capture screen area', icon: 'camera', hint: 'OCR + full capture', run: () => runCommandRef.current('take a screenshot') },
    { id: 'c-img', cat: 'Commands', label: 'Generate an image…', icon: 'image', hint: 'Generation engine', run: () => { setView('chat'); setChatSeed('Generate an image of '); } },
    { id: 'c-timer', cat: 'Commands', label: 'Set timer for 25 minutes', icon: 'clock', hint: 'Productivity', run: () => runCommandRef.current('set timer for 25 minutes') },
    { id: 'c-remember', cat: 'Commands', label: 'Remember a preference…', icon: 'brain', hint: 'Knowledge base', run: () => { setView('chat'); setChatSeed('Remember that '); } },
    { id: 'c-auto', cat: 'Commands', label: 'New automation', icon: 'zap', hint: 'Automation Studio', run: () => setPanel('automation') },
    { id: 'c-battery', cat: 'Commands', label: 'How much battery left?', icon: 'battery', hint: 'System', run: () => runCommandRef.current('how much battery left?') },
    { id: 'c-ram', cat: 'Commands', label: 'Free up RAM', icon: 'cpu', hint: 'System', run: () => runCommandRef.current('free up RAM') },
    { id: 'c-scan', cat: 'Commands', label: 'Run virus scan', icon: 'shield', hint: 'Security Monitor', run: () => runCommandRef.current('run virus scan') },
    { id: 's-general', cat: 'Settings', label: 'Settings — General', icon: 'gear', hint: 'Language, theme, startup', run: () => openPanel('settings') },
    { id: 's-voice', cat: 'Settings', label: 'Settings — Voice', icon: 'mic', hint: 'Wake word, voices', run: () => openPanel('settings-voice') },
    { id: 's-orb', cat: 'Settings', label: 'Settings — Orb', icon: 'spark', hint: 'Size, position, animation', run: () => openPanel('settings-orb') },
    { id: 's-privacy', cat: 'Settings', label: 'Settings — Privacy', icon: 'shield', hint: 'Retention, incognito', run: () => openPanel('settings-privacy') },
    { id: 's-account', cat: 'Settings', label: 'Settings — Account', icon: 'user', hint: 'Profile, security, 2FA', run: () => openPanel('settings-account') },
    ...(user.role === 'admin' ? [{ id: 'a-admin', cat: 'Settings', label: 'Admin Panel', icon: 'shield', hint: 'Absolute authority', run: () => setPanel('admin') }] : []),
    { id: 'u-stats', cat: 'Settings', label: 'Usage statistics', icon: 'chart', hint: 'Personal dashboard', run: () => setPanel('user') },
    ...['Project Alpha.docx', 'budget-2026.xlsx', 'meeting-notes.md', 'portfolio.glb'].map((f) => ({
      id: 'f-' + f, cat: 'Files', label: f, icon: 'file', hint: 'Indexed locally', run: () => toast('info', `${f} — preview generated. “Save this” stores it via context-aware saving.`),
    })),
  ], [openPanel, toast, user.role]);

  // ---------- tray ----------
  const trayAction = useCallback((a: string) => {
    if (a === 'dashboard') { setPanel(null); setView('dashboard'); }
    if (a === 'voice') { const v = !voiceMode; setVoiceMode(v); toast('ok', `Voice Mode ${v ? 'on' : 'off'} — responses ${v ? 'will be spoken' : 'stay silent'}.`); }
    if (a === 'screen') { setPanel('screen:summarize'); }
    if (a === 'recent') setPaletteOpen(true);
    if (a === 'usage') setPanel('user');
    if (a === 'settings') openPanel('settings');
    if (a === 'about') setPanel('about');
    if (a === 'quit') {
      // Graceful shutdown — orb collapses, then logout
      toast('info', 'DarkSight going dormant. Wake word stays armed until quit completes…');
      setTimeout(onLogout, 1200);
    }
  }, [voiceMode, openPanel, onLogout, toast]);

  // ---------- notifications Act ----------
  const actOnNotif = useCallback((n: DSNotification) => {
    s.dismissNotification(n.id);
    if (n.title.includes('Zoom')) runCommandRef.current('open Zoom');
    else if (n.title.includes('Battery')) toast('ok', 'Power saving enabled — display dimmed, background sync paused.');
    else if (n.title.includes('automation')) setPanel('automation');
    else { setView('chat'); setChatSeed(n.body); }
  }, [s, toast]);

  const hotCorner = (c: 'tl' | 'tr' | 'bl' | 'br') => {
    lastActivity.current = Date.now();
    if (c === 'tl') setQuickOpen((v) => !v);
    if (c === 'tr') setNotifOpen(true);
    if (c === 'bl') setPanel('launcher');
    if (c === 'br') startPTT();
  };

  const queryLimitReached = (usage?.queriesDay || 0) >= 100;

  return (
    <div style={{ height: '100%', position: 'relative', overflow: 'hidden' }}>
      <div className="aurora-bg" />

      {/* emergency shutdown (admin-triggered, spec §9) */}
      {s.emergencyShutdown && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(5,0,2,0.94)', display: 'grid', placeItems: 'center', textAlign: 'center' }}>
          <div>
            <Icon name="warn" size={44} color="#FF0040" />
            <h1 style={{ letterSpacing: '0.2em', marginTop: 18, color: '#ff6b93' }}>DARKSIGHT DISABLED</h1>
            <div className="muted" style={{ marginTop: 10 }}>Emergency shutdown engaged by ADMIN-Ω. All instances are offline worldwide.</div>
            <div className="small muted" style={{ marginTop: 6 }}>Sign in with the admin credentials in a new session to restore service.</div>
            <button className="btn btn-danger" style={{ marginTop: 22 }} onClick={onLogout}>Sign out</button>
          </div>
        </div>
      )}

      {/* main view */}
      <div style={{ position: 'absolute', inset: 0, bottom: 44 }}>
        {view === 'dashboard' ? (
          <Dashboard
            user={user}
            tasks={s.tasks.filter((t: any) => !t.userId || t.userId === user.id)}
            onToggleTask={(id) => s.toggleTask(id)}
            orbState={orbState}
            thinking={thinking}
            onCommand={(t) => runCommand(t)}
            onMic={startPTT}
            onLaunch={(app) => runCommand(`Open ${app}`)}
            onHotCorner={hotCorner}
            recentCommand={chatSeed}
          />
        ) : (
          <Chat
            messages={myMessages}
            thinking={thinking}
            mode={mode}
            onMode={setMode}
            model={settings.aiModel}
            onModel={(m: AIModel) => patch({ aiModel: m })}
            onSend={(t) => runCommand(t)}
            onMic={startPTT}
            listening={listening}
            tier={user.tier}
            queriesToday={usage?.queriesDay || 0}
            userName={user.preferredName || user.username}
            onSpeak={speak}
            onClose={() => setView('dashboard')}
          />
        )}
      </div>

      {/* floating orb (hidden on chat view — mini orb lives in the chat corner per spec) */}
      {view === 'dashboard' && (
        <FloatingOrb
          size={settings.orbSize}
          state={orbState}
          pos={settings.orbPos}
          faded={faded || queryLimitReached && false}
          onMove={(p) => patch({ orbPos: p })}
          onActivate={startPTT}
          onModMenu={(e) => setModMenu(e)}
          onResize={(d) => patch({ orbSize: Math.max(32, Math.min(128, settings.orbSize + d)) })}
          label={orbState === 'listening' ? "I'M LISTENING" : undefined}
        />
      )}
      {view === 'chat' && (
        <div style={{ position: 'fixed', right: 18, bottom: 58, zIndex: 95 }}>
          <div style={{ cursor: 'pointer', display: 'grid', placeItems: 'center', opacity: 0.95 }} title="DarkSight — click to activate"
            onClick={startPTT}>
            <div style={{ position: 'relative' }}>
              {listening && <div className="orb-ring" style={{ inset: -6 }} />}
              <OrbMini state={orbState} thinking={thinking} />
            </div>
          </div>
        </div>
      )}

      {/* overlays */}
      {modMenu && <ModMenu origin={modMenu} onAction={modAction} onClose={() => setModMenu(null)} />}
      {paletteOpen && <CommandPalette cmds={paletteCmds} recent={recent} onClose={() => setPaletteOpen(false)} />}
      {notifOpen && <NotificationCenter notifs={myNotifs} onAct={actOnNotif} onClose={() => { s.markRead(); setNotifOpen(false); }} />}
      {quickOpen && <QuickSettings settings={settings} onPatch={patch} onClose={() => setQuickOpen(false)} />}
      {panel === 'settings' && <SettingsPanel user={user} settings={settings} onPatch={patch} initialSection={settingsSec} onClose={() => setPanel(null)} toast={toast} />}
      {panel === 'admin' && user.role === 'admin' && <AdminPanel meId={user.id} onClose={() => setPanel(null)} toast={toast} />}
      {panel === 'user' && <UserPanel user={user} usage={usage} onClose={() => setPanel(null)} toast={toast} />}
      {panel === 'automation' && <AutomationPanel user={user} onClose={() => setPanel(null)} toast={toast} />}
      {panel === 'knowledge' && <KnowledgePanel user={user} onClose={() => setPanel(null)} />}
      {panel === 'gallery' && <GalleryPanel user={user} images={s.images.filter((i) => i.userId === user.id)} onClose={() => setPanel(null)} toast={toast} />}
      {panel === 'about' && <AboutModal onClose={() => setPanel(null)} />}
      {panel === 'launcher' && (
        <div className="panel-layer" onPointerDown={(e) => { if (e.target === e.currentTarget) setPanel(null); }}>
          <div className="page-anim"><AppLauncher onLaunch={(a) => { setPanel(null); runCommand(`Open ${a}`); }} /></div>
        </div>
      )}
      {panel?.startsWith('screen:') && (
        <ScreenTools mode={panel.split(':')[1] as any} onLog={(m) => toast('ok', m)} onClose={() => setPanel(null)} />
      )}
      {listening && <VoiceHUD transcript={transcript} state={thinking ? 'processing' : 'listening'} />}

      {/* toasts */}
      <div className="toast-wrap">
        {toasts.map((t) => (
          <div key={t.id} className={`toast glass ${t.kind}`}>
            <Icon name={t.kind === 'ok' ? 'check' : t.kind === 'err' ? 'warn' : 'info'} size={14}
              color={t.kind === 'ok' ? '#00FF88' : t.kind === 'err' ? '#FF0040' : '#00D4FF'} />
            <span className="grow">{t.text}</span>
            {t.actionLabel && <button className="btn btn-sm" onClick={() => { t.actionCb?.(); setToasts((ts) => ts.filter((x) => x.id !== t.id)); }}>{t.actionLabel}</button>}
          </div>
        ))}
      </div>

      {/* system tray */}
      <SystemTray user={user} voiceMode={voiceMode} onTrayAction={trayAction} load={load}>
        <button className="btn btn-ghost btn-sm" onClick={() => setView(view === 'chat' ? 'dashboard' : 'chat')}>
          <Icon name="chat" size={12} /> {view === 'chat' ? 'Dashboard' : 'Chat'}
        </button>
        <button className="btn btn-ghost btn-sm" onClick={() => { s.markRead(); setNotifOpen(true); }}>
          <Icon name="bell" size={12} color={unread ? '#FFD700' : undefined} /> {unread || ''}
        </button>
        {user.role === 'admin' && <button className="btn btn-ghost btn-sm" onClick={() => setPanel('admin')}><Icon name="shield" size={12} color="#FF0040" /> Admin</button>}
      </SystemTray>
    </div>
  );
}

// Small chat-corner orb (spec: typing indicator — orb shrinks to chat corner)
function OrbMini({ state, thinking }: { state: OrbState; thinking: boolean }) {
  const [OrbCanvasC, setC] = useState<any>(null);
  useEffect(() => { import('./Orb').then((m) => setC(() => m.OrbCanvas)); }, []);
  if (!OrbCanvasC) return <div style={{ width: 34, height: 34, borderRadius: '50%', background: 'radial-gradient(circle at 35% 30%, #1a2430, #0A0A0F)', border: '1px solid rgba(0,212,255,0.4)' }} />;
  return <OrbCanvasC size={34} state={thinking ? 'processing' : state} />;
}
