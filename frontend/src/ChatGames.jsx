import { createContext, useContext, useEffect, useState } from 'react';
import { api } from './api.js';
import { getSocket } from './socket.js';
import { errorText } from './errors.js';
import { markFor, MECHANIC_COPY, playsInChat } from './games.js';

const ChatGameContext = createContext(null);

function gameFromSession(row) {
  const type = row.GameType || row.game_type || row.gameType || {};
  return {
    sessionId: row.id,
    mechanic: type.mechanic || row.mechanic,
    name: type.name || row.game_name || 'Game',
    slug: type.slug || row.slug,
  };
}

export function ChatGameProvider({ onError, children }) {
  const [types, setTypes] = useState([]);
  const [open, setOpen] = useState(false);
  const [play, setPlay] = useState(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');

  function fail(ex) {
    if (onError) onError(errorText(ex));
  }

  useEffect(() => {
    api.get('/game-types').then((d) => {
      setTypes((d.game_types || []).filter((g) => g.plays_in_chat || playsInChat(g.mechanic)));
    }).catch(() => {});
  }, []);

  useEffect(() => {
    api.get('/sessions').then(async (d) => {
      const active = (d.sessions || []).find((s) => {
        const type = s.GameType || s.game_type || {};
        return s.status === 'active' && s.mode !== 'sync' && playsInChat(type.mechanic);
      });
      if (!active) return;
      const info = gameFromSession(active);
      if (info.slug === 'truth_or_dare') {
        setPlay({ ...info, item: null, extra: null, done: false, awaitingChoice: true });
        return;
      }
      try {
        const next = await api.post(`/sessions/${info.sessionId}/next`, {});
        setPlay({ ...info, item: next.item || null, extra: next, done: Boolean(next.done) });
      } catch {
        /* no live chat round */
      }
    }).catch(() => {});
  }, []);

  useEffect(() => {
    const s = getSocket();
    if (!s) return undefined;
    const onStarted = async (payload) => {
      if (!payload?.plays_in_chat && !playsInChat(payload?.mechanic)) return;
      if (payload.slug === 'truth_or_dare') {
        setPlay({
          sessionId: payload.id,
          mechanic: payload.mechanic,
          name: payload.game_name || 'Game',
          slug: payload.slug,
          item: null,
          extra: null,
          done: false,
          awaitingChoice: true,
        });
        setOpen(false);
        return;
      }
      try {
        const next = await api.post(`/sessions/${payload.id}/next`, {});
        setPlay({
          sessionId: payload.id,
          mechanic: payload.mechanic,
          name: payload.game_name || 'Game',
          slug: payload.slug,
          item: next.item || null,
          extra: next,
          done: Boolean(next.done),
          awaitingChoice: false,
        });
        setOpen(false);
      } catch (ex) {
        fail(ex);
      }
    };
    const onNext = (payload) => {
      if (!payload?.plays_in_chat && !playsInChat(payload?.mechanic)) return;
      setPlay((prev) => ({
        sessionId: payload.sessionId,
        mechanic: payload.mechanic || prev?.mechanic,
        name: payload.game_name || prev?.name || 'Game',
        slug: payload.slug || prev?.slug,
        item: payload.result?.item || prev?.item || null,
        extra: payload.result || prev?.extra,
        done: Boolean(payload.result?.done),
      }));
    };
    const onDone = (payload) => {
      setPlay((prev) => (prev && String(prev.sessionId) === String(payload.id) ? null : prev));
    };
    s.on('session:started', onStarted);
    s.on('session:next', onNext);
    s.on('session:completed', onDone);
    return () => {
      s.off('session:started', onStarted);
      s.off('session:next', onNext);
      s.off('session:completed', onDone);
    };
  }, []);

  async function startGame(game) {
    setBusy(`start-${game.id}`);
    try {
      const created = await api.post('/sessions', { game_type_id: game.id, mode: 'async' });
      if (game.slug === 'truth_or_dare') {
        setPlay({
          sessionId: created.session.id,
          mechanic: game.mechanic,
          name: game.name,
          slug: game.slug,
          item: null,
          extra: null,
          done: false,
          awaitingChoice: true,
        });
        setOpen(false);
        setText('');
        return;
      }
      const next = await api.post(`/sessions/${created.session.id}/next`, {});
      setPlay({
        sessionId: created.session.id,
        mechanic: game.mechanic,
        name: game.name,
        slug: game.slug,
        item: next.item || null,
        extra: next,
        done: Boolean(next.done),
        awaitingChoice: false,
      });
      setOpen(false);
      setText('');
    } catch (ex) {
      fail(ex);
    } finally {
      setBusy('');
    }
  }

  async function nextPrompt(variant) {
    if (!play?.sessionId) return;
    setBusy('next');
    try {
      const next = await api.post(`/sessions/${play.sessionId}/next`, variant ? { variant } : {});
      setPlay((prev) => prev && ({
        ...prev,
        item: next.item || null,
        extra: next,
        done: Boolean(next.done),
        awaitingChoice: false,
        variant: variant || prev.variant,
      }));
      setText('');
    } catch (ex) {
      fail(ex);
    } finally {
      setBusy('');
    }
  }

  async function pickKind(variant) {
    await nextPrompt(variant);
  }

  async function respond(body) {
    if (!play?.item || !play.sessionId) return;
    setBusy('act');
    try {
      await api.post(`/sessions/${play.sessionId}/events`, {
        event_type: 'responded',
        content_item_id: play.item.id,
        response_body: body,
      });
      if (play.slug === 'truth_or_dare') {
        setPlay((prev) => prev && ({ ...prev, item: null, extra: null, done: false, awaitingChoice: true }));
        setText('');
        return;
      }
      const next = await api.post(`/sessions/${play.sessionId}/next`, {});
      setPlay((prev) => prev && ({
        ...prev,
        item: next.item || null,
        extra: next,
        done: Boolean(next.done),
        awaitingChoice: false,
      }));
      setText('');
    } catch (ex) {
      fail(ex);
    } finally {
      setBusy('');
    }
  }

  async function skip() {
    if (!play?.sessionId) return;
    setBusy('act');
    try {
      if (play.item) {
        await api.post(`/sessions/${play.sessionId}/events`, {
          event_type: 'skipped',
          content_item_id: play.item.id,
        });
      }
      if (play.slug === 'truth_or_dare') {
        setPlay((prev) => prev && ({ ...prev, item: null, extra: null, done: false, awaitingChoice: true }));
        setText('');
        return;
      }
      const next = await api.post(`/sessions/${play.sessionId}/next`, {});
      setPlay((prev) => prev && ({
        ...prev,
        item: next.item || null,
        extra: next,
        done: Boolean(next.done),
        awaitingChoice: false,
      }));
    } catch (ex) {
      fail(ex);
    } finally {
      setBusy('');
    }
  }

  async function endGame() {
    if (!play?.sessionId) return;
    setBusy('end');
    try {
      await api.post(`/sessions/${play.sessionId}/complete`, {});
      setPlay(null);
    } catch (ex) {
      fail(ex);
    } finally {
      setBusy('');
    }
  }

  const value = { types, open, setOpen, play, text, setText, busy, startGame, nextPrompt, pickKind, respond, skip, endGame };

  return (
    <ChatGameContext.Provider value={value}>
      {play ? <ChatPlayDock /> : null}
      {open ? <ChatGameTray /> : null}
      {children}
    </ChatGameContext.Provider>
  );
}

function useChatGame() {
  const ctx = useContext(ChatGameContext);
  if (!ctx) throw new Error('ChatGameProvider required');
  return ctx;
}

function ChatPlayDock() {
  const { play, text, setText, busy, respond, skip, pickKind, endGame } = useChatGame();
  const working = Boolean(busy);
  const tod = play.slug === 'truth_or_dare';
  const kind = play.item && /^\s*truth\b/i.test(play.item.body) ? 'truth' : play.item && /^\s*dare\b/i.test(play.item.body) ? 'dare' : play.variant;
  return (
    <section className="chat-play" aria-live="polite">
      <div className="chat-play-head">
        <span className="game-mark" aria-hidden="true">{markFor(play.slug)}</span>
        <div>
          <p className="trust-kicker">Playing in chat</p>
          <h2>{play.name}</h2>
        </div>
        <button className="btn ghost" type="button" disabled={working} onClick={endGame}>End</button>
      </div>
      {tod && (play.awaitingChoice || !play.item) && !play.done ? (
        <>
          <p className="chat-play-prompt">Truth or dare?</p>
          <div className="chat-play-actions">
            <button className="btn" type="button" disabled={working} onClick={() => pickKind('truth')}>Truth</button>
            <button className="btn" type="button" disabled={working} onClick={() => pickKind('dare')}>Dare</button>
          </div>
        </>
      ) : play.done || !play.item ? (
        <p className="chat-play-prompt">That's every prompt for now. End the round or pick another game.</p>
      ) : (
        <>
          {play.item.soft ? <p className="muted">Soft boundary — skip anytime.</p> : null}
          {kind ? <p className="trust-kicker">{kind}</p> : null}
          <p className="chat-play-prompt">{play.item.body}</p>
          {play.mechanic === 'swipe_tally' ? (
            <div className="chat-play-actions">
              <button className="btn" type="button" disabled={working} onClick={() => respond('have')}>I have</button>
              <button className="btn ghost" type="button" disabled={working} onClick={() => respond('have_not')}>Never</button>
              <button className="btn ghost" type="button" disabled={working} onClick={skip}>Skip</button>
            </div>
          ) : play.mechanic === 'scenario_chat' ? (
            <div className="chat-play-actions">
              <button className="btn" type="button" disabled={working} onClick={() => respond('send')}>Send to chat</button>
              <button className="btn ghost" type="button" disabled={working} onClick={skip}>Skip</button>
            </div>
          ) : (
            <>
              <textarea
                rows={3}
                value={text}
                disabled={working}
                placeholder={tod ? (kind === 'dare' ? 'Type how you’ll do the dare…' : 'Type your truth…') : 'Type your reply…'}
                onChange={(e) => setText(e.target.value)}
              />
              <div className="chat-play-actions">
                <button className="btn" type="button" disabled={working || !text.trim()} onClick={() => respond(text.trim())}>
                  Send to chat
                </button>
                <button className="btn ghost" type="button" disabled={working} onClick={skip}>Skip</button>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}

function ChatGameTray() {
  const { types, busy, startGame, setOpen } = useChatGame();
  return (
    <div className="chat-game-tray" role="dialog" aria-label="Chat games">
      <div className="chat-game-tray-head">
        <div>
          <p className="trust-kicker">Play in chat</p>
          <h2>Pick a round</h2>
        </div>
        <button className="btn ghost" type="button" onClick={() => setOpen(false)}>Close</button>
      </div>
      <div className="chat-game-grid">
        {types.map((g) => (
          <button
            key={g.id}
            type="button"
            className={`chat-game-pick ${g.playable ? '' : 'locked'}`}
            disabled={Boolean(busy) || !g.playable}
            onClick={() => startGame(g)}
          >
            <span className="game-mark" aria-hidden="true">{markFor(g.slug)}</span>
            <strong>{g.name}</strong>
            <em>{g.playable ? (MECHANIC_COPY[g.mechanic] || g.description) : (g.lock_reason === 'paid_required' ? 'Needs Heat+' : 'Locked by boundaries')}</em>
          </button>
        ))}
      </div>
    </div>
  );
}

export function ChatGameButton() {
  const { open, setOpen, play } = useChatGame();
  return (
    <button
      type="button"
      className={`emoji-toggle ${open || play ? 'on' : ''}`}
      aria-label="Play a chat game"
      aria-expanded={open}
      onClick={() => setOpen((v) => !v)}
    >
      <span aria-hidden="true">🎲</span>
    </button>
  );
}
