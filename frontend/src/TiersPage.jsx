import { useEffect, useState } from 'react';
import { api } from './api.js';
import { errorText } from './errors.js';

const PLAN_LABELS = {
  heat_monthly: 'Heat+ monthly',
  heat_yearly: 'Heat+ yearly',
};

const STATUS_COPY = {
  active: { label: 'Active', hint: 'Paid Heat+ is on for this pairing.' },
  trialing: { label: 'Trial', hint: 'Heat+ is on in trial / local unlock mode.' },
  past_due: { label: 'Past due', hint: 'Renewal failed. Paid tiers may lock again.' },
  canceled: { label: 'Canceled', hint: 'This plan will not renew.' },
};

function viaLabel(via) {
  if (via === 'mutual_progression') return 'Included when you paired';
  if (via === 'subscription') return 'Unlocked with Heat+';
  if (via === 'promo') return 'Promo unlock';
  return 'Unlocked';
}

function planLabel(slug) {
  return PLAN_LABELS[slug] || slug || 'Heat+';
}

function formatWhen(value) {
  if (!value) return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString([], { dateStyle: 'medium' });
}

export function TiersPageInner() {
  const [tiers, setTiers] = useState([]);
  const [progress, setProgress] = useState(null);
  const [sub, setSub] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    const [t, m, s] = await Promise.all([
      api.get('/tiers'),
      api.get('/couples/me/tiers').catch(() => null),
      api.get('/billing/subscription').catch(() => ({ subscription: null })),
    ]);
    setTiers(t.tiers || []);
    setProgress(m);
    setSub(s.subscription || null);
  }

  useEffect(() => {
    load().catch((ex) => setErr(errorText(ex)));
  }, []);

  const unlockByTier = new Map((progress?.unlocks || []).map((u) => [String(u.tier_id), u]));
  const current = tiers.find((t) => String(t.id) === String(progress?.current_tier_id));
  const heatOn = sub && (sub.status === 'active' || sub.status === 'trialing');
  const status = sub ? STATUS_COPY[sub.status] || { label: sub.status, hint: '' } : null;
  const periodEnd = formatWhen(sub?.current_period_end);

  return (
    <div className="tiers">
      <header className="trust-hero">
        <p className="trust-kicker">Plan & access</p>
        <h1 className="phrase">Tiers</h1>
        <p>See what you and your partner have unlocked, and where Heat+ fits in.</p>
      </header>

      {err ? <p className="err trust-banner">{err}</p> : null}
      {msg ? <p className="ok trust-banner">{msg}</p> : null}

      <section className="trust-card plan-status">
        <div className="trust-card-head">
          <h2>{heatOn ? 'Heat+ is on' : 'Free pairing plan'}</h2>
          <span className={`trust-pill ${heatOn ? 'on' : ''}`}>{status ? status.label : 'No paid plan'}</span>
        </div>
        <p>
          Current content level:{' '}
          <strong>{current ? `${current.label}` : 'Not set yet'}</strong>
          {current?.level ? ` · level ${current.level}` : ''}
        </p>
        {sub ? (
          <ul className="plan-facts">
            <li>Plan: {planLabel(sub.plan_slug)}</li>
            {status?.hint ? <li>{status.hint}</li> : null}
            {periodEnd ? <li>{sub.status === 'canceled' ? 'Access through' : 'Current period ends'} {periodEnd}</li> : null}
            {sub.provider === 'local_sim' ? <li>Local unlock (CCBill is not configured on this server).</li> : null}
          </ul>
        ) : (
          <p>Spark and Warm unlock when you pair. Heat, Fire, and Custom need Heat+.</p>
        )}
        {!heatOn ? (
          <button
            className="btn"
            type="button"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setErr('');
              setMsg('');
              try {
                const d = await api.post('/billing/checkout', { plan_slug: 'heat_monthly' });
                if (d.simulated) {
                  setMsg('Heat+ is unlocked for this local environment.');
                  await load();
                  return;
                }
                window.open(d.url, '_blank');
              } catch (ex) {
                setErr(errorText(ex));
              } finally {
                setBusy(false);
              }
            }}
          >
            Start Heat+ checkout
          </button>
        ) : (
          <p className="muted">Paid tiers stay open while this plan is {status?.label?.toLowerCase() || 'active'}.</p>
        )}
      </section>

      <div className="tier-track">
        {tiers.map((t, i) => {
          const unlock = unlockByTier.get(String(t.id));
          const isCurrent = String(t.id) === String(progress?.current_tier_id);
          const open = Boolean(unlock);
          const unlockedAt = formatWhen(unlock?.unlocked_at);
          return (
            <article key={t.id} className={`tier-card ${open ? 'open' : 'locked'} ${isCurrent ? 'current' : ''}`}>
              <div className="tier-card-top">
                <span className="tier-step">{i + 1}</span>
                <h2>{t.label}</h2>
                <span className={`trust-pill ${open ? 'on' : ''}`}>
                  {isCurrent ? 'Current' : open ? 'Unlocked' : 'Locked'}
                </span>
              </div>
              <p>{t.description}</p>
              <p className="tier-meta">
                {open
                  ? `${viaLabel(unlock.unlocked_via)}${unlockedAt ? ` · ${unlockedAt}` : ''}`
                  : t.requires_subscription
                    ? 'Needs Heat+'
                    : 'Included after pairing'}
              </p>
            </article>
          );
        })}
      </div>
    </div>
  );
}
