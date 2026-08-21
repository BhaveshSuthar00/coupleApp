import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { errorText } from './errors.js';
import { markFor, MECHANIC_COPY, playsInChat } from './games.js';

export function GamesHubInner() {
  const nav = useNavigate();
  const [types, setTypes] = useState([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');

  useEffect(() => {
    api.get('/game-types').then((d) => {
      const live = (d.game_types || []).filter((g) => !(g.plays_in_chat || playsInChat(g.mechanic)));
      setTypes(live);
    }).catch((e) => {
      setErr(errorText(e));
    });
  }, []);

  async function start(id) {
    setErr('');
    setBusy(String(id));
    try {
      const s = await api.post('/sessions', { game_type_id: id, mode: 'sync' });
      nav(`/session/${s.session.id}`);
    } catch (ex) {
      setErr(errorText(ex));
      setBusy('');
    }
  }

  const playable = types.filter((g) => g.playable).length;

  return (
    <div className="games">
      <header className="trust-hero">
        <p className="trust-kicker">Play live</p>
        <h1 className="phrase">Games</h1>
        <p>
          {playable
            ? `${playable} live game${playable === 1 ? '' : 's'} match your boundaries and plan.`
            : 'Live games stay here so you can answer together in the moment.'}
          {' '}Chat games like Truth or Dare live in Chat — tap the dice next to the message box.
        </p>
      </header>
      {err ? <p className="err trust-banner">{err}</p> : null}
      {types.length === 0 && !err ? (
        <p className="muted">Live games will show up here. Chat games are in Chat.</p>
      ) : null}
      <div className="games-grid">
        {types.map((g) => {
          const how = MECHANIC_COPY[g.mechanic] || 'Play a round together.';
          return (
            <article key={g.id} className={`game-card ${g.playable ? '' : 'locked'}`}>
              <div className="game-card-top">
                <span className="game-mark" aria-hidden="true">{markFor(g.slug)}</span>
                <h2>{g.name}</h2>
              </div>
              <p>{g.description}</p>
              <p className="game-how">{how}</p>
              {g.playable ? (
                <div className="game-actions">
                  <button
                    className="btn"
                    type="button"
                    disabled={Boolean(busy)}
                    onClick={() => start(g.id)}
                  >
                    {busy === String(g.id) ? 'Inviting…' : 'Play live'}
                  </button>
                </div>
              ) : (
                <div className="game-lock">
                  <p>
                    {g.lock_reason === 'paid_required'
                      ? 'This one needs Heat+. Open Tiers to unlock it.'
                      : 'No prompts match your current boundaries. Update Consent or try another game.'}
                  </p>
                  <button
                    className="btn ghost"
                    type="button"
                    onClick={() => nav(g.lock_reason === 'paid_required' ? '/tiers' : '/consent')}
                  >
                    {g.lock_reason === 'paid_required' ? 'Open Tiers' : 'Edit Consent'}
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
