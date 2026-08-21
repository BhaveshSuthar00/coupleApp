import { NavLink, Navigate, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { clearTokens, getAccessToken, getRefreshToken, setTokens } from './storage.js';
import { getSocket, resetSocket } from './socket.js';
import { MechanicView, usePause } from './components/mechanics.jsx';
import { errorText } from './errors.js';
import { deviceLabel } from './device.js';
import { TrustCenterPage } from './TrustCenter.jsx';
import { TiersPageInner } from './TiersPage.jsx';
import { GamesHubInner } from './GamesHub.jsx';
import { DashboardInner } from './Dashboard.jsx';
import { ConsentInner } from './ConsentPage.jsx';
import { ChatGameProvider, ChatGameButton } from './ChatGames.jsx';
import { MoodStrip, upsertMood } from './mood.jsx';
import { avatarGlyph, initialsFrom } from './avatars.js';
import { UnlinkNotice, partnerRequestedUnlink } from './UnlinkNotice.jsx';

function AuthLayout({ children }) {
  return <div className="page">{children}</div>;
}

function showBrowserNotice({ title, body, tag, href }) {
  if (typeof Notification === 'undefined') return;
  if (Notification.permission !== 'granted') return;
  try {
    const n = new Notification(title, { body, tag });
    n.onclick = () => {
      window.focus();
      n.close();
      if (href && !window.location.pathname.startsWith(href)) window.location.assign(href);
    };
  } catch {
    /* notifications can fail in insecure contexts */
  }
}

function showChatNotification(body) {
  showBrowserNotice({
    title: 'New message from your partner',
    body: body || 'Open chat to read it.',
    tag: 'couples-chat',
    href: '/chat',
  });
}

let sharedUnread = 0;
const unreadWatchers = new Set();
function bumpSharedUnread() {
  sharedUnread += 1;
  unreadWatchers.forEach((fn) => fn(sharedUnread));
}
function clearSharedUnread() {
  sharedUnread = 0;
  unreadWatchers.forEach((fn) => fn(0));
}

function Shell({ children, coupleStatus }) {
  const { paused, pause, resume, refresh, pauseError, coupleStatus: liveStatus } = usePause();
  const nav = useNavigate();
  const loc = useLocation();
  const status = coupleStatus || liveStatus;
  const unpaired = status && status !== 'active';
  const canPause = status === 'active' || status === 'paused';
  const fill = loc.pathname.startsWith('/chat');
  const [unread, setUnread] = useState(sharedUnread);
  const [toast, setToast] = useState(null);
  const [liveInvite, setLiveInvite] = useState(null);
  const [meId, setMeId] = useState(null);
  const [unlinkNotice, setUnlinkNotice] = useState(null);
  const [unlinkBusy, setUnlinkBusy] = useState(false);

  useEffect(() => {
    refresh();
    api.get('/auth/me').then((d) => setMeId(d.user?.id)).catch(() => {});
    api.get('/couples/me').then((d) => {
      const couple = d.couple;
      if (partnerRequestedUnlink(couple)) {
        const partner = couple.members?.find((m) => !m.is_me);
        setUnlinkNotice({ name: partner?.display_name || 'Your partner' });
      }
    }).catch(() => {});
    api.get('/sessions/live-invite').then((d) => {
      const invite = d.invite;
      if (invite && !invite.is_host) setLiveInvite(invite);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    unreadWatchers.add(setUnread);
    setUnread(sharedUnread);
    return () => unreadWatchers.delete(setUnread);
  }, []);

  useEffect(() => {
    if (fill) clearSharedUnread();
  }, [fill]);

  useEffect(() => {
    const s = getSocket();
    if (!s) return undefined;
    if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
    const onNotify = (payload) => {
      if (window.location.pathname.startsWith('/chat') && document.visibilityState === 'visible') return;
      bumpSharedUnread();
      const hidePreview = localStorage.getItem('hideReceipts') === '1';
      const preview = hidePreview ? 'New message from your partner' : String(payload?.body || 'New message from your partner');
      setToast(preview);
      showChatNotification(preview);
    };
    s.on('chat:notify', onNotify);
    const onInvite = (payload) => {
      if (String(payload.host_user_id) === String(meId)) return;
      setLiveInvite(payload);
    };
    const onLiveReady = () => setLiveInvite(null);
    const onInviteDeclined = () => setLiveInvite(null);
    s.on('session:invite', onInvite);
    s.on('session:live-ready', onLiveReady);
    s.on('session:invite-declined', onInviteDeclined);
    const onUnlinkRequested = (payload) => {
      if (String(payload.requested_by) === String(meId)) return;
      const name = payload.requested_by_name || 'Your partner';
      setUnlinkNotice({ name });
      setToast(`${name} requested an unlink. You can confirm now.`);
      showBrowserNotice({
        title: 'Unlink requested',
        body: `${name} requested an unlink. Open Home or Pair to confirm.`,
        tag: 'couples-unlink',
        href: '/dashboard',
      });
    };
    const onUnlinked = () => {
      setUnlinkNotice(null);
      if (!window.location.pathname.startsWith('/pair')) nav('/pair');
    };
    s.on('couple:unlink-requested', onUnlinkRequested);
    s.on('couple:unlinked', onUnlinked);
    return () => {
      s.off('chat:notify', onNotify);
      s.off('session:invite', onInvite);
      s.off('session:live-ready', onLiveReady);
      s.off('session:invite-declined', onInviteDeclined);
      s.off('couple:unlink-requested', onUnlinkRequested);
      s.off('couple:unlinked', onUnlinked);
    };
  }, [meId, nav]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = window.setTimeout(() => setToast(null), 5000);
    return () => window.clearTimeout(t);
  }, [toast]);

  return (
    <div className="shell">
      {unpaired ? (
        <div className="banner">Pairing required — status: {status}. Games and chat stay locked until both of you accept.</div>
      ) : null}
      {paused ? (
        <div className="banner">
          Session paused. Content is halted. <button className="btn" type="button" onClick={resume}>Resume</button>
        </div>
      ) : null}
      {pauseError ? <div className="banner">{pauseError}</div> : null}
      {unlinkNotice && loc.pathname !== '/dashboard' && loc.pathname !== '/pair' ? (
        <div className="banner live-invite-banner unlink-banner">
          {unlinkNotice.name} requested an unlink. You can confirm now.
          <button
            className="btn"
            type="button"
            disabled={unlinkBusy}
            onClick={async () => {
              setUnlinkBusy(true);
              try {
                await api.post('/couples/unlink/confirm', {});
                setUnlinkNotice(null);
                nav('/pair');
              } catch (ex) {
                setToast(errorText(ex));
              } finally {
                setUnlinkBusy(false);
              }
            }}
          >
            Confirm unlink
          </button>
          <button className="btn ghost" type="button" onClick={() => nav('/dashboard')}>
            Home
          </button>
        </div>
      ) : null}
      {liveInvite && !loc.pathname.startsWith(`/session/${liveInvite.id}`) ? (
        <div className="banner live-invite-banner">
          {liveInvite.host_name || 'Your partner'} wants to play {liveInvite.game_name || 'a game'} live.
          <button
            className="btn"
            type="button"
            onClick={async () => {
              try {
                await api.post(`/sessions/${liveInvite.id}/join`, {});
                const sid = liveInvite.id;
                setLiveInvite(null);
                nav(`/session/${sid}`);
              } catch (ex) {
                setLiveInvite(null);
                setToast(errorText(ex));
              }
            }}
          >
            Join
          </button>
          <button
            className="btn ghost"
            type="button"
            onClick={async () => {
              try {
                await api.post(`/sessions/${liveInvite.id}/decline`, {});
              } catch {
                /* invite may already be gone */
              }
              setLiveInvite(null);
            }}
          >
            Not now
          </button>
        </div>
      ) : null}
      <header className="topbar">
        <span className="brand"><span className="brand-mark" />Couples</span>
        <nav>
          <NavLink to="/pair">Pair</NavLink>
          <NavLink to="/dashboard">Home</NavLink>
          <NavLink to="/games">Games</NavLink>
          <NavLink to="/chat" onClick={() => clearSharedUnread()}>
            Chat
            {unread > 0 ? <span className="nav-badge">{unread > 9 ? '9+' : unread}</span> : null}
          </NavLink>
          <NavLink to="/tiers">Tiers</NavLink>
          <NavLink to="/settings">Trust Center</NavLink>
        </nav>
        <div className="topbar-actions">
          <button className="pause" type="button" disabled={!canPause} onClick={pause}>Pause / Safe word</button>
          <button
            className="btn ghost"
            type="button"
            onClick={() => {
              api.post('/auth/logout', { refreshToken: getRefreshToken() }).catch(() => {});
              clearTokens();
              resetSocket();
              nav('/login');
            }}
          >
            Log out
          </button>
        </div>
      </header>
      {toast ? (
        <button className="chat-toast" type="button" onClick={() => { setToast(null); nav('/chat'); }}>
          {toast}
        </button>
      ) : null}
      <div className={fill ? 'page-fill' : 'page'}>{children}</div>
    </div>
  );
}

function Private({ children }) {
  if (!getAccessToken()) return <Navigate to="/login" replace />;
  return children;
}

function RequirePaired({ children }) {
  const [ready, setReady] = useState(null);
  useEffect(() => {
    api.get('/couples/me').then((d) => {
      setReady(d.couple?.status === 'active');
    }).catch(() => setReady(false));
  }, []);
  if (ready === null) return <Shell coupleStatus="checking"><p>Loading…</p></Shell>;
  if (!ready) return <Navigate to="/pair" replace />;
  return children;
}

function RequireVerified({ children }) {
  const [ok, setOk] = useState(null);
  useEffect(() => {
    api.get('/auth/me').then((d) => setOk(Boolean(d.user?.email_verified_at))).catch(() => setOk(false));
  }, []);
  if (ok === null) return <Shell><p>Loading…</p></Shell>;
  if (!ok) return <Navigate to="/verify-email" replace />;
  return children;
}

function Signup() {
  const nav = useNavigate();
  const [err, setErr] = useState('');
  async function onSubmit(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const data = await api.post('/auth/signup', { ...Object.fromEntries(fd), device_label: deviceLabel() });
      setTokens(data);
      nav('/verify-email', { state: { verifyUrl: data.verifyUrl } });
    } catch (ex) {
      setErr(errorText(ex));
    }
  }
  return (
    <AuthLayout>
      <div className="card">
        <h1>Create account</h1>
        <p>You must be 18 or older. Date of birth is checked on the server.</p>
        {err ? <p className="err">{err}</p> : null}
        <form onSubmit={onSubmit}>
          <label>Email</label><input name="email" type="email" required />
          <label>Password</label><input name="password" type="password" minLength={10} required />
          <label>Display name</label><input name="display_name" required />
          <label>Date of birth</label><input name="date_of_birth" type="date" required />
          <button className="btn">Sign up</button>
        </form>
        <p><a href="/login">Already have an account</a></p>
      </div>
    </AuthLayout>
  );
}

function Login() {
  const nav = useNavigate();
  const [err, setErr] = useState('');
  const [needTotp, setNeedTotp] = useState(false);
  async function onSubmit(e) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    try {
      const data = await api.post('/auth/login', { ...body, device_label: deviceLabel() });
      setTokens(data);
      nav('/pair');
    } catch (ex) {
      if (ex.message === 'totp_required' || ex.payload?.error === 'totp_required') setNeedTotp(true);
      setErr(errorText(ex));
    }
  }
  return (
    <AuthLayout>
      <div className="card">
        <h1>Log in</h1>
        {err ? <p className="err">{err}</p> : null}
        <form onSubmit={onSubmit}>
          <label>Email</label><input name="email" type="email" required />
          <label>Password</label><input name="password" type="password" required />
          {needTotp ? <><label>Authenticator code</label><input name="totp" /></> : null}
          <button className="btn">Log in</button>
        </form>
        <p><a href="/signup">Create account</a></p>
      </div>
    </AuthLayout>
  );
}

