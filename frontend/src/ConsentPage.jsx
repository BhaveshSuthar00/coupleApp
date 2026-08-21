import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { errorText } from './errors.js';

const MARKS = {
  legal_ack: '⚖️',
  romantic: '💞',
  flirty: '😉',
  sensual: '🌙',
  explicit: '🔥',
  roleplay: '🎭',
  power_exchange: '⛓️',
  toys: '✨',
};

const CHOICES = [
  { id: 'yes', label: 'Yes', hint: 'Open to this' },
  { id: 'maybe', label: 'Maybe', hint: 'Ask first' },
  { id: 'no', label: 'No', hint: 'Off limits' },
];

function choicesFor(cat) {
  if (cat.slug === 'legal_ack') {
    return [
      { id: 'yes', label: 'I agree', hint: 'Required to play' },
      { id: 'no', label: 'Not yet', hint: 'Blocks games' },
    ];
  }
  return CHOICES;
}

export function ConsentInner() {
  const nav = useNavigate();
  const [cats, setCats] = useState([]);
  const [answers, setAnswers] = useState({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [flashId, setFlashId] = useState(null);

  useEffect(() => {
    Promise.all([api.get('/boundaries/categories'), api.get('/boundaries/me').catch(() => ({ preferences: [] }))])
      .then(([c, me]) => {
        setCats(c.categories || []);
        const next = {};
        for (const p of me.preferences || []) next[p.category_id || p.categoryId] = p.answer;
        setAnswers(next);
      })
      .catch((ex) => setErr(errorText(ex)));
  }, []);

  const filled = cats.filter((c) => answers[c.id]).length;
  const legal = cats.find((c) => c.slug === 'legal_ack');
  const rest = cats.filter((c) => c.slug !== 'legal_ack');
  const ready = cats.length > 0 && filled === cats.length;
  const legalOk = legal ? answers[legal.id] === 'yes' : true;
  const yesCount = useMemo(
    () => cats.filter((c) => c.slug !== 'legal_ack' && answers[c.id] === 'yes').length,
    [cats, answers]
  );

  function pick(id, value) {
    setAnswers((prev) => ({ ...prev, [id]: value }));
    setFlashId(id);
    window.setTimeout(() => setFlashId((cur) => (cur === id ? null : cur)), 280);
  }

  async function save(e) {
    e.preventDefault();
    setErr('');
    if (!ready) {
      setErr('Choose an answer for every category before saving.');
      return;
    }
    setBusy(true);
    try {
      await api.put('/boundaries/me', {
        answers: cats.map((c) => ({ category_id: c.id, answer: answers[c.id] || 'no' })),
      });
      nav('/dashboard');
    } catch (ex) {
      setErr(errorText(ex));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="consent" onSubmit={save}>
      <header className="trust-hero">
        <p className="trust-kicker">Private to you</p>
        <h1 className="phrase">Boundaries</h1>
        <p>
          Tap how you feel about each theme. Content only shows when you both opt in.
          Skip stays available in play, with no penalty.
        </p>
      </header>

      <div className="consent-progress" aria-label={`${filled} of ${cats.length || 0} answered`}>
        <div className="consent-progress-bar">
          <span style={{ width: cats.length ? `${(filled / cats.length) * 100}%` : '0%' }} />
        </div>
        <p>
          {filled}/{cats.length || 0} set
          {yesCount ? ` · ${yesCount} yes` : ''}
          {legal && answers[legal.id] === 'yes' ? ' · legal yes' : ''}
        </p>
      </div>

      {err ? <p className="err trust-banner">{err}</p> : null}

      {legal ? (
        <article className={`consent-card legal ${answers[legal.id] || ''} ${flashId === legal.id ? 'flash' : ''}`}>
          <div className="consent-card-top">
            <span className="game-mark" aria-hidden="true">{MARKS.legal_ack}</span>
            <div>
              <h2>{legal.label}</h2>
              <p>{legal.description}. Both of you need Yes before games unlock.</p>
            </div>
          </div>
          <div className="consent-picks" role="group" aria-label={legal.label}>
            {choicesFor(legal).map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`consent-pick ${opt.id} ${answers[legal.id] === opt.id ? 'selected' : ''}`}
                onClick={() => pick(legal.id, opt.id)}
              >
                <strong>{opt.label}</strong>
                <em>{opt.hint}</em>
              </button>
            ))}
          </div>
        </article>
      ) : null}

      <div className="consent-grid">
        {rest.map((c, i) => (
          <article
            key={c.id}
            className={`consent-card ${answers[c.id] || ''} ${flashId === c.id ? 'flash' : ''}`}
            style={{ animationDelay: `${80 + i * 50}ms` }}
          >
            <div className="consent-card-top">
              <span className="game-mark" aria-hidden="true">{MARKS[c.slug] || '✦'}</span>
              <div>
                <h2>{c.label}</h2>
                <p>{c.description}</p>
              </div>
            </div>
            <div className="consent-picks" role="group" aria-label={c.label}>
              {choicesFor(c).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={`consent-pick ${opt.id} ${answers[c.id] === opt.id ? 'selected' : ''}`}
                  onClick={() => pick(c.id, opt.id)}
                >
                  <strong>{opt.label}</strong>
                  <em>{opt.hint}</em>
                </button>
              ))}
            </div>
          </article>
        ))}
      </div>

      <div className="consent-save">
        <p>
          {ready
            ? (legalOk ? 'Ready to save. You can change this anytime.' : 'Legal must be Yes for games to unlock.')
            : 'Answer each card to continue.'}
        </p>
        <button className="btn" type="submit" disabled={busy || !ready}>
          {busy ? 'Saving…' : 'Save boundaries'}
        </button>
      </div>
    </form>
  );
}
