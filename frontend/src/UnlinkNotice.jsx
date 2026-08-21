import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { errorText } from './errors.js';

export function partnerRequestedUnlink(couple) {
  return Boolean(couple?.unlink?.pending && !couple.unlink.requested_by_me);
}

export function UnlinkNotice({ couple, onDone }) {
  const nav = useNavigate();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  if (!partnerRequestedUnlink(couple)) return null;
  const partner = couple.members?.find((m) => !m.is_me);
  const name = partner?.display_name || 'Your partner';

  async function confirm() {
    setBusy(true);
    setErr('');
    try {
      await api.post('/couples/unlink/confirm', {});
      if (onDone) onDone();
      nav('/pair');
    } catch (ex) {
      setErr(errorText(ex));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="trust-card unlink-notice" role="status">
      <h2>Unlink requested</h2>
      <p>{name} requested an unlink. You can confirm now, or review this in Trust Center.</p>
      {err ? <p className="err">{err}</p> : null}
      <div className="unlink-notice-actions">
        <button className="btn" type="button" disabled={busy} onClick={confirm}>
          Confirm unlink
        </button>
        <button className="btn ghost" type="button" onClick={() => nav('/settings')}>
          Trust Center
        </button>
      </div>
    </section>
  );
}
