import { NavLink, Navigate, Route, Routes, useNavigate, useParams } from 'react-router-dom';
import { useEffect, useMemo, useState } from 'react';
import { api } from './api.js';
import { clearTokens, getAccessToken, setTokens } from './storage.js';
import { getSocket, resetSocket } from './socket.js';
import { MechanicView, usePause } from './components/mechanics.jsx';

function AuthLayout({ children }) {
  return <div className="page">{children}</div>;
}

function Shell({ children, coupleStatus }) {
  const { paused, pause, resume } = usePause();
  const nav = useNavigate();
  const unpaired = coupleStatus && coupleStatus !== 'active';
  return (
    <div className="shell">
      {unpaired ? (
        <div className="banner">Pairing required — status: {coupleStatus}. Games and chat stay locked until both of you accept.</div>
      ) : null}
      {paused ? <div className="banner">Session paused. Content is halted. <button className="btn" onClick={resume}>Resume</button></div> : null}
      <header className="topbar">
        <strong>Couples</strong>
        <nav>
          <NavLink to="/pair">Pair</NavLink>
          <NavLink to="/dashboard">Home</NavLink>
          <NavLink to="/games">Games</NavLink>
          <NavLink to="/chat">Chat</NavLink>
          <NavLink to="/tiers">Tiers</NavLink>
          <NavLink to="/settings">Trust Center</NavLink>
        </nav>
        <button className="pause" type="button" onClick={pause}>Pause / Safe word</button>
        <button className="btn ghost" onClick={() => { api.post('/auth/logout', { refreshToken: localStorage.getItem('refreshToken') }); clearTokens(); resetSocket(); nav('/login'); }}>Log out</button>
      </header>
      <div className="page">{children}</div>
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

function Signup() {
  const nav = useNavigate();
  const [err, setErr] = useState('');
  async function onSubmit(e) {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      const data = await api.post('/auth/signup', Object.fromEntries(fd));
      setTokens(data);
      nav('/verify-email', { state: { verifyUrl: data.verifyUrl } });
    } catch (ex) {
      setErr(ex.message);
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
      const data = await api.post('/auth/login', body);
      setTokens(data);
      nav('/pair');
    } catch (ex) {
      if (ex.message === 'totp_required') setNeedTotp(true);
      setErr(ex.message);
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
  const [token, setToken] = useState(new URLSearchParams(window.location.search).get('token') || '');
  async function go(e) {
    e.preventDefault();
    const data = await api.post('/auth/verify-email', { token });
    setTokens(data);
    nav('/pair');
  }
  return (
    <div className="page card">
      <h1>Verify email</h1>
      <p>Paste the token from your email (dev: check the API console).</p>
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
    return () => clearInterval(t);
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
        <p>Two accounts stay separate until you share an invite code. Both people must accept before the couple is active.</p>
        {err ? <p className="err">{err}</p> : null}

        {!couple ? (
          <>
            <h2>Account 1 — create a code</h2>
            <button className="btn" onClick={async () => {
              setErr('');
              const c = await api.post('/couples/invite', {});
              setCouple(c);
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
                setErr(ex.message === 'invalid_code' ? 'That code was not found. Copy it exactly from the other account.' : ex.message);
              }
            }}>Join with code</button>
          </>
        ) : (
          <>
            <p><strong>Pairing status: {couple.status === 'active' ? 'active' : 'pending'}</strong></p>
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
  const nav = useNavigate();
  const [cats, setCats] = useState([]);
  const [answers, setAnswers] = useState({});
  useEffect(() => {
    api.get('/boundaries/categories').then((d) => setCats(d.categories));
  }, []);
  async function save(e) {
    e.preventDefault();
    await api.put('/boundaries/me', {
      answers: cats.map((c) => ({ category_id: c.id, answer: answers[c.id] || 'no' })),
    });
    nav('/dashboard');
  }
  return (
    <Shell>
      <div className="card">
        <h1>Consent & boundaries</h1>
        <p>Your answers are private. Content only appears when both of you opt in. Skip is always available later, with no penalty.</p>
        <form onSubmit={save}>
          {cats.map((c) => (
            <div key={c.id}>
              <label>{c.label} — {c.description}</label>
              <select value={answers[c.id] || ''} onChange={(e) => setAnswers({ ...answers, [c.id]: e.target.value })} required>
                <option value="">Choose</option>
                <option value="yes">Yes</option>
                <option value="maybe">Maybe</option>
                <option value="no">No</option>
              </select>
            </div>
          ))}
          <button className="btn">Save boundaries</button>
        </form>
      </div>
    </Shell>
  );
}

function Dashboard() {
  const nav = useNavigate();
  const [couple, setCouple] = useState(null);
  const [user, setUser] = useState(null);
  useEffect(() => {
    api.get('/auth/me').then((d) => {
      setUser(d.user);
      if (!d.user.email_verified_at) nav('/verify-email');
    });
    api.get('/couples/me').then((d) => setCouple(d.couple));
  }, []);
  async function mood(m) {
    await api.post('/mood-checkins', { mood: m });
  }
  return (
    <Shell>
      <div className="card">
        <h1>Welcome{user ? `, ${user.display_name}` : ''}</h1>
        <p>Streak: {couple?.streak_days ?? 0} days</p>
        <p>Pause is always in the header.</p>
        <h2>Mood check-in</h2>
        {['low_energy', 'playful', 'romantic', 'spicy'].map((m) => (
          <button key={m} className="btn ghost" onClick={() => mood(m)}>{m.replace('_', ' ')}</button>
        ))}
      </div>
      <div className="grid">
        <div className="tile" onClick={() => nav('/games')}>Play a game</div>
        <div className="tile" onClick={() => nav('/chat')}>Open chat</div>
        <div className="tile" onClick={() => nav('/tiers')}>Tiers</div>
        <div className="tile" onClick={() => nav('/consent')}>Edit boundaries</div>
      </div>
    </Shell>
  );
}

function GamesHub() {
  const nav = useNavigate();
  const [types, setTypes] = useState([]);
  useEffect(() => {
    api.get('/game-types').then((d) => setTypes(d.game_types || [])).catch((e) => {
      if (e.payload?.code) alert(e.payload.code);
    });
  }, []);
  async function start(id, mode) {
    const s = await api.post('/sessions', { game_type_id: id, mode });
    nav(`/session/${s.session.id}`);
  }
  return (
    <Shell>
      <h1>Games</h1>
      <div className="grid">
        {types.map((g) => (
          <div className="tile" key={g.id}>
            <h2>{g.name}</h2>
            <p>{g.description}</p>
            <p>Mechanic: {g.mechanic}</p>
            <button className="btn" onClick={() => start(g.id, 'async')}>Async</button>
            <button className="btn ghost" onClick={() => start(g.id, 'sync')}>Live</button>
          </div>
        ))}
      </div>
    </Shell>
  );
}

function SessionPage() {
  const { id } = useParams();
  const [mechanic, setMechanic] = useState('prompt_response');
  const [item, setItem] = useState(null);
  const [extra, setExtra] = useState(null);
  async function load() {
    const d = await api.get(`/sessions/${id}`);
    setMechanic(d.mechanic);
  }
  async function next() {
    const d = await api.post(`/sessions/${id}/next`, {});
    setItem(d.item);
    setExtra(d);
  }
  useEffect(() => { load(); next(); }, [id]);
  async function respond(body) {
    const d = await api.post(`/sessions/${id}/events`, {
      event_type: 'responded',
      content_item_id: item?.id,
      response_body: body,
    });
    setExtra(d.extra);
    await next();
  }
  async function skip() {
    await api.post(`/sessions/${id}/events`, {
      event_type: 'skipped',
      content_item_id: item?.id,
    });
    await next();
  }
  return (
    <Shell>
      <div className="card">
        <h1>Session</h1>
        <MechanicView mechanic={mechanic} item={item} extra={extra} onRespond={respond} onSkip={skip} />
        <button className="btn ghost" onClick={() => api.post(`/sessions/${id}/complete`, {})}>End session</button>
      </div>
    </Shell>
  );
}

function ChatPage() {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [me, setMe] = useState(null);
  const hideReceipts = useMemo(() => localStorage.getItem('hideReceipts') === '1', []);
  useEffect(() => {
    api.get('/auth/me').then((d) => setMe(d.user));
    api.get('/chat/messages').then((d) => setMessages(d.messages));
    const s = getSocket();
    if (!s) return;
    s.on('chat:message', (m) => setMessages((prev) => [...prev, m]));
    return () => { s.off('chat:message'); };
  }, []);
  function send(e) {
    e.preventDefault();
    const s = getSocket();
    if (s) s.emit('chat:send', { body: text });
    else api.post('/chat/messages', { body: text });
    setText('');
  }
  return (
    <Shell>
      <div className="card chat">
        <h1>Private chat</h1>
        <div className="msgs">
          {messages.map((m) => (
            <div key={m.id} className={`bubble ${me && String(m.sender_id) === String(me.id) ? 'me' : ''}`}>
              <small>{m.message_type}</small>
              <div>{m.body}</div>
              {!hideReceipts && m.read_at ? <small>Read</small> : null}
            </div>
          ))}
        </div>
        <form onSubmit={send}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Message" />
          <button className="btn">Send</button>
        </form>
      </div>
    </Shell>
  );
}

function TiersPage() {
  const [tiers, setTiers] = useState([]);
  const [me, setMe] = useState(null);
  useEffect(() => {
    api.get('/tiers').then((d) => setTiers(d.tiers));
    api.get('/couples/me/tiers').then(setMe).catch(() => {});
  }, []);
  return (
    <Shell>
      <h1>Tiers</h1>
      {tiers.map((t) => (
        <div className="card" key={t.id}>
          <h2>{t.label} (level {t.level})</h2>
          <p>{t.description}</p>
          <p>{t.requires_subscription ? 'Requires subscription (adult billing via CCBill)' : 'Included'}</p>
        </div>
      ))}
      <button className="btn" onClick={async () => {
        const d = await api.post('/billing/checkout', { plan_slug: 'heat_monthly' });
        window.open(d.url, '_blank');
      }}>Start Heat+ checkout</button>
      <pre>{JSON.stringify(me, null, 2)}</pre>
    </Shell>
  );
}

function Settings() {
  const [devices, setDevices] = useState([]);
  const [exportData, setExportData] = useState(null);
  const [otpauth, setOtpauth] = useState('');
  const [qr, setQr] = useState('');
  useEffect(() => {
    api.get('/trust/devices').then((d) => setDevices(d.devices));
  }, []);
  return (
    <Shell>
      <div className="card">
        <h1>Trust Center</h1>
        <p>Lock-screen previews are controlled on this device only.</p>
        <label>
          <input type="checkbox" defaultChecked={localStorage.getItem('hideReceipts') === '1'} onChange={(e) => localStorage.setItem('hideReceipts', e.target.checked ? '1' : '0')} />
          Hide read receipts
        </label>
        <h2>Two-factor</h2>
        <button className="btn" onClick={async () => {
          const d = await api.post('/auth/2fa/setup', {});
          setOtpauth(d.otpauth);
          setQr(d.qrDataUrl);
        }}>Set up TOTP</button>
        {otpauth ? <p>{otpauth}</p> : null}
        {qr ? <img alt="TOTP QR" src={qr} /> : null}
        <form onSubmit={async (e) => { e.preventDefault(); await api.post('/auth/2fa/confirm', { totp: new FormData(e.target).get('totp') }); }}>
          <label>Confirm code</label><input name="totp" />
          <button className="btn">Enable 2FA</button>
        </form>
        <h2>Devices</h2>
        {devices.map((d) => (
          <p key={d.id}>{d.device_label} {d.revoked_at ? '(revoked)' : ''} <button className="btn ghost" onClick={() => api.del(`/trust/devices/${d.id}`)}>Revoke</button></p>
        ))}
        <h2>Data</h2>
        <button className="btn" onClick={async () => setExportData(await api.get('/trust/export'))}>Export</button>
        <button className="btn ghost" onClick={() => api.del('/trust/account')}>Delete account</button>
        {exportData ? <pre>{JSON.stringify(exportData, null, 2)}</pre> : null}
        <h2>Unlink</h2>
        <button className="btn ghost" onClick={() => api.post('/couples/unlink/request', {})}>Request unlink</button>
        <button className="btn ghost" onClick={() => api.post('/couples/unlink/confirm', {})}>Confirm unlink</button>
      </div>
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
      <Route path="/games" element={<Private><RequirePaired><GamesHub /></RequirePaired></Private>} />
      <Route path="/session/:id" element={<Private><RequirePaired><SessionPage /></RequirePaired></Private>} />
      <Route path="/chat" element={<Private><RequirePaired><ChatPage /></RequirePaired></Private>} />
      <Route path="/tiers" element={<Private><RequirePaired><TiersPage /></RequirePaired></Private>} />
      <Route path="/settings" element={<Private><Settings /></Private>} />
      <Route path="/" element={<Navigate to={getAccessToken() ? '/pair' : '/login'} />} />
    </Routes>
  );
}
