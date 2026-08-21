import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from './api.js';
import { clearTokens, getDeviceId } from './storage.js';
import { resetSocket } from './socket.js';
import { errorText } from './errors.js';
import { AVATARS, avatarGlyph, initialsFrom, usesLetterAvatar } from './avatars.js';

function formatWhen(value) {
  if (!value) return 'Unknown';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return 'Unknown';
  return d.toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

function hoursLabel(hours) {
  const n = Math.max(1, Math.ceil(Number(hours) || 0));
  return `${n} hour${n === 1 ? '' : 's'}`;
}

function isToday(value) {
  if (!value) return false;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return false;
  const now = new Date();
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate();
}

export function TrustCenterPage() {
  const nav = useNavigate();
  const [me, setMe] = useState(null);
  const [couple, setCouple] = useState(null);
  const [devices, setDevices] = useState([]);
  const [hideReceipts, setHideReceipts] = useState(() => localStorage.getItem('hideReceipts') === '1');
  const [otpauth, setOtpauth] = useState('');
  const [qr, setQr] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [showRevoked, setShowRevoked] = useState(false);
  const [nickname, setNickname] = useState('');
  const currentDeviceId = getDeviceId();

  async function refresh() {
    const [userRes, deviceRes, coupleRes] = await Promise.all([
      api.get('/auth/me'),
      api.get('/trust/devices'),
      api.get('/couples/me').catch(() => ({ couple: null })),
    ]);
    setMe(userRes.user);
    setNickname(userRes.user?.display_name || '');
    setDevices(deviceRes.devices || []);
    setCouple(coupleRes.couple || null);
  }

  useEffect(() => {
    refresh().catch((ex) => setErr(errorText(ex)));
  }, []);

  function flash(okText) {
    setErr('');
    setMsg(okText);
  }

  const unlink = couple?.unlink;
  const partner = couple?.members?.find((m) => !m.is_me);
  const activeDevices = devices.filter((d) => !d.revoked_at);
  const revokedDevices = devices.filter((d) => d.revoked_at && isToday(d.revoked_at || d.last_seen_at || d.created_at));
  const visibleDevices = showRevoked ? [...activeDevices, ...revokedDevices] : activeDevices;

  return (
    <div className="trust">
      <header className="trust-hero">
        <p className="trust-kicker">Privacy & safety</p>
        <h1>Trust Center</h1>
        <p>Manage receipts, two-factor login, signed-in browsers, your data, and pairing.</p>
      </header>

      {err ? <p className="err trust-banner">{err}</p> : null}
      {msg ? <p className="ok trust-banner">{msg}</p> : null}

      <section className="trust-card">
        <h2>Chat avatar</h2>
        <p>Use the first letter of your nickname, or pick an emoji. Your partner sees this next to your messages.</p>
        <form
          className="trust-form avatar-nick"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy('nick');
            setErr('');
            try {
              const d = await api.put('/trust/profile', { display_name: nickname, avatar_key: me?.avatar_key || 'initial' });
              setMe(d.user);
              setNickname(d.user.display_name || '');
              flash('Nickname saved. The letter avatar uses the first character.');
            } catch (ex) {
              setErr(errorText(ex));
            } finally {
              setBusy('');
            }
          }}
        >
          <label>Nickname</label>
          <input
            value={nickname}
            maxLength={100}
            onChange={(e) => setNickname(e.target.value)}
            placeholder="How you appear in chat"
            required
          />
          <button className="btn" disabled={busy === 'nick' || !nickname.trim()}>Save nickname</button>
        </form>
        <div className="avatar-preview-row">
          <div className={`msg-avatar face me preview ${usesLetterAvatar(me?.avatar_key) ? 'letter' : ''}`}>
            {avatarGlyph(me?.avatar_key) || initialsFrom(nickname || me?.display_name)}
          </div>
          <span>You{nickname || me?.display_name ? ` · ${nickname || me.display_name}` : ''}</span>
          {partner ? (
            <>
              <div className={`msg-avatar face preview ${usesLetterAvatar(partner.avatar_key) ? 'letter' : ''}`}>
                {avatarGlyph(partner.avatar_key) || initialsFrom(partner.display_name)}
              </div>
              <span>{partner.display_name || 'Partner'}</span>
            </>
          ) : null}
        </div>
        <div className="avatar-grid" role="listbox" aria-label="Chat avatars">
          <button
            type="button"
            role="option"
            aria-selected={usesLetterAvatar(me?.avatar_key)}
            className={`avatar-pick letter ${usesLetterAvatar(me?.avatar_key) ? 'on' : ''}`}
            title="Use nickname initial"
            onClick={async () => {
              setBusy('avatar');
              setErr('');
              try {
                const d = await api.put('/trust/profile', { avatar_key: 'initial', display_name: nickname || me?.display_name });
                setMe(d.user);
                flash('Chat will show the first letter of your nickname.');
              } catch (ex) {
                setErr(errorText(ex));
              } finally {
                setBusy('');
              }
            }}
          >
            {initialsFrom(nickname || me?.display_name)}
          </button>
          {AVATARS.map((a) => (
            <button
              key={a.key}
              type="button"
              role="option"
              aria-selected={me?.avatar_key === a.key}
              className={`avatar-pick ${me?.avatar_key === a.key ? 'on' : ''}`}
              onClick={async () => {
                setBusy('avatar');
                setErr('');
                try {
                  const d = await api.put('/trust/profile', { avatar_key: a.key });
                  setMe(d.user);
                  flash('Chat avatar updated. It will show on new messages and when your partner refreshes chat.');
                } catch (ex) {
                  setErr(errorText(ex));
                } finally {
                  setBusy('');
                }
              }}
            >
              {a.glyph}
            </button>
          ))}
        </div>
      </section>

      <section className="trust-card">
        <h2>On this device</h2>
        <p>These choices stay in this browser. They are not sent to your partner.</p>
        <label className="trust-switch">
          <input
            type="checkbox"
            checked={hideReceipts}
            onChange={(e) => {
              localStorage.setItem('hideReceipts', e.target.checked ? '1' : '0');
              setHideReceipts(e.target.checked);
            }}
          />
          <span>
            <strong>Hide sent/read ticks and notification text</strong>
            <em>You will not see Sent/Read on your messages. New-message alerts will not include a preview. Your partner can still see receipts on their device.</em>
          </span>
        </label>
      </section>

      <section className="trust-card">
        <div className="trust-card-head">
          <h2>Two-factor authentication</h2>
          <span className={`trust-pill ${me?.totp_enabled ? 'on' : ''}`}>{me?.totp_enabled ? 'On' : 'Off'}</span>
        </div>
        <p>After this is on, login needs a code from your authenticator app as well as your password.</p>
        {!me?.totp_enabled ? (
          <>
            <button
              className="btn"
              type="button"
              disabled={busy === '2fa-setup'}
              onClick={async () => {
                setBusy('2fa-setup');
                setErr('');
                try {
                  const d = await api.post('/auth/2fa/setup', {});
                  setOtpauth(d.otpauth);
                  setQr(d.qrDataUrl);
                  flash('Scan the QR with your authenticator app, then enter a code to turn 2FA on.');
                } catch (ex) {
                  setErr(errorText(ex));
                } finally {
                  setBusy('');
                }
              }}
            >
              {qr ? 'Get a new QR code' : 'Set up authenticator'}
            </button>
            {qr ? <img className="trust-qr" alt="Authenticator QR code" src={qr} /> : null}
            {otpauth ? <p className="trust-otpauth">{otpauth}</p> : null}
            <form
              className="trust-form"
              onSubmit={async (e) => {
                e.preventDefault();
                setBusy('2fa-on');
                setErr('');
                try {
                  await api.post('/auth/2fa/confirm', { totp: new FormData(e.target).get('totp') });
                  e.target.reset();
                  setOtpauth('');
                  setQr('');
                  await refresh();
                  flash('Two-factor authentication is on.');
                } catch (ex) {
                  setErr(errorText(ex));
                } finally {
                  setBusy('');
                }
              }}
            >
              <label>Authenticator code</label>
              <input name="totp" inputMode="numeric" autoComplete="one-time-code" placeholder="123456" required />
              <button className="btn" disabled={busy === '2fa-on'}>Turn on 2FA</button>
            </form>
          </>
        ) : (
          <form
            className="trust-form"
            onSubmit={async (e) => {
              e.preventDefault();
              const fd = new FormData(e.target);
              setBusy('2fa-off');
              setErr('');
              try {
                await api.post('/auth/2fa/disable', { password: fd.get('password'), totp: fd.get('totp') });
                e.target.reset();
                await refresh();
                flash('Two-factor authentication is off.');
              } catch (ex) {
                setErr(errorText(ex));
              } finally {
                setBusy('');
              }
            }}
          >
            <p>Turn it off with your password and a current authenticator code.</p>
            <label>Password</label>
            <input name="password" type="password" required />
            <label>Authenticator code</label>
            <input name="totp" inputMode="numeric" autoComplete="one-time-code" required />
            <button className="btn ghost" disabled={busy === '2fa-off'}>Turn off 2FA</button>
          </form>
        )}
      </section>

      <section className="trust-card">
        <h2>Signed-in browsers</h2>
        <p>Revoking a session blocks its refresh token. A tab that is already open may stay signed in for a few minutes.</p>
        {activeDevices.length === 0 ? <p>No active sessions.</p> : null}
        <ul className="trust-devices">
          {visibleDevices.map((d) => {
            const current = currentDeviceId && String(d.id) === String(currentDeviceId);
            return (
              <li key={d.id} className={`trust-device ${d.revoked_at ? 'off' : ''}`}>
                <div>
                  <strong>{d.device_label || 'This browser'}</strong>
                  {current && !d.revoked_at ? <span className="trust-pill on">This browser</span> : null}
                  {d.revoked_at ? <span className="trust-pill">Revoked</span> : null}
                  <p>Last seen {formatWhen(d.last_seen_at || d.created_at)}</p>
                </div>
                {!d.revoked_at ? (
                  <button
                    className="btn ghost"
                    type="button"
                    onClick={async () => {
                      setBusy(`dev-${d.id}`);
                      setErr('');
                      try {
                        await api.del(`/trust/devices/${d.id}`);
                        if (current) {
                          clearTokens();
                          resetSocket();
                          nav('/login');
                          return;
                        }
                        await refresh();
                        flash('That session can no longer refresh.');
                      } catch (ex) {
                        setErr(errorText(ex));
                      } finally {
                        setBusy('');
                      }
                    }}
                  >
                    Revoke
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
        {revokedDevices.length > 0 ? (
          <button className="trust-link" type="button" onClick={() => setShowRevoked((open) => !open)}>
            {showRevoked
              ? 'Hide revoked sessions from today'
              : `Show ${revokedDevices.length} revoked session${revokedDevices.length === 1 ? '' : 's'} from today`}
          </button>
        ) : null}
      </section>

      <section className="trust-card">
        <h2>Your data</h2>
        <p>Download a copy of your profile, devices, moods, boundary answers, and pairing summary. Chat bodies stay encrypted on the server and are not included.</p>
        <button
          className="btn"
          type="button"
          disabled={busy === 'export'}
          onClick={async () => {
            setBusy('export');
            setErr('');
            try {
              const data = await api.get('/trust/export');
              const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
              const url = URL.createObjectURL(blob);
              const a = document.createElement('a');
              a.href = url;
              a.download = `couples-export-${new Date().toISOString().slice(0, 10)}.json`;
              a.click();
              URL.revokeObjectURL(url);
              flash('Export downloaded.');
            } catch (ex) {
              setErr(errorText(ex));
            } finally {
              setBusy('');
            }
          }}
        >
          Download export
        </button>
      </section>

      <section className="trust-card">
        <h2>Unlink partner</h2>
        {!couple || couple.status === 'unlinked' ? (
          <p>You are not in an active pairing.</p>
        ) : unlink?.pending ? (
          <>
            <p>
              {unlink.requested_by_me
                ? `You requested an unlink. You can confirm after ${hoursLabel(unlink.hours_left)}. ${partner?.display_name || 'Your partner'} can confirm now.`
                : `${partner?.display_name || 'Your partner'} requested an unlink. You can confirm now.`}
            </p>
            <button
              className="btn ghost"
              type="button"
              disabled={busy === 'unlink-confirm' || !unlink.can_confirm}
              onClick={async () => {
                setBusy('unlink-confirm');
                setErr('');
                try {
                  await api.post('/couples/unlink/confirm', {});
                  flash('You are unlinked. Pair again when you both want to.');
                  nav('/pair');
                } catch (ex) {
                  setErr(errorText(ex));
                } finally {
                  setBusy('');
                }
              }}
            >
              {unlink.can_confirm ? 'Confirm unlink' : `Wait ${hoursLabel(unlink.hours_left)}`}
            </button>
          </>
        ) : (
          <>
            <p>Either of you can request an unlink. The other person can confirm right away. If you confirm your own request, you wait {unlink?.cooldown_hours || 48} hours.</p>
            <button
              className="btn ghost"
              type="button"
              disabled={busy === 'unlink-request'}
              onClick={async () => {
                setBusy('unlink-request');
                setErr('');
                try {
                  const d = await api.post('/couples/unlink/request', {});
                  setCouple(d);
                  flash('Unlink requested. Your partner can confirm now.');
                } catch (ex) {
                  setErr(errorText(ex));
                } finally {
                  setBusy('');
                }
              }}
            >
              Request unlink
            </button>
          </>
        )}
      </section>

      <section className="trust-card danger">
        <h2>Delete account</h2>
        <p>This signs you out, revokes sessions, unlinks a pairing, and removes this login. It cannot be undone.</p>
        {!deleteOpen ? (
          <button className="btn ghost danger-btn" type="button" onClick={() => setDeleteOpen(true)}>
            Delete my account
          </button>
        ) : (
          <form
            className="trust-form"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy('delete');
              setErr('');
              try {
                await api.post('/trust/account/delete', { password: new FormData(e.target).get('password') });
                clearTokens();
                resetSocket();
                nav('/login');
              } catch (ex) {
                setErr(errorText(ex));
              } finally {
                setBusy('');
              }
            }}
          >
            <label>Confirm with your password</label>
            <input name="password" type="password" required />
            <div className="trust-actions">
              <button className="btn ghost danger-btn" disabled={busy === 'delete'}>Permanently delete</button>
              <button className="btn ghost" type="button" onClick={() => setDeleteOpen(false)}>Cancel</button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
