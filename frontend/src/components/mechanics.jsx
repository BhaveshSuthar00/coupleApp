import { createContext, useContext, useEffect, useState } from 'react';
import { api } from '../api.js';
import { getSocket } from '../socket.js';
import { errorText } from '../errors.js';

function SessionExhausted() {
  return (
    <div className="session-empty">
      <p className="session-empty-title">You've seen every prompt in this game</p>
      <p className="muted">
        Skip isn't available anymore because nothing new is left. End the session when you're ready — you can start a fresh game from Games.
      </p>
    </div>
  );
}

export function PromptResponse({ item, extra, onRespond, onSkip, busy }) {
  const [text, setText] = useState('');
  async function send() {
    const body = text.trim();
    if (!body || busy) return;
    await onRespond(body);
    setText('');
  }
  return (
    <div className="session-play">
      {item.soft ? <p className="muted">Soft boundary — skip anytime.</p> : null}
      <p className="session-prompt">{item.body}</p>
      <p className="muted">This is sent to your partner in chat.</p>
      {extra?.deliveredChat ? <p className="ok">Sent to your partner.</p> : null}
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} disabled={busy} />
      <div className="session-actions">
        <button className="btn" type="button" disabled={busy || !text.trim()} onClick={send}>
          {busy ? 'Working…' : 'Send response'}
        </button>
        <button className="btn ghost" type="button" disabled={busy} onClick={onSkip}>
          {busy ? 'Skipping…' : 'Skip'}
        </button>
      </div>
    </div>
  );
}

export function SwipeTally({ item, onRespond, onSkip, busy }) {
  return (
    <div className="session-play">
      <p className="session-prompt">{item.body}</p>
      <div className="session-actions">
        <button className="btn" type="button" disabled={busy} onClick={() => onRespond('have')}>
          I have
        </button>
        <button className="btn ghost" type="button" disabled={busy} onClick={() => onRespond('have_not')}>
          Never
        </button>
        <button className="btn ghost" type="button" disabled={busy} onClick={onSkip}>
          {busy ? 'Skipping…' : 'Skip'}
        </button>
      </div>
    </div>
  );
}

export function BlindReveal({ item, extra, onRespond, onSkip, onNext, busy }) {
  const opts = item?.body_meta?.options || ['Option A', 'Option B'];
  if (extra?.reveal) {
    return (
      <div className="session-play">
        <p className="session-empty-title">Revealed</p>
        <pre className="session-reveal">{JSON.stringify(extra.responses, null, 2)}</pre>
        {onNext ? (
          <div className="session-actions">
            <button className="btn" type="button" disabled={busy} onClick={onNext}>
              {busy ? 'Loading…' : 'Next prompt'}
            </button>
          </div>
        ) : null}
      </div>
    );
  }
  return (
    <div className="session-play">
      <p className="session-prompt">{item.body}</p>
      {extra?.waitingFor === 'partner' ? <p className="muted">Waiting for your partner…</p> : null}
      <div className="session-actions">
        {opts.map((o) => (
          <button key={o} className="btn" type="button" disabled={busy} onClick={() => onRespond(o)}>
            {o}
          </button>
        ))}
        <button className="btn ghost" type="button" disabled={busy} onClick={onSkip}>
          {busy ? 'Skipping…' : 'Skip'}
        </button>
      </div>
    </div>
  );
}

export function ScenarioChat({ item, onRespond, onSkip, busy }) {
  return (
    <div className="session-play">
      <p className="muted">Opening line — also sent in chat</p>
      <p className="session-prompt">{item.body}</p>
      <div className="session-actions">
        <button className="btn" type="button" disabled={busy} onClick={() => onRespond('opened')}>
          {busy ? 'Working…' : 'Continue in chat'}
        </button>
        <button className="btn ghost" type="button" disabled={busy} onClick={onSkip}>
          {busy ? 'Skipping…' : 'Skip'}
        </button>
      </div>
    </div>
  );
}