function VerifyEmail() {
  const nav = useNavigate();
  const loc = useLocation();
  const queryToken = new URLSearchParams(window.location.search).get('token') || '';
  const stateUrl = loc.state?.verifyUrl || '';
  let fromLink = '';
  try {
    if (stateUrl) fromLink = new URL(stateUrl).searchParams.get('token') || '';
  } catch {
    fromLink = '';
  }
  const [token, setToken] = useState(queryToken || fromLink);
  const [verifyUrl, setVerifyUrl] = useState(stateUrl);
  const [err, setErr] = useState('');
  const [ok, setOk] = useState('');

  useEffect(() => {
    if (loc.state?.verifyUrl) setVerifyUrl(loc.state.verifyUrl);
  }, [loc.state]);

  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    api.post('/auth/verify-email', { token }).then((data) => {
      if (cancelled) return;
      setTokens(data);
      nav('/pair');
    }).catch((ex) => {
      if (!cancelled) setErr(errorText(ex));
    });
    return () => { cancelled = true; };
  }, []);

  async function go(e) {
    e.preventDefault();
    setErr('');
    try {
      const data = await api.post('/auth/verify-email', { token });
      setTokens(data);
      nav('/pair');
    } catch (ex) {
      setErr(errorText(ex));
    }
  }

  return (
    <div className="page card">
      <h1>Verify email</h1>
      <p>Open the link from your email, or paste the token below. In local dev the link is also printed in the API console.</p>
      {verifyUrl ? (
        <p>
          Dev verify link: <a href={verifyUrl}>{verifyUrl}</a>{' '}
          <button
            className="btn ghost"
            type="button"
            onClick={async () => {
              await navigator.clipboard.writeText(verifyUrl);
              setOk('Link copied');
            }}
          >
            Copy link
          </button>
        </p>
      ) : null}
      {err ? <p className="err">{err}</p> : null}
      {ok ? <p className="ok">{ok}</p> : null}
      <form onSubmit={go}>
        <label>Token</label>
        <textarea value={token} onChange={(e) => setToken(e.target.value)} />
        <button className="btn">Verify</button>
      </form>
    </div>
  );
}

