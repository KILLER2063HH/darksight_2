'use client';
// DarkSight — Chat Interface (spec §12.2): floating glass bubbles, code blocks
// with copy, voice messages, relative timestamps, typing indicator, modes/models.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Icon } from './Icons';
import { AIMode, AIModel, ChatMessage, Tier } from '@/lib/types';
import { FREE_QUERIES_PER_DAY, TIERS } from '@/lib/types';
import { relTime } from '@/lib/engine';
import { useDS } from '@/lib/store';

const MODES: { id: AIMode; label: string }[] = [
  { id: 'default', label: 'Auto' }, { id: 'lawyer', label: 'Lawyer' },
  { id: 'casual', label: 'Casual' }, { id: 'genz', label: 'Gen-Z' }, { id: 'executive', label: 'Executive' },
];
const MODELS: { id: AIModel; label: string }[] = [
  { id: 'deepseek', label: 'DeepSeek' }, { id: 'qwen', label: 'Qwen' }, { id: 'claude', label: 'Claude' },
];

// Tiny markdown-ish renderer: **bold**, `code`, ```blocks```, - lists
function renderRich(text: string, onCopy: (s: string) => void) {
  const blocks = text.split(/```/);
  return blocks.map((chunk, i) => {
    if (i % 2 === 1) {
      const lines = chunk.split('\n');
      const lang = lines[0]?.trim() && !lines[0].includes(' ') ? lines[0] : 'code';
      const body = (lines[0]?.trim() && !lines[0].includes(' ') ? lines.slice(1).join('\n') : chunk).trim();
      return (
        <pre key={i}>
          <div className="row" style={{ justifyContent: 'space-between', marginBottom: 6, opacity: 0.65, fontSize: 10.5 }}>
            <span>{lang}</span>
            <span className="copy-btn" onClick={() => onCopy(body)}>COPY</span>
          </div>
          <code>{body}</code>
        </pre>
      );
    }
    const html = chunk
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/^### (.+)$/gm, '<b>$1</b>')
      .replace(/^- (.+)$/gm, '<li>$1</li>')
      .replace(/(<li>[\s\S]*?<\/li>)/g, '<ul>$1</ul>')
      .replace(/<\/ul>\s*<ul>/g, '')
      .replace(/\n/g, '<br/>');
    return <div key={i} dangerouslySetInnerHTML={{ __html: html }} />;
  });
}

export function Chat(props: {
  messages: ChatMessage[];
  thinking: boolean;
  mode: AIMode;
  onMode: (m: AIMode) => void;
  model: AIModel;
  onModel: (m: AIModel) => void;
  onSend: (text: string) => void;
  onMic: () => void;
  listening: boolean;
  tier: Tier;
  queriesToday: number;
  userName: string;
  onSpeak: (text: string) => void;
  onClose: () => void;
}) {
  const [input, setInput] = useState('');
  const [lightbox, setLightbox] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const list = useDS((s) => s.messages);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [props.messages.length, props.thinking]);

  const copy = (s: string) => { navigator.clipboard?.writeText(s); };

  const limitPct = props.tier === 'free' ? Math.min(100, (props.queriesToday / FREE_QUERIES_PER_DAY) * 100) : 0;

  const submit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim()) return;
    props.onSend(input.trim());
    setInput('');
  };

  return (
    <div className="page-anim" style={{ position: 'absolute', inset: 0, zIndex: 20, display: 'flex', justifyContent: 'center', pointerEvents: 'none' }}>
      <div className="glass glow-cyan" style={{ width: 'min(860px, 94vw)', margin: '18px auto', display: 'flex', flexDirection: 'column', pointerEvents: 'auto', overflow: 'hidden' }}>
        {/* header */}
        <div className="row" style={{ padding: '13px 18px', borderBottom: '1px solid var(--glass-brd)', gap: 12 }}>
          <Icon name="chat" size={17} color="#FF2A6D" />
          <div className="grow">
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 13, letterSpacing: '0.12em' }}>DARKSIGHT CHAT</div>
            <div className="small muted" style={{ fontSize: 10.5 }}>
              {props.listening ? 'Listening…' : props.thinking ? 'Processing…' : 'Online · context retained'} · session with {props.userName}
            </div>
          </div>
          <select className="input" style={{ width: 108, padding: '6px 9px', fontSize: 12 }} value={props.model} onChange={(e) => props.onModel(e.target.value as AIModel)} title="Text engine (spec §6.1)">
            {MODELS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
          </select>
          <select className="input" style={{ width: 104, padding: '6px 9px', fontSize: 12 }} value={props.mode} onChange={(e) => props.onMode(e.target.value as AIMode)} title="Special mode (spec §6.1)">
            {MODES.map((m) => <option key={m.id} value={m.id}>{m.label} Mode</option>)}
          </select>
          <button className="btn btn-icon btn-ghost" onClick={props.onClose} title="Back to dashboard"><Icon name="x" size={15} /></button>
        </div>

        {/* tier limit (Free) */}
        {props.tier === 'free' && (
          <div style={{ padding: '8px 18px', borderBottom: '1px solid var(--glass-brd)', background: 'rgba(255,215,0,0.05)' }}>
            <div className="row small" style={{ justifyContent: 'space-between', marginBottom: 5 }}>
              <span className="muted">Free tier — {props.queriesToday}/{FREE_QUERIES_PER_DAY} queries today</span>
              <span className="badge badge-pro">PRO: unlimited</span>
            </div>
            <div className="progress"><i style={{ width: `${limitPct}%` }} /></div>
          </div>
        )}

        {/* messages */}
        <div className="scroll" style={{ flex: 1, padding: '18px 18px 8px', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {props.messages.length === 0 && (
            <div style={{ textAlign: 'center', margin: '40px 0' }}>
              <div className="muted small" style={{ lineHeight: 2 }}>
                Concise for commands, elaborate for explanations, humorous when appropriate.<br />
                Try: <b>“Explain quantum computing like I’m 5”</b> · <b>“Write a Python script to rename files”</b> · <b>“Remember that I prefer dark mode”</b>
              </div>
            </div>
          )}
          {props.messages.map((m) => (
            <div key={m.id} className={`bubble ${m.role === 'user' ? 'user' : 'ds'}`}>
              <span className="ts">{new Date(m.ts).toLocaleString()} · {relTime(m.ts)}</span>
              {m.imageUrl ? (
                <div style={{ maxWidth: 320 }}>
                  <img src={m.imageUrl} alt={m.text} style={{ width: '100%', borderRadius: 11, cursor: 'pointer', border: '1px solid var(--glass-brd)' }}
                    onClick={() => setLightbox(m.imageUrl!)} />
                  <div className="small muted" style={{ marginTop: 6 }}>{m.text}</div>
                  {m.meta && <div className="small muted" style={{ fontSize: 10, marginTop: 3, opacity: 0.75 }}>{m.meta}</div>}
                </div>
              ) : (
                <>
                  {renderRich(m.text, copy)}
                  {m.meta && <div className="small muted" style={{ fontSize: 10, marginTop: 7, opacity: 0.7 }}>{m.meta}</div>}
                  {m.role === 'ds' && (
                    <div className="row" style={{ marginTop: 8, gap: 6 }}>
                      <button className="btn btn-sm btn-ghost" onClick={() => props.onSpeak(m.text)} title="Speak"><Icon name="volume" size={12} /></button>
                      <button className="btn btn-sm btn-ghost" onClick={() => copy(m.text)} title="Copy"><Icon name="copy" size={12} /></button>
                    </div>
                  )}
                </>
              )}
            </div>
          ))}
          {props.thinking && (
            <div className="bubble ds" style={{ width: 74 }}>
              <span className="typing-dots"><i /><i /><i /></span>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* composer */}
        <form className="row" style={{ padding: '13px 16px', borderTop: '1px solid var(--glass-brd)', gap: 10 }} onSubmit={submit}>
          <button type="button" className={`btn btn-icon ${props.listening ? 'btn-primary' : 'btn-ghost'}`} onClick={props.onMic} title="Push-to-talk (Right Ctrl)">
            <Icon name="mic" size={16} color={props.listening ? '#FFD700' : '#00D4FF'} />
          </button>
          <input ref={inputRef} className="input grow" value={input} onChange={(e) => setInput(e.target.value)}
            placeholder="Type or say a command… (barge-in supported — just start typing)" autoFocus />
          <button className="btn btn-primary btn-icon" type="submit" title="Send"><Icon name="send" size={15} /></button>
        </form>
      </div>

      {lightbox && (
        <div className="panel-layer" onClick={() => setLightbox(null)}>
          <div style={{ maxWidth: '80vw' }}>
            <img src={lightbox} style={{ maxWidth: '80vw', maxHeight: '78vh', borderRadius: 14, border: '1px solid var(--glass-brd)' }} />
          </div>
        </div>
      )}
    </div>
  );
}
