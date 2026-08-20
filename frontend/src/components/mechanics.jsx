import { useEffect, useState } from 'react';
import { api } from '../api.js';

export function PromptResponse({ item, onRespond, onSkip }) {
  const [text, setText] = useState('');
  if (!item) return <p>No more prompts in this session.</p>;
  return (
    <div>
      {item.soft ? <p className="muted">Soft boundary — skip anytime.</p> : null}
      <p>{item.body}</p>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} />
      <button className="btn" onClick={() => onRespond(text)}>Send response</button>
      <button className="btn ghost" onClick={onSkip}>Skip</button>
    </div>
  );
}

export function SwipeTally({ item, onRespond, onSkip }) {
  if (!item) return <p>No more prompts.</p>;
  return (
    <div>
      <p>{item.body}</p>
      <button className="btn" onClick={() => onRespond('have')}>I have</button>
      <button className="btn ghost" onClick={() => onRespond('have_not')}>Never</button>
      <button className="btn ghost" onClick={onSkip}>Skip</button>
    </div>
  );
}

export function BlindReveal({ item, extra, onRespond, onSkip }) {
  const opts = item?.body_meta?.options || ['Option A', 'Option B'];
  if (extra?.reveal) {
    return (
      <div>
        <p>Revealed</p>
        <pre>{JSON.stringify(extra.responses, null, 2)}</pre>
      </div>
    );
  }
  if (!item) return <p>Waiting or finished.</p>;
  return (
    <div>
      <p>{item.body}</p>
      {extra?.waitingFor === 'partner' ? <p>Waiting for your partner…</p> : null}
      {opts.map((o) => (
        <button key={o} className="btn" onClick={() => onRespond(o)}>
          {o}
        </button>
      ))}
      <button className="btn ghost" onClick={onSkip}>Skip</button>
    </div>
  );
}

export function ScenarioChat({ item, onRespond, onSkip }) {
  if (!item) return <p>Prompt sent to chat when available.</p>;
  return (
    <div>
      <p>Opening line (also in chat):</p>
      <p>{item.body}</p>
      <button className="btn" onClick={() => onRespond('opened')}>Continue in chat</button>
      <button className="btn ghost" onClick={onSkip}>Skip</button>
    </div>
  );
}

export function ScoredQuiz({ item, extra, onRespond, onSkip }) {
  const opts = item?.body_meta?.options || ['Yes', 'No'];
  return (
    <div>
      {extra?.overlapPercent != null ? (
        <p>Overlap so far: {extra.overlapPercent}%</p>
      ) : null}
      {item ? (
        <>
          <p>{item.body}</p>
          {opts.map((o) => (
            <button key={o} className="btn" onClick={() => onRespond(o)}>
              {o}
            </button>
          ))}
          <button className="btn ghost" onClick={onSkip}>Skip</button>
        </>
      ) : (
        <p>Quiz complete.</p>
      )}
    </div>
  );
}

export function MechanicView({ mechanic, item, extra, onRespond, onSkip }) {
  const props = { item, extra, onRespond, onSkip };
  if (mechanic === 'swipe_tally') return <SwipeTally {...props} />;
  if (mechanic === 'blind_reveal') return <BlindReveal {...props} />;
  if (mechanic === 'scenario_chat') return <ScenarioChat {...props} />;
  if (mechanic === 'scored_quiz') return <ScoredQuiz {...props} />;
  return <PromptResponse {...props} />;
}

export function usePause() {
  const [paused, setPaused] = useState(false);
  async function pause() {
    await api.post('/safety/pause', {});
    setPaused(true);
  }
  async function resume() {
    await api.post('/safety/resume', {});
    setPaused(false);
  }
  useEffect(() => {
    api.get('/couples/me').then((d) => setPaused(d.couple?.status === 'paused')).catch(() => {});
  }, []);
  return { paused, pause, resume };
}