function Pair() {
  const nav = useNavigate();
  const [couple, setCouple] = useState(null);
  const [code, setCode] = useState('');
  const [err, setErr] = useState('');
  const [copied, setCopied] = useState(false);

  async function load() {
    const d = await api.get('/couples/me');
    setCouple(d.couple);
    return d.couple;
  }

  useEffect(() => {
    load().catch(() => {});
    const t = setInterval(() => load().catch(() => {}), 4000);
    const s = getSocket();
    const onUnlink = () => load().catch(() => {});
    const onUnlinked = () => load().then((next) => {
      if (!next || next.status === 'unlinked') nav('/pair');
    }).catch(() => {});
    if (s) {
      s.on('couple:unlink-requested', onUnlink);
      s.on('couple:unlinked', onUnlinked);
    }
    return () => {
      clearInterval(t);
      if (!s) return;
      s.off('couple:unlink-requested', onUnlink);
      s.off('couple:unlinked', onUnlinked);
    };
  }, []);

  const me = couple?.members?.find((m) => m.is_me);
  const partner = couple?.members?.find((m) => !m.is_me);
  const bothAccepted = couple?.members?.length === 2 && couple.members.every((m) => m.accepted_at);

  async function afterAccept() {
    const next = await load();
    if (next?.status === 'active') nav('/consent');
  }

  return (
    <Shell coupleStatus={couple?.status || 'not paired'}>
      <div className="card">
        <h1>Pair with your partner</h1>
        <UnlinkNotice couple={couple} />
        <p>Two accounts stay separate until you share an invite code. The person who joins still needs to click accept. The person who created the code is already marked as accepted.</p>
        {err ? <p className="err">{err}</p> : null}

        {!couple ? (
          <>
            <h2>Account 1 — create a code</h2>
            <button className="btn" onClick={async () => {
              setErr('');
              try {
                const c = await api.post('/couples/invite', {});
                setCouple(c);
              } catch (ex) {
                setErr(errorText(ex));
              }
            }}>Create invite code</button>
            <h2>Account 2 — join with a code</h2>
            <label>Invite code from your partner</label>
            <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. A1B2C3D4" />
            <button className="btn ghost" onClick={async () => {
              setErr('');
              try {
                const c = await api.post('/couples/redeem', { code });
                setCouple(c);
              } catch (ex) {
                setErr(errorText(ex));
              }
            }}>Join with code</button>
          </>
        ) : (
          <>
            <p><strong>Pairing status: {couple.status === 'active' ? 'active' : couple.status}</strong></p>
            <p>Invite code: <strong style={{ letterSpacing: '0.12em', fontSize: '1.4rem' }}>{couple.invite_code}</strong></p>
            <button className="btn ghost" type="button" onClick={async () => {
              await navigator.clipboard.writeText(couple.invite_code);
              setCopied(true);
            }}>{copied ? 'Copied' : 'Copy code'}</button>
            <p>On the other account: open <strong>Pair</strong> in the header, paste this code, then click Join.</p>
            <h2>Members</h2>
            <ul>
              {(couple.members || []).map((m) => (
                <li key={m.user_id}>
                  {m.display_name} {m.is_me ? '(you)' : '(partner)'} — {m.accepted_at ? 'accepted' : 'waiting to accept'}
                </li>
              ))}
              {!partner ? <li>Waiting for partner to redeem the code…</li> : null}
            </ul>
            {couple.status !== 'active' && me && !me.accepted_at ? (
              <button className="btn" onClick={async () => { await api.post('/couples/accept', {}); await afterAccept(); }}>
                I accept this pairing
              </button>
            ) : null}
            {couple.status !== 'active' && me?.accepted_at && !bothAccepted ? (
              <p>You have accepted. Wait for your partner to log in, join, and click accept.</p>
            ) : null}
            {couple.status === 'active' ? (
              <button className="btn" onClick={() => nav('/consent')}>Continue to consent</button>
            ) : null}
          </>
        )}
      </div>
    </Shell>
  );
}

