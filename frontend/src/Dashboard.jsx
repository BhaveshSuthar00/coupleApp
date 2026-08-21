import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { getSocket } from './socket.js';
import { errorText } from './errors.js';
import { MOODS, MoodStrip, upsertMood } from './mood.jsx';
import { avatarGlyph, initialsFrom, usesLetterAvatar } from './avatars.js';
import { UnlinkNotice } from './UnlinkNotice.jsx';

const BOND_OPTIONS = [
  { id: 'dating', label: 'Relationship' },
  { id: 'engaged', label: 'Engaged' },
  { id: 'married', label: 'Married' },
];

function bondLabel(type) {
  return BOND_OPTIONS.find((b) => b.id === type)?.label || 'Together';
}

function formatDate(value) {
  if (!value) return '';
  const d = new Date(`${value}T12:00:00`);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString([], { dateStyle: 'medium' });
}

function todayStamp() {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

const SHORTCUTS = [
  { to: '/games', mark: '🎲', title: 'Play live', copy: 'Would You Rather and quizzes, together in the moment.' },
  { to: '/chat', mark: '💬', title: 'Open chat', copy: 'Talk, or start Truth or Dare and other chat games.' },
  { to: '/tiers', mark: '✨', title: 'Tiers & Heat+', copy: 'See what you have unlocked together.' },
  { to: '/consent', mark: '🛡️', title: 'Boundaries', copy: 'Update yes / maybe / no anytime.' },
];

export function DashboardInner() {
  const nav = useNavigate();
  const [couple, setCouple] = useState(null);
  const [user, setUser] = useState(null);
  const [checkins, setCheckins] = useState([]);
  const [err, setErr] = useState('');
  const [busyMood, setBusyMood] = useState('');
  const [editTogether, setEditTogether] = useState(false);
  const [bondType, setBondType] = useState('dating');
  const [since, setSince] = useState('');
  const [togetherErr, setTogetherErr] = useState('');
  const [togetherBusy, setTogetherBusy] = useState(false);

  useEffect(() => {
    api.get('/auth/me').then((d) => {
      setUser(d.user);
      if (!d.user.email_verified_at) nav('/verify-email');
    });
    api.get('/couples/me').then((d) => {
      setCouple(d.couple);
      const t = d.couple?.together;
      setBondType(t?.bond_type || 'dating');
      setSince(t?.together_since || '');
    });
    api.get('/mood-checkins').then((d) => setCheckins(d.checkins || [])).catch(() => {});
    const s = getSocket();
    const onMood = (payload) => setCheckins((prev) => upsertMood(prev, payload));
    const onUnlink = () => {
      api.get('/couples/me').then((d) => setCouple(d.couple)).catch(() => {});
    };
    const onUnlinked = () => nav('/pair');
    const onTogether = (payload) => {
      setCouple((prev) => (prev ? { ...prev, together: payload } : prev));
      if (payload) {
        setBondType(payload.bond_type || 'dating');
        setSince(payload.together_since || '');
      }
    };
    if (s) {
      s.on('mood:updated', onMood);
      s.on('couple:unlink-requested', onUnlink);
      s.on('couple:unlinked', onUnlinked);
      s.on('couple:together-updated', onTogether);
    }
    return () => {
      if (!s) return;
      s.off('mood:updated', onMood);
      s.off('couple:unlink-requested', onUnlink);
      s.off('couple:unlinked', onUnlinked);
      s.off('couple:together-updated', onTogether);
    };
  }, [nav]);

  const myMood = checkins.find((c) => user && String(c.user_id) === String(user.id))?.mood;
  const partner = couple?.members?.find((m) => !m.is_me);
  const streak = couple?.streak_days ?? 0;
  const together = couple?.together;
  const days = together?.days;

  async function saveTogether(e) {
    e.preventDefault();
    setTogetherErr('');
    setTogetherBusy(true);
    try {
      const d = await api.put('/couples/together', { bond_type: bondType, together_since: since || null });
      setCouple(d.couple);
      setEditTogether(false);
    } catch (ex) {
      setTogetherErr(errorText(ex));
    } finally {
      setTogetherBusy(false);
    }
  }

  async function mood(m) {
    setErr('');
    setBusyMood(m);
    try {
      const d = await api.post('/mood-checkins', { mood: m });
      setCheckins((prev) => upsertMood(prev, d.checkin));
    } catch (ex) {
      setErr(errorText(ex));
    } finally {
      setBusyMood('');
    }
  }

  return (
    <div className="home">
      <UnlinkNotice couple={couple} />
      <section className="home-hero">
        <div className="home-hello">
          <div className={`msg-avatar face me preview ${usesLetterAvatar(user?.avatar_key) ? 'letter' : ''}`}>
            {avatarGlyph(user?.avatar_key) || initialsFrom(user?.display_name)}
          </div>
          <div>
            <p className="trust-kicker">Home</p>
            <h1>Welcome{user ? `, ${user.display_name}` : ''}</h1>
            <p>
              {partner ? `Paired with ${partner.display_name}` : 'You are paired.'}
              {' '}Pause stays in the header whenever you need a stop.
            </p>
          </div>
        </div>
        <button
          type="button"
          className="streak-badge together-badge"
          aria-label={days != null ? `${days} days together` : 'Add anniversary date'}
          onClick={() => setEditTogether((open) => !open)}
        >
          {days != null ? (
            <>
              <span className="streak-num">{days.toLocaleString()}</span>
              <span>day{days === 1 ? '' : 's'} together</span>
              <span className="together-kind">{bondLabel(together.bond_type)}</span>
            </>
          ) : (
            <>
              <span className="streak-num">+</span>
              <span>Add anniversary</span>
            </>
          )}
        </button>
      </section>

      {editTogether ? (
        <form className="trust-card together-edit" onSubmit={saveTogether}>
          <h2>How long have you been together?</h2>
          <p>Set your relationship type and the date you started dating or got married. The day counter updates from that anniversary.</p>
          <div className="mood-picks">
            {BOND_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                className={`btn ghost mood-btn ${bondType === opt.id ? 'selected' : ''}`}
                onClick={() => setBondType(opt.id)}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <label htmlFor="together-since">Anniversary / start date</label>
          <input
            id="together-since"
            type="date"
            max={todayStamp()}
            value={since}
            onChange={(e) => setSince(e.target.value)}
            required
          />
          {togetherErr ? <p className="err">{togetherErr}</p> : null}
          <div className="together-edit-actions">
            <button className="btn" type="submit" disabled={togetherBusy}>
              {togetherBusy ? 'Saving…' : 'Save'}
            </button>
            <button className="btn ghost" type="button" onClick={() => setEditTogether(false)}>
              Cancel
            </button>
          </div>
        </form>
      ) : together?.together_since ? (
        <section className="together-meta">
          <p>
            {bondLabel(together.bond_type)} since {formatDate(together.together_since)}
            {together.years ? ` · ${together.years} year${together.years === 1 ? '' : 's'}` : ''}
            {together.next_anniversary_days === 0
              ? ' · Anniversary is today'
              : together.next_anniversary_days != null
                ? ` · Next anniversary in ${together.next_anniversary_days} day${together.next_anniversary_days === 1 ? '' : 's'}`
                : ''}
            {streak ? ` · Play streak ${streak} day${streak === 1 ? '' : 's'}` : ''}
          </p>
        </section>
      ) : null}

      <section className="trust-card home-mood">
        <h2>Mood check-in</h2>
        <p>Share how you feel today. Your partner sees this too.</p>
        <MoodStrip meId={user?.id} checkins={checkins} />
        {err ? <p className="err">{err}</p> : null}
        <div className="mood-picks">
          {MOODS.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`btn ghost mood-btn ${myMood === m.id ? 'selected' : ''}`}
              disabled={busyMood === m.id}
              onClick={() => mood(m.id)}
            >
              <span aria-hidden="true">{m.mark}</span> {m.label}
            </button>
          ))}
        </div>
      </section>

      <section className="home-shortcuts" aria-label="Shortcuts">
        {SHORTCUTS.map((item, i) => (
          <button
            key={item.to}
            type="button"
            className="home-tile"
            style={{ animationDelay: `${80 + i * 70}ms` }}
            onClick={() => nav(item.to)}
          >
            <span className="game-mark" aria-hidden="true">{item.mark}</span>
            <span>
              <strong>{item.title}</strong>
              <em>{item.copy}</em>
            </span>
          </button>
        ))}
      </section>
    </div>
  );
}