export function ScoredQuiz({ item, extra, onRespond, onSkip, onNext, busy }) {
  const opts = item?.body_meta?.options || ['Yes', 'No'];
  return (
    <div className="session-play">
      {extra?.overlapPercent != null ? (
        <p className="muted">Overlap so far: {extra.overlapPercent}%</p>
      ) : null}
      {item && !extra?.reveal ? (
        <>
          <p className="session-prompt">{item.body}</p>
          {extra?.waitingFor === 'partner' ? <p className="muted">Waiting for your partner…</p> : null}
          <div className="session-actions">
            {opts.map((o) => (
              <button key={o} className="btn" type="button" disabled={busy} onClick={() => onRespond(o)}>
                {o}
              </button>
            ))}
            <button className="btn ghost" type="button" disabled={busy} onClick={onSkip}>
              {busy ? 'Skipping…' : 'Skip'}
            </button>
          </div>
        </>
      ) : extra?.reveal ? (
        <>
          <p className="session-prompt">
            {extra.match ? 'You matched on this one.' : 'Different answers this round.'}
          </p>
          {onNext ? (
            <div className="session-actions">
              <button className="btn" type="button" disabled={busy} onClick={onNext}>
                {busy ? 'Loading…' : 'Next question'}
              </button>
            </div>
          ) : null}
        </>
      ) : (
        <SessionExhausted />
      )}
    </div>
  );
}

export function MechanicView({ mechanic, item, extra, busy, onRespond, onSkip, onNext }) {
  if (busy && !item) {
    return <p className="session-status">Loading your next prompt…</p>;
  }
  if (!item && extra?.done) return <SessionExhausted />;
  if (!item) return null;
  const props = { item, extra, busy, onRespond, onSkip, onNext };
  if (mechanic === 'swipe_tally') return <SwipeTally {...props} />;
  if (mechanic === 'blind_reveal') return <BlindReveal {...props} />;
  if (mechanic === 'scenario_chat') return <ScenarioChat {...props} />;
  if (mechanic === 'scored_quiz') return <ScoredQuiz {...props} />;
  return <PromptResponse {...props} />;
}

const PauseContext = createContext({
  paused: false,
  coupleStatus: null,
  pause: async () => {},
  resume: async () => {},
  refresh: async () => {},
  pauseError: '',
});

export function PauseProvider({ children }) {
  const [paused, setPaused] = useState(false);
  const [coupleStatus, setCoupleStatus] = useState(null);
  const [pauseError, setPauseError] = useState('');

  async function refresh() {
    try {
      const d = await api.get('/couples/me');
      const status = d.couple?.status || null;
      setCoupleStatus(status);
      setPaused(status === 'paused');
    } catch {
      setCoupleStatus(null);
      setPaused(false);
    }
  }

  useEffect(() => {
    refresh();
    const onPause = () => {
      setPaused(true);
      setCoupleStatus('paused');
    };
    const onResume = (payload) => {
      setPaused(false);
      setCoupleStatus(payload?.status || 'active');
    };
    let sock;
    const timer = setInterval(() => {
      const s = getSocket();
      if (!s || s === sock) return;
      if (sock) {
        sock.off('safety:paused', onPause);
        sock.off('safety:resumed', onResume);
      }
      sock = s;
      sock.on('safety:paused', onPause);
      sock.on('safety:resumed', onResume);
    }, 800);
    return () => {
      clearInterval(timer);
      if (sock) {
        sock.off('safety:paused', onPause);
        sock.off('safety:resumed', onResume);
      }
    };
  }, []);

  async function pause() {
    setPauseError('');
    try {
      await api.post('/safety/pause', {});
      setPaused(true);
      setCoupleStatus('paused');
    } catch (ex) {
      setPauseError(errorText(ex));
    }
  }

  async function resume() {
    setPauseError('');
    try {
      const d = await api.post('/safety/resume', {});
      setPaused(false);
      setCoupleStatus(d.status || 'active');
    } catch (ex) {
      setPauseError(errorText(ex));
    }
  }

  return (
    <PauseContext.Provider value={{ paused, coupleStatus, pause, resume, refresh, pauseError }}>
      {children}
    </PauseContext.Provider>
  );
}

export function usePause() {
  return useContext(PauseContext);
}