function Consent() {
  return (
    <Shell>
      <ConsentInner />
    </Shell>
  );
}

function Dashboard() {
  return (
    <Shell>
      <DashboardInner />
    </Shell>
  );
}

function GamesHub() {
  return (
    <Shell>
      <GamesHubInner />
    </Shell>
  );
}

function SessionPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const { paused } = usePause();
  const [mechanic, setMechanic] = useState('prompt_response');
  const [mode, setMode] = useState('async');
  const [item, setItem] = useState(null);
  const [extra, setExtra] = useState(null);
  const [gameName, setGameName] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(true);
  const busyRef = useRef(false);

  async function applyNext(d) {
    setItem(d.item);
    setExtra(d);
  }

  async function withBusy(fn) {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    try {
      await fn();
      return true;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  async function next() {
    try {
      const d = await api.post(`/sessions/${id}/next`, {});
      await applyNext(d);
      setErr('');
    } catch (ex) {
      setErr(errorText(ex));
    }
  }

  useEffect(() => {
    let cancelled = false;
    busyRef.current = true;
    setBusy(true);
    (async () => {
      try {
        const d = await api.get(`/sessions/${id}`);
        if (cancelled) return;
        setMechanic(d.mechanic);
        setMode(d.session?.mode || d.mode || 'async');
        setGameName(d.game_name || d.session?.GameType?.name || d.session?.game_type?.name || '');
        const pending = Boolean(d.waiting_for_partner || d.session?.status === 'pending');
        setWaiting(pending);
        setIsHost(Boolean(d.is_host));
        if (!pending) {
          const n = await api.post(`/sessions/${id}/next`, {});
          if (cancelled) return;
          await applyNext(n);
        }
        setErr('');
      } catch (ex) {
        if (!cancelled) setErr(errorText(ex));
      } finally {
        if (!cancelled) {
          busyRef.current = false;
          setBusy(false);
        }
      }
    })();
    const s = getSocket();
    const onNext = (payload) => {
      if (String(payload.sessionId) !== String(id) || !payload.result) return;
      applyNext(payload.result);
    };
    const onEvent = (payload) => {
      if (String(payload.sessionId) !== String(id)) return;
      if (payload.extra) setExtra((prev) => ({ ...(prev || {}), ...payload.extra }));
    };
    const onDone = (payload) => {
      if (String(payload.id) !== String(id)) return;
      nav('/games');
    };
    const onReady = (payload) => {
      if (String(payload.id) !== String(id)) return;
      setWaiting(false);
      next();
    };
    const onDeclined = (payload) => {
      if (String(payload.id) !== String(id)) return;
      nav('/games');
    };
    if (s) {
      s.on('session:next', onNext);
      s.on('session:event', onEvent);
      s.on('session:completed', onDone);
      s.on('session:live-ready', onReady);
      s.on('session:invite-declined', onDeclined);
    }
    return () => {
      cancelled = true;
      if (s) {
        s.off('session:next', onNext);
        s.off('session:event', onEvent);
        s.off('session:completed', onDone);
        s.off('session:live-ready', onReady);
        s.off('session:invite-declined', onDeclined);
      }
    };
  }, [id]);

  async function respond(body) {
    const ran = await withBusy(async () => {
      try {
        const d = await api.post(`/sessions/${id}/events`, {
          event_type: 'responded',
          content_item_id: item?.id,
          response_body: body,
        });
        setExtra(d.extra);
        const wait = d.extra?.waitingFor === 'partner' || (mode === 'sync' && !d.extra?.reveal);
        if (d.extra?.deliveredChat && !wait) {
          await new Promise((r) => setTimeout(r, 600));
        }
        if (!wait && !d.extra?.reveal) await next();
      } catch (ex) {
        setErr(errorText(ex));
        throw ex;
      }
    });
    if (!ran) {
      const err = new Error('busy');
      err.code = 'busy';
      throw err;
    }
  }

  async function skip() {
    await withBusy(async () => {
      try {
        await api.post(`/sessions/${id}/events`, {
          event_type: 'skipped',
          content_item_id: item?.id,
        });
        await next();
      } catch (ex) {
        setErr(errorText(ex));
      }
    });
  }

  async function requestNext() {
    await withBusy(next);
  }

  async function joinLive() {
    await withBusy(async () => {
      try {
        await api.post(`/sessions/${id}/join`, {});
        setWaiting(false);
        await next();
      } catch (ex) {
        setErr(errorText(ex));
      }
    });
  }

  async function declineLive() {
    await withBusy(async () => {
      try {
        await api.post(`/sessions/${id}/decline`, {});
        nav('/games');
      } catch (ex) {
        setErr(errorText(ex));
      }
    });
  }

  async function complete() {
    await withBusy(async () => {
      try {
        await api.post(`/sessions/${id}/complete`, {});
        nav('/games');
      } catch (ex) {
        setErr(errorText(ex));
      }
    });
  }

  const deckEmpty = Boolean(extra?.done) && !item && !busy && !waiting;
  const live = mode === 'sync';
  const title = waiting
    ? (isHost ? 'Waiting for your partner' : 'Join this live game')
    : deckEmpty
      ? "You're all caught up"
      : 'Your turn';

  return (
    <Shell>
      <div className={`card session-card${deckEmpty ? ' session-card-done' : ''}`}>
        <header className="session-head">
          <div>
            <p className="session-kicker">{gameName || 'Game'}</p>
            <h1>{title}</h1>
          </div>
          <span className={`session-pill${live ? ' live' : ''}`}>
            {waiting ? 'Live invite' : live ? 'Playing live' : 'Play anytime'}
          </span>
        </header>
        {err ? <p className="err">{err}</p> : null}
        {paused ? (
          <p className="session-paused">Content is paused. Resume from the header when you both want to continue.</p>
        ) : waiting ? (
          <div className="session-empty">
            {isHost ? (
              <>
                <p className="session-empty-title">Invite sent</p>
                <p className="muted">
                  Your partner needs to accept this live game before prompts start. You'll both see the same round once they join.
                </p>
              </>
            ) : (
              <>
                <p className="session-empty-title">Your partner wants to play live</p>
                <p className="muted">
                  Join to start together. If you pass, they can start another game later.
                </p>
                <div className="session-actions">
                  <button className="btn" type="button" disabled={busy} onClick={joinLive}>
                    {busy ? 'Joining…' : 'Join live game'}
                  </button>
                </div>
              </>
            )}
          </div>
        ) : (
          <MechanicView
            mechanic={mechanic}
            item={item}
            extra={extra}
            busy={busy}
            onRespond={respond}
            onSkip={skip}
            onNext={requestNext}
          />
        )}
        <div className="session-foot">
          <button
            className={deckEmpty ? 'btn' : 'btn ghost'}
            type="button"
            disabled={busy}
            onClick={waiting ? declineLive : complete}
          >
            {waiting ? (isHost ? 'Cancel invite' : 'Not now') : 'End session'}
          </button>
        </div>
      </div>
    </Shell>
  );
}

function IconLock() {
  return (
    <svg className="chat-ico" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="5" y="10" width="14" height="11" rx="2.5" fill="currentColor" />
      <path d="M8 10V8a4 4 0 1 1 8 0v2" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" />
      <circle cx="12" cy="15.5" r="1.35" fill="var(--bg)" />
    </svg>
  );
}
function IconHeart() {
  return (
    <svg className="chat-ico" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M12 21.35 10.55 20.03C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35Z"
      />
    </svg>
  );
}
function IconSpark() {
  return (
    <svg className="chat-ico" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M12 2 13.2 8.8 20 10 13.2 11.2 12 18 10.8 11.2 4 10 10.8 8.8 12 2Z" />
    </svg>
  );
}
function IconSend() {
  return (
    <svg className="chat-ico send" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M3 11.5 20 3.5 12.2 21l-.9-7.2L3 11.5Z" />
    </svg>
  );
}
function IconCheck() {
  return (
    <svg className="chat-ico checks" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M5 12.5 9 16.5 19 7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function IconChecks() {
  return (
    <svg className="chat-ico checks" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4.5 12.5 8 16l7.5-8" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 14.5 14 16.5 21 9" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function chatTime(value) {
  if (!value) return '';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function IconReply() {
  return (
    <svg className="chat-ico" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M10 9V5L3 12l7 7v-4.1c5 0 8.5 1.6 11 5.1-1-5-4-10-11-11Z"
      />
    </svg>
  );
}
function IconSmile() {
  return (
    <svg className="chat-ico" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
      <circle cx="9" cy="10" r="1.2" fill="currentColor" />
      <circle cx="15" cy="10" r="1.2" fill="currentColor" />
      <path d="M8.2 14.2c1.2 1.6 2.7 2.3 3.8 2.3s2.6-.7 3.8-2.3" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

const EMOJI_PACKS = {
  classic: {
    label: 'Classic',
    glyphs: ['😀', '😂', '😍', '🥰', '😘', '😊', '😉', '😭', '🥺', '😎', '🤩', '😴', '🤔', '❤️', '💕', '✨', '🔥', '👍', '👏', '🙌', '🎉', '🌹', '🌙', '☀️', '☕', '🍷', '🍫', '🎵'],
  },
  spicy: {
    label: 'Spicy',
    glyphs: ['😈', '😏', '🥵', '💋', '🫦', '👅', '🍑', '🍆', '🍒', '🌶️', '💦', '🤤', '😳', '🖤', '❤️‍🔥', '👉', '👌', '🛏️', '🕯️', '🛁', '🥂', '🍓', '🍯', '🐺', '👀', '🤫', '🫠', '💥'],
  },
};

function GamePromptBody({ text }) {
  const raw = String(text || '');
  const parts = raw.split('\n\n');
  const title = parts[0] || 'Game';
  const body = parts.slice(1).join('\n\n') || raw;
  return (
    <div className="bubble-body game-prompt-body">
      <strong>{title}</strong>
      {body && body !== title ? <span>{body}</span> : null}
    </div>
  );
}

function MessageAvatar({ game, mine, avatarKey, name }) {
  if (game) {
    return (
      <div className="msg-avatar" aria-hidden="true">
        <IconSpark />
      </div>
    );
  }
  const glyph = avatarGlyph(avatarKey);
  return (
    <div className={`msg-avatar face ${mine ? 'me' : ''} ${glyph ? '' : 'letter'}`} aria-hidden="true">
      {glyph || initialsFrom(name)}
    </div>
  );
}

function ChatPage() {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [me, setMe] = useState(null);
  const [err, setErr] = useState('');
  const [sending, setSending] = useState(false);
  const [hideReceipts, setHideReceipts] = useState(() => localStorage.getItem('hideReceipts') === '1');
  const [checkins, setCheckins] = useState([]);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [emojiPack, setEmojiPack] = useState('classic');
  const [replyTo, setReplyTo] = useState(null);
  const [highlightId, setHighlightId] = useState(null);
  const [avatarByUser, setAvatarByUser] = useState({});
  const [nameByUser, setNameByUser] = useState({});
  const threadRef = useRef(null);
  const composerRef = useRef(null);
  const inputRef = useRef(null);

  function upsert(m) {
    if (!m?.id) return;
    setMessages((prev) => {
      const next = prev.some((x) => String(x.id) === String(m.id)) ? prev : [...prev, m];
      return next.slice().sort((a, b) => Number(a.id) - Number(b.id));
    });
  }

  useEffect(() => {
    let cancelled = false;
    api.get('/auth/me').then((d) => { if (!cancelled) setMe(d.user); });
    api.get('/couples/me').then((d) => {
      if (cancelled) return;
      const avatars = {};
      const names = {};
      for (const m of d.couple?.members || []) {
        avatars[String(m.user_id)] = m.avatar_key || null;
        names[String(m.user_id)] = m.display_name || '';
      }
      setAvatarByUser(avatars);
      setNameByUser(names);
    }).catch(() => {});
    api.get('/chat/messages')
      .then((d) => {
        if (!cancelled) setMessages(Array.isArray(d.messages) ? d.messages : []);
      })
      .catch((ex) => { if (!cancelled) setErr(errorText(ex)); });
    api.get('/mood-checkins').then((d) => { if (!cancelled) setCheckins(d.checkins || []); }).catch(() => {});

    const s = getSocket();
    const onMsg = (m) => upsert(m);
    const onRead = (payload) => {
      const ids = (payload.ids || (payload.id != null ? [payload.id] : [])).map(String);
      if (!ids.length) return;
      setMessages((prev) => prev.map((m) => (ids.includes(String(m.id)) ? { ...m, read_at: payload.read_at } : m)));
    };
    const onMood = (payload) => setCheckins((prev) => upsertMood(prev, payload));
    if (s) {
      s.on('chat:message', onMsg);
      s.on('chat:read', onRead);
      s.on('mood:updated', onMood);
    }
    const hidePoll = setInterval(() => setHideReceipts(localStorage.getItem('hideReceipts') === '1'), 800);
    return () => {
      cancelled = true;
      if (s) {
        s.off('chat:message', onMsg);
        s.off('chat:read', onRead);
        s.off('mood:updated', onMood);
      }
      clearInterval(hidePoll);
    };
  }, []);

  useEffect(() => {
    const s = getSocket();
    if (!s) return undefined;
    function syncOpen() {
      const open = document.visibilityState === 'visible';
      s.emit(open ? 'chat:open' : 'chat:close');
    }
    syncOpen();
    document.addEventListener('visibilitychange', syncOpen);
    return () => {
      document.removeEventListener('visibilitychange', syncOpen);
      s.emit('chat:close');
    };
  }, []);

  const lastId = messages[messages.length - 1]?.id;
  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [lastId]);

  useEffect(() => {
    if (!emojiOpen) return undefined;
    function onDoc(e) {
      if (composerRef.current && !composerRef.current.contains(e.target)) setEmojiOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [emojiOpen]);

  function jumpToMessage(id, { scroll = true } = {}) {
    if (!id) return;
    const node = document.getElementById(`msg-${id}`);
    if (!node) return;
    setHighlightId(id);
    if (scroll) node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => setHighlightId((cur) => (String(cur) === String(id) ? null : cur)), 1800);
  }

  function startReply(m) {
    setReplyTo(m);
    setEmojiOpen(false);
    jumpToMessage(m.id, { scroll: true });
    window.requestAnimationFrame(() => inputRef.current?.focus());
  }

  async function send(e) {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    const replyId = replyTo?.id || null;
    setErr('');
    setText('');
    setReplyTo(null);
    setSending(true);
    try {
      const d = await api.post('/chat/messages', { body, reply_to_id: replyId });
      upsert(d.message);
    } catch (ex) {
      setText(body);
      if (replyId) setReplyTo(messages.find((m) => String(m.id) === String(replyId)) || { id: replyId });
      setErr(errorText(ex));
    } finally {
      setSending(false);
    }
  }

  return (
    <Shell>
      <ChatGameProvider onError={(msg) => setErr(msg)}>
      <div className="card chat">
          <div className="chat-head">
            <div className="chat-head-mark" aria-hidden="true">
              <IconLock />
            </div>
            <h1 className="phrase">Chat</h1>
            <MoodStrip meId={me?.id} checkins={checkins} />
            {err ? <p className="err">{err}</p> : null}
          </div>
          <div className="msgs" ref={threadRef}>
            {messages.length === 0 ? (
              <div className="chat-empty">
                <div className="orb" />
                <h2>No messages yet</h2>
                <p>Say hello, or tap the dice to start Truth or Dare, Never Have I Ever, and other chat games.</p>
              </div>
            ) : (
              messages.map((m) => {
                const mine = me && String(m.sender_id) === String(me.id);
                const game = m.message_type === 'game_prompt';
                const label = game ? 'Game' : mine ? 'You' : 'Partner';
                const parent = m.reply_to || (m.reply_to_id ? messages.find((x) => String(x.id) === String(m.reply_to_id)) : null);
                const parentMine = parent && me && String(parent.sender_id) === String(me.id);
                return (
                  <div
                    key={m.id}
                    id={`msg-${m.id}`}
                    className={`msg-row ${mine ? 'me' : 'them'} ${game ? 'game' : ''} ${String(highlightId) === String(m.id) ? 'flash' : ''} ${replyTo && String(replyTo.id) === String(m.id) ? 'reply-target' : ''}`}
                  >
                    <MessageAvatar
                      game={game}
                      mine={mine}
                      avatarKey={m.sender_avatar || avatarByUser[String(m.sender_id)] || (mine ? me?.avatar_key : null)}
                      name={m.sender_name || nameByUser[String(m.sender_id)] || (mine ? me?.display_name : 'Partner')}
                    />
                    <div className="bubble">
                      <div className="bubble-meta">
                        <span>{label}</span>
                        <time>{chatTime(m.created_at)}</time>
                      </div>
                      {parent ? (
                        <button type="button" className="reply-quote" onClick={() => jumpToMessage(parent.id)}>
                          <span>{parentMine ? 'You' : 'Partner'}</span>
                          {parent.body || ''}
                        </button>
                      ) : null}
                      {game ? <GamePromptBody text={m.body || ''} /> : <div className="bubble-body">{m.body || ''}</div>}
                      {!hideReceipts && mine ? (
                        <div className={`receipt ${m.read_at ? 'on' : ''}`}>
                          {m.read_at ? <IconChecks /> : <IconCheck />}
                          {m.read_at ? 'Read' : 'Sent'}
                        </div>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      className="reply-btn"
                      aria-label="Reply to this message"
                      title="Reply"
                      onClick={() => startReply(m)}
                    >
                      <IconReply />
                    </button>
                  </div>
                );
              })
            )}
          </div>
          <div className="composer-wrap" ref={composerRef}>
            {emojiOpen ? (
              <div className="emoji-pop" role="dialog" aria-label="Emoji picker">
                <div className="emoji-tabs">
                  {Object.entries(EMOJI_PACKS).map(([id, pack]) => (
                    <button
                      key={id}
                      type="button"
                      className={`emoji-tab ${emojiPack === id ? 'on' : ''}`}
                      onClick={() => setEmojiPack(id)}
                    >
                      {pack.label}
                    </button>
                  ))}
                </div>
                <div className="emoji-grid">
                  {EMOJI_PACKS[emojiPack].glyphs.map((g) => (
                    <button
                      key={`${emojiPack}-${g}`}
                      type="button"
                      className="emoji-cell"
                      onClick={() => setText((prev) => `${prev}${g}`)}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
            {replyTo ? (
              <div className="reply-bar">
                <button type="button" className="reply-bar-jump" onClick={() => jumpToMessage(replyTo.id)}>
                  <IconReply />
                  <span>
                    Replying to {me && String(replyTo.sender_id) === String(me.id) ? 'you' : 'partner'}
                    {replyTo.body ? ` · ${String(replyTo.body).slice(0, 72)}` : ''}
                  </span>
                </button>
                <button type="button" className="reply-bar-x" aria-label="Cancel reply" onClick={() => setReplyTo(null)}>×</button>
              </div>
            ) : null}
            <form className="composer" onSubmit={send}>
              <ChatGameButton />
              <button
                type="button"
                className={`emoji-toggle ${emojiOpen ? 'on' : ''}`}
                aria-label="Choose emoji"
                aria-expanded={emojiOpen}
                onClick={() => setEmojiOpen((open) => !open)}
              >
                <IconSmile />
              </button>
              <input
                ref={inputRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={replyTo ? 'Write a reply…' : 'Write something kind…'}
              />
              <button className="btn send-btn" disabled={sending || !text.trim()} aria-label="Send">
                <IconSend />
                <span>{sending ? 'Sending' : 'Send'}</span>
              </button>
            </form>
          </div>
      </div>
      </ChatGameProvider>
    </Shell>
  );
}

function TiersPage() {
  return (
    <Shell>
      <TiersPageInner />
    </Shell>
  );
}

function Settings() {
  return (
    <Shell>
      <TrustCenterPage />
    </Shell>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/signup" element={<Signup />} />
      <Route path="/login" element={<Login />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/pair" element={<Private><Pair /></Private>} />
      <Route path="/consent" element={<Private><RequirePaired><Consent /></RequirePaired></Private>} />
      <Route path="/dashboard" element={<Private><RequirePaired><Dashboard /></RequirePaired></Private>} />
      <Route path="/games" element={<Private><RequirePaired><RequireVerified><GamesHub /></RequireVerified></RequirePaired></Private>} />
      <Route path="/session/:id" element={<Private><RequirePaired><RequireVerified><SessionPage /></RequireVerified></RequirePaired></Private>} />
      <Route path="/chat" element={<Private><RequirePaired><RequireVerified><ChatPage /></RequireVerified></RequirePaired></Private>} />
      <Route path="/tiers" element={<Private><RequirePaired><TiersPage /></RequirePaired></Private>} />
      <Route path="/settings" element={<Private><Settings /></Private>} />
      <Route path="/" element={<Navigate to={getAccessToken() ? '/pair' : '/login'} />} />
    </Routes>
  );
}
