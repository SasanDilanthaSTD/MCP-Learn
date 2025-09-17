'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';

type Msg = {
  id: string;
  sender: 'user' | 'bot' | 'system';
  text: string;
  ts: number; // epoch ms
  error?: boolean;
};

const SUGGESTIONS = [
  'What skills are highlighted in my CV?',
  'Summarize my experience in 2 sentences.',
  'List 5 keywords recruiters will notice.',
  'Send an email to me@example.com subject: Hello body: <p>Test</p>',
];

export default function Home() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showJsonHint, setShowJsonHint] = useState(false);
  const viewportRef = useRef<HTMLDivElement>(null);

  // auto-scroll when messages change
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [messages]);

  const brand = useMemo(
    () => ({
      accent: '#E69600',
      accentDeep: '#724C00',
      bg: '#0C0C0F',
      paper: 'rgba(255,255,255,0.06)',
      stroke: 'rgba(255,255,255,0.12)',
      text: 'rgba(255,255,255,0.9)',
      subtext: 'rgba(255,255,255,0.6)',
      success: '#18b26b',
      danger: '#ff5252',
    }),
    []
  );

  function nowId(prefix = 'm') {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  async function handleSend(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || isLoading) return;

    const userMsg: Msg = { id: nowId('u'), sender: 'user', text: trimmed, ts: Date.now() };
    setMessages(prev => [...prev, userMsg]);
    setIsLoading(true);
    setInput('');

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: trimmed }),
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        const errText = typeof data?.error === 'string' ? data.error : 'Something went wrong.';
        setMessages(prev => [
          ...prev,
          {
            id: nowId('sys'),
            sender: 'system',
            text: `⚠️ ${errText}`,
            ts: Date.now(),
            error: true,
          },
        ]);
      } else {
        const botText = (data.answer ?? '').toString().trim() || '…';
        setMessages(prev => [...prev, { id: nowId('b'), sender: 'bot', text: botText, ts: Date.now() }]);
      }
    } catch (err: any) {
      setMessages(prev => [
        ...prev,
        {
          id: nowId('sys'),
          sender: 'system',
          text: `⚠️ ${err?.message || 'Network error'}`,
          ts: Date.now(),
          error: true,
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  }

  function time(ts: number) {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  async function copyText(txt: string) {
    try {
      await navigator.clipboard.writeText(txt);
      setMessages(prev => [
        ...prev,
        { id: nowId('sys'), sender: 'system', text: '✅ Copied to clipboard', ts: Date.now() },
      ]);
    } catch {
      setMessages(prev => [
        ...prev,
        { id: nowId('sys'), sender: 'system', text: '⚠️ Copy failed', ts: Date.now(), error: true },
      ]);
    }
  }

  return (
    <div className="page">
      {/* Top Bar */}
      <header className="topbar">
        <div className="logoRow">
          <div className="logoCircle">CV</div>
          <div className="titleWrap">
            <h1>My CV Agent</h1>
            <p>Powered by MCP • Streamable HTTP • Ollama</p>
          </div>
        </div>

        <div className="badges">
          <span className="badge">Endpoint: <strong>/api/mcp/http</strong></span>
          <span className="dot" />
          <span className="badge">Mode: <strong>Tools</strong></span>
          <span className="dot" />
          <span className="badge">Visual: <strong>Premium</strong></span>
        </div>
      </header>

      <main className="grid">
        {/* Chat Column */}
        <section className="chat">
          {/* Suggestions */}
          <div className="chips">
            {SUGGESTIONS.map(s => (
              <button
                key={s}
                className="chip"
                onClick={() => setInput(s)}
                title="Click to use this prompt"
              >
                {s}
              </button>
            ))}
          </div>

          {/* Conversation */}
          <div className="viewport" ref={viewportRef}>
            {messages.length === 0 && (
              <div className="empty">
                <div className="emptyCard">
                  <h3>Ask anything about your CV</h3>
                  <p>
                    I can search your resume (PDF), summarize experience, pull skills, and even send emails
                    using your configured Gmail App Password. Try a suggestion above or type your own.
                  </p>
                </div>
              </div>
            )}

            {messages.map((m) => (
              <div key={m.id} className={`row ${m.sender}`}>
                <div className="avatar">
                  {m.sender === 'user' ? '🧑' : m.sender === 'bot' ? '🤖' : 'ℹ️'}
                </div>
                <div className={`bubble ${m.sender} ${m.error ? 'error' : ''}`}>
                  <div className="bubbleText">{m.text}</div>
                  <div className="meta">
                    <button className="link" onClick={() => copyText(m.text)}>Copy</button>
                    <span>•</span>
                    <span>{time(m.ts)}</span>
                  </div>
                </div>
              </div>
            ))}

            {isLoading && (
              <div className="row bot">
                <div className="avatar">🤖</div>
                <div className="bubble bot">
                  <div className="typing">
                    <span className="dot1" />
                    <span className="dot2" />
                    <span className="dot3" />
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Composer */}
          <form className="composer" onSubmit={handleSend}>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              placeholder="Ask a CV question or paste an email JSON { recipient, subject, body } …"
              disabled={isLoading}
              rows={3}
            />
            <div className="composerRow">
              <div className="left">
                <label className="hintToggle">
                  <input
                    type="checkbox"
                    checked={showJsonHint}
                    onChange={() => setShowJsonHint(v => !v)}
                  />
                  <span>Show JSON example</span>
                </label>
              </div>
              <div className="right">
                <button type="submit" className="send" disabled={isLoading || !input.trim()}>
                  {isLoading ? 'Sending…' : 'Send'}
                </button>
              </div>
            </div>

            {showJsonHint && (
              <pre className="jsonHelp" aria-live="polite">
                {`
                  {
                    "recipient": "me@example.com",
                    "subject": "Hello",
                    "body": "<p>Test email</p>"
                  }
                `}
              </pre>
            )}
          </form>
        </section>

        {/* Sidebar */}
        <aside className="side">
          <div className="card kpi">
            <h3>Session & Tools</h3>
            <ul className="list">
              <li><span>Transport</span><strong>Streamable HTTP</strong></li>
              <li><span>Methods</span><strong>initialize • notifications/initialized • tools/list • tools/call</strong></li>
              <li><span>Role</span><strong>Tools-only (server)</strong></li>
            </ul>
          </div>

          <div className="card info">
            <h3>How to email quickly</h3>
            <ol>
              <li>Paste JSON with <code>recipient, subject, body</code> (see toggle below the input), or</li>
              <li>Type: <code>send email to you@domain subject: Hi body: &lt;p&gt;Hello&lt;/p&gt;</code></li>
            </ol>
            <p className="note">Requires <code>EMAIL_USER</code> + <code>EMAIL_PASS</code> (Gmail App Password) in <code>.env.local</code>.</p>
          </div>

          <div className="card info">
            <h3>CV context</h3>
            <p>
              The bot indexes your PDF and uses an <em>embedding model</em> from Ollama to retrieve relevant
              chunks before answering.
            </p>
            <ul className="list">
              <li><span>PDF Path</span><strong>CV_PATH</strong></li>
              <li><span>Embedding</span><strong>EMBEDDINGS_MODEL</strong></li>
              <li><span>Chat Model</span><strong>gemma3n</strong></li>
            </ul>
            <p className="note">If answers look generic, verify your PDF path and that the embedding model is pulled.</p>
          </div>

          <div className="card tips">
            <h3>Tips</h3>
            <ul className="bullets">
              <li>Use <strong>Shift + Enter</strong> for a new line.</li>
              <li>Click <strong>Copy</strong> on any message to share quickly.</li>
              <li>Suggestion chips can be edited before sending.</li>
            </ul>
          </div>
        </aside>
      </main>

      <style jsx global>{`
        :root {
          --accent: ${brand.accent};
          --accent-deep: ${brand.accentDeep};
          --bg: ${brand.bg};
          --paper: ${brand.paper};
          --stroke: ${brand.stroke};
          --text: ${brand.text};
          --subtext: ${brand.subtext};
          --success: ${brand.success};
          --danger: ${brand.danger};
        }
        html, body, #__next {
          height: 100%;
          background: radial-gradient(1200px 1200px at 0% 0%, rgba(230,150,0,0.15), transparent 60%),
                      radial-gradient(1000px 1000px at 100% 100%, rgba(114,76,0,0.20), transparent 55%),
                      var(--bg);
          color: var(--text);
        }
        * { box-sizing: border-box; }
        code { background: rgba(255,255,255,0.08); padding: 0.15rem 0.35rem; border-radius: 6px; }
        ::selection { background: rgba(230,150,0,0.35); }
      `}</style>

      <style jsx>{`
        .page {
          max-width: 1200px;
          margin: 0 auto;
          padding: 24px 18px 28px;
          display: flex;
          flex-direction: column;
          gap: 18px;
        }

        .topbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
          padding: 14px 18px;
          border: 1px solid var(--stroke);
          background: linear-gradient(180deg, rgba(255,255,255,0.06), rgba(255,255,255,0.03));
          border-radius: 16px;
          backdrop-filter: blur(6px);
        }
        .logoRow { display: flex; align-items: center; gap: 12px; }
        .logoCircle {
          width: 44px; height: 44px; border-radius: 50%;
          background: radial-gradient(100% 100% at 30% 30%, var(--accent), var(--accent-deep));
          display: grid; place-items: center; color: white; font-weight: 800;
          box-shadow: 0 6px 18px rgba(230,150,0,0.35);
        }
        .titleWrap h1 { margin: 0; font-size: 18px; letter-spacing: 0.3px; }
        .titleWrap p { margin: 0; color: var(--subtext); font-size: 13px; }

        .badges { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
        .badge {
          border: 1px solid var(--stroke);
          background: rgba(255,255,255,0.05);
          color: var(--text);
          border-radius: 999px;
          padding: 6px 10px;
          font-size: 12px;
        }
        .badge strong { color: var(--accent); }
        .dot { width: 6px; height: 6px; border-radius: 50%; background: var(--stroke); }

        .grid {
          display: grid;
          grid-template-columns: 1.4fr 0.9fr;
          gap: 18px;
        }
        @media (max-width: 980px) {
          .grid { grid-template-columns: 1fr; }
        }

        .chat {
          border: 1px solid var(--stroke);
          background: rgba(255,255,255,0.04);
          border-radius: 16px;
          padding: 12px;
          display: flex;
          flex-direction: column;
          min-height: 68vh;
        }

        .chips {
          display: flex;
          gap: 8px;
          flex-wrap: wrap;
          padding: 8px;
        }
        .chip {
          border: 1px solid var(--stroke);
          background: rgba(255,255,255,0.04);
          color: var(--text);
          border-radius: 999px;
          padding: 6px 10px;
          font-size: 12px;
          cursor: pointer;
          transition: transform 0.15s ease, background 0.15s ease;
        }
        .chip:hover { transform: translateY(-1px); background: rgba(255,255,255,0.07); }

        .viewport {
          flex: 1;
          overflow: auto;
          padding: 8px 6px 10px;
          display: flex;
          flex-direction: column;
          gap: 10px;
          scroll-behavior: smooth;
        }

        .empty {
          display: grid; place-items: center; height: 100%;
        }
        .emptyCard {
          max-width: 560px; text-align: center; padding: 22px 20px;
          border: 1px dashed var(--stroke);
          background: rgba(255,255,255,0.03);
          border-radius: 12px;
        }
        .emptyCard h3 { margin: 0 0 8px; }
        .emptyCard p { margin: 0; color: var(--subtext); }

        .row {
          display: grid;
          grid-template-columns: 36px 1fr;
          gap: 10px;
          align-items: start;
        }
        .row.user { grid-template-columns: 1fr 36px; }
        .row.user .avatar { order: 2; }
        .row.user .bubble { order: 1; justify-self: end; }

        .avatar {
          width: 36px; height: 36px;
          border-radius: 50%;
          display: grid; place-items: center;
          background: rgba(255,255,255,0.06);
          border: 1px solid var(--stroke);
        }

        .bubble {
          max-width: min(800px, 95%);
          border: 1px solid var(--stroke);
          background: rgba(255,255,255,0.05);
          border-radius: 14px;
          padding: 10px 12px;
          position: relative;
        }
        .bubble.user {
          background: linear-gradient(180deg, rgba(230,150,0,0.25), rgba(114,76,0,0.25));
          border-color: rgba(230,150,0,0.35);
          box-shadow: 0 8px 20px rgba(230,150,0,0.12);
        }
        .bubble.bot {
          background: rgba(255,255,255,0.055);
        }
        .bubble.system {
          background: rgba(255,255,255,0.035);
        }
        .bubble.error {
          border-color: rgba(255,82,82,0.45);
          box-shadow: 0 8px 20px rgba(255,82,82,0.12);
        }

        .bubbleText { white-space: pre-wrap; line-height: 1.5; }
        .meta {
          margin-top: 6px;
          color: var(--subtext);
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 12px;
        }
        .link {
          background: none; border: none; color: var(--accent);
          padding: 0; cursor: pointer; font-size: 12px;
        }
        .link:hover { text-decoration: underline; }

        .typing { display: inline-flex; gap: 6px; align-items: center; }
        .typing span {
          width: 6px; height: 6px; border-radius: 50%;
          background: var(--subtext);
          animation: blink 1.2s infinite ease-in-out;
        }
        .typing .dot2 { animation-delay: 0.2s; }
        .typing .dot3 { animation-delay: 0.4s; }
        @keyframes blink {
          0%, 80%, 100% { opacity: 0.2; transform: translateY(0px); }
          40% { opacity: 1; transform: translateY(-2px); }
        }

        .composer {
          margin-top: 10px;
          border: 1px solid var(--stroke);
          border-radius: 14px;
          background: rgba(255,255,255,0.04);
          padding: 10px;
          display: flex;
          flex-direction: column;
          gap: 10px;
          position: sticky;
          bottom: 0;
        }
        .composer textarea {
          width: 100%;
          resize: vertical;
          min-height: 72px;
          max-height: 220px;
          border: none;
          outline: none;
          border-radius: 10px;
          padding: 12px;
          background: rgba(255,255,255,0.06);
          color: var(--text);
          border: 1px solid var(--stroke);
          font: inherit;
          line-height: 1.5;
        }

        .composerRow {
          display: flex; align-items: center; justify-content: space-between;
        }
        .hintToggle {
          display: inline-flex; align-items: center; gap: 8px; color: var(--subtext); font-size: 13px;
          user-select: none; cursor: pointer;
        }
        .hintToggle input { accent-color: var(--accent); width: 14px; height: 14px; }

        .send {
          background: linear-gradient(90deg, var(--accent), var(--accent-deep));
          color: white;
          padding: 10px 18px;
          border: none; border-radius: 10px;
          cursor: pointer; font-weight: 600;
          box-shadow: 0 8px 24px rgba(230,150,0,0.25);
          transition: transform 0.15s ease, opacity 0.15s ease;
        }
        .send:disabled { opacity: 0.6; cursor: not-allowed; }
        .send:hover:enabled { transform: translateY(-1px); }

        .side {
          display: flex; flex-direction: column; gap: 14px;
        }
        .card {
          border: 1px solid var(--stroke);
          background: rgba(255,255,255,0.05);
          border-radius: 16px;
          padding: 14px 16px;
        }
        .card h3 { margin: 2px 0 12px; font-size: 16px; letter-spacing: 0.3px; }
        .list { list-style: none; padding: 0; margin: 0; display: grid; gap: 8px; }
        .list li { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
        .list li span { color: var(--subtext); font-size: 13px; }
        .list li strong { font-size: 13px; color: var(--text); text-align: right; }

        .info .note { margin-top: 10px; color: var(--subtext); font-size: 13px; }

        .tips .bullets { margin: 0; padding-left: 18px; color: var(--subtext); }
        .tips .bullets li { margin: 6px 0; }
      `}</style>
    </div>
  );
}
