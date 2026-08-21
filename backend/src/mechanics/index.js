const { pickEligibleContent } = require('../services/contentFilter');
const { GameSessionEvent, ContentItem } = require('../models');
const { formatChatPrompt } = require('../services/gameKind');

const sessionServeQueue = new Map();

function queueBySession(sessionId, task) {
  const key = String(sessionId);
  const run = Promise.resolve(sessionServeQueue.get(key)).then(task, task);
  sessionServeQueue.set(
    key,
    run.then(
      () => undefined,
      () => undefined
    )
  );
  return run;
}

function consumeExcludeIds(events, { recycleSkipped = false } = {}) {
  const responded = new Set();
  const skipped = new Set();
  for (const e of events || []) {
    if (e.content_item_id == null || e.content_item_id === '') continue;
    if (e.event_type === 'responded') responded.add(e.content_item_id);
    if (e.event_type === 'skipped') skipped.add(e.content_item_id);
  }
  const ids = [...responded];
  if (!recycleSkipped) {
    for (const id of skipped) ids.push(id);
  }
  return ids;
}

async function usedEventIds(sessionId) {
  return GameSessionEvent.findAll({
    where: { session_id: sessionId, event_type: ['responded', 'skipped'] },
  });
}

async function unansweredServed(ctx) {
  const lastServed = await GameSessionEvent.findOne({
    where: { session_id: ctx.session.id, event_type: 'served' },
    order: [['id', 'DESC']],
  });
  if (!lastServed?.content_item_id) return null;
  const acted = await GameSessionEvent.findOne({
    where: {
      session_id: ctx.session.id,
      content_item_id: lastServed.content_item_id,
      acted_by: ctx.user.id,
      event_type: ['responded', 'skipped'],
    },
  });
  if (acted) return null;
  const item = await ContentItem.findByPk(lastServed.content_item_id);
  if (!item) return null;
  return { lastServed, item };
}

async function servePromptUnlocked(ctx) {
  if (ctx.session.status === 'completed') return { done: true, item: null, reused: true };
  const existing = await unansweredServed(ctx);
  if (existing) {
    const existingKind = /^\s*truth\b/i.test(existing.item.body || '')
      ? 'truth'
      : /^\s*dare\b/i.test(existing.item.body || '')
        ? 'dare'
        : null;
    const mismatch = ctx.variant && existingKind && existingKind !== ctx.variant;
    if (!mismatch) {
      return {
        done: false,
        item: serializeItem(existing.item, false),
        eventId: existing.lastServed.id,
        waitingFor: null,
        reused: true,
        variant: ctx.variant || existingKind,
      };
    }
    await GameSessionEvent.create({
      session_id: ctx.session.id,
      content_item_id: existing.item.id,
      acted_by: ctx.user.id,
      event_type: 'skipped',
    });
  }
  const events = await usedEventIds(ctx.session.id);
  let picked = await pickEligibleContent({
    coupleId: ctx.session.couple_id,
    gameTypeId: ctx.session.game_type_id,
    excludeIds: consumeExcludeIds(events, { recycleSkipped: false }),
    kind: ctx.variant || null,
  });
  if (!picked) {
    picked = await pickEligibleContent({
      coupleId: ctx.session.couple_id,
      gameTypeId: ctx.session.game_type_id,
      excludeIds: consumeExcludeIds(events, { recycleSkipped: true }),
      kind: ctx.variant || null,
    });
  }
  if (!picked) return { done: true, item: null };
  const event = await GameSessionEvent.create({
    session_id: ctx.session.id,
    content_item_id: picked.item.id,
    acted_by: ctx.user.id,
    event_type: 'served',
  });
  return {
    done: false,
    item: serializeItem(picked.item, picked.soft),
    eventId: event.id,
    waitingFor: null,
    variant: ctx.variant || null,
  };
}

function servePrompt(ctx) {
  return queueBySession(ctx.session.id, () => servePromptUnlocked(ctx));
}

function serializeItem(item, soft) {
  return {
    id: item.id,
    body: item.body,
    body_meta: item.body_meta,
    tier_id: item.tier_id,
    soft,
  };
}

function swipeLabel(value) {
  if (value === 'have') return 'I have';
  if (value === 'have_not') return 'Never';
  return value;
}

async function deliverGameReplyToChat(ctx, event, plaintext) {
  const text = String(plaintext ?? event.response_body ?? '').trim();
  if (!text) return null;
  const { createChatMessage, presentChatMessage } = require('../services/chat');
  const { ensureThread } = require('../services/couples');
  const { emitChatMessage } = require('../sockets/chatEmit');
  const thread = await ensureThread(ctx.session.couple_id);
  const item = event.content_item_id ? await ContentItem.findByPk(event.content_item_id) : null;
  const body = item?.body ? `${item.body}\n\n${text}` : text;
  const msg = await createChatMessage({
    threadId: thread.id,
    senderId: ctx.user.id,
    body,
    messageType: 'text',
    gameSessionEventId: event.id,
  });
  const payload = presentChatMessage(msg);
  await emitChatMessage(ctx.session.couple_id, ctx.user.id, payload);
  return payload;
}

const prompt_response = {
  async serve(ctx) {
    return servePrompt(ctx);
  },
  async onEvent(ctx, event, plaintext) {
    if (event.event_type !== 'responded') return { ok: true };
    const chat = await deliverGameReplyToChat(ctx, event, plaintext);
    return { ok: true, deliveredChat: Boolean(chat), chat };
  },
};

const swipe_tally = {
  async serve(ctx) {
    return servePrompt(ctx);
  },
  async onEvent(ctx, event, plaintext) {
    if (event.event_type !== 'responded') return { ok: true };
    const chat = await deliverGameReplyToChat(ctx, event, swipeLabel(plaintext));
    return { ok: true, deliveredChat: Boolean(chat), chat };
  },
};

const blind_reveal = {
  async serve(ctx) {
    const lastServed = await GameSessionEvent.findOne({
      where: { session_id: ctx.session.id, event_type: 'served' },
      order: [['id', 'DESC']],
    });
    if (lastServed) {
      const responses = await GameSessionEvent.findAll({
        where: {
          session_id: ctx.session.id,
          content_item_id: lastServed.content_item_id,
          event_type: 'responded',
        },
      });
      if (responses.length < 2) {
        const item = await ContentItem.findByPk(lastServed.content_item_id);
        return {
          done: false,
          item: item ? serializeItem(item, false) : null,
          waitingFor: 'partner',
          reveal: false,
        };
      }
    }
    return servePrompt(ctx);
  },
  async onEvent(ctx, event) {
    if (event.event_type !== 'responded') return { ok: true };
    const responses = await GameSessionEvent.findAll({
      where: {
        session_id: ctx.session.id,
        content_item_id: event.content_item_id,
        event_type: 'responded',
      },
    });
    return {
      ok: true,
      reveal: responses.length >= 2,
      responses: responses.length >= 2
        ? responses.map((r) => ({ acted_by: r.acted_by, response_body: r.response_body }))
        : undefined,
    };
  },
};

const scenario_chat = {
  async serve(ctx) {
    return servePrompt(ctx);
  },
  async onEvent(ctx, event) {
    if (event.event_type !== 'responded') return { ok: true };
    const item = event.content_item_id ? await ContentItem.findByPk(event.content_item_id) : null;
    if (!item?.body) return { ok: true };
    let gameType = ctx.session.GameType;
    if (!gameType && ctx.session.game_type_id) {
      const { GameType } = require('../models');
      gameType = await GameType.findByPk(ctx.session.game_type_id);
    }
    const { createChatMessage, presentChatMessage } = require('../services/chat');
    const { ensureThread } = require('../services/couples');
    const { emitChatMessage } = require('../sockets/chatEmit');
    const thread = await ensureThread(ctx.session.couple_id);
    const msg = await createChatMessage({
      threadId: thread.id,
      senderId: ctx.user.id,
      body: formatChatPrompt({
        name: gameType?.name,
        slug: gameType?.slug,
        body: item.body,
      }),
      messageType: 'game_prompt',
      gameSessionEventId: event.id,
    });
    await emitChatMessage(ctx.session.couple_id, ctx.user.id, presentChatMessage(msg));
    return { ok: true, deliveredChat: true };
  },
};

const scored_quiz = {
  async serve(ctx) {
    return servePrompt(ctx);
  },
  async onEvent(ctx, event) {
    if (event.event_type !== 'responded') return { ok: true };
    const responses = await GameSessionEvent.findAll({
      where: {
        session_id: ctx.session.id,
        content_item_id: event.content_item_id,
        event_type: 'responded',
      },
    });
    if (responses.length < 2) return { ok: true, waitingFor: 'partner' };
    const match = responses[0].response_body === responses[1].response_body;
    const all = await GameSessionEvent.findAll({
      where: { session_id: ctx.session.id, event_type: 'responded' },
    });
    const byItem = new Map();
    for (const r of all) {
      if (!byItem.has(String(r.content_item_id))) byItem.set(String(r.content_item_id), []);
      byItem.get(String(r.content_item_id)).push(r.response_body);
    }
    let pairs = 0;
    let hits = 0;
    for (const arr of byItem.values()) {
      if (arr.length >= 2) {
        pairs += 1;
        if (arr[0] === arr[1]) hits += 1;
      }
    }
    const overlap = pairs ? Math.round((hits / pairs) * 100) : 0;
    const item = await ContentItem.findByPk(event.content_item_id);
    return {
      ok: true,
      reveal: true,
      match,
      overlapPercent: overlap,
      suggestedCategories: item?.body_meta?.suggested_categories || [],
    };
  },
};

const registry = {
  prompt_response,
  swipe_tally,
  blind_reveal,
  scenario_chat,
  scored_quiz,
};

function getMechanic(name) {
  const m = registry[name];
  if (!m) {
    const err = new Error(`Unknown mechanic ${name}`);
    err.status = 400;
    throw err;
  }
  return m;
}

const HIDE_UNTIL_REVEAL = new Set(['blind_reveal', 'scored_quiz']);

function eventPayload(event) {
  if (event && typeof event.toJSON === 'function') return event.toJSON();
  return { ...event };
}

function presentSessionEvents(events, { mechanic, viewerId }) {
  const rows = (events || []).map(eventPayload);
  if (!HIDE_UNTIL_REVEAL.has(mechanic)) return rows;
  const respondedByItem = new Map();
  for (const e of rows) {
    if (e.event_type !== 'responded' || e.content_item_id == null) continue;
    const key = String(e.content_item_id);
    if (!respondedByItem.has(key)) respondedByItem.set(key, []);
    respondedByItem.get(key).push(e);
  }
  return rows.map((e) => {
    if (e.event_type !== 'responded') return e;
    const group = respondedByItem.get(String(e.content_item_id)) || [];
    if (group.length >= 2) return e;
    if (String(e.acted_by) === String(viewerId)) return e;
    return { ...e, response_body: null, hidden: true };
  });
}

module.exports = { getMechanic, serializeItem, presentSessionEvents, consumeExcludeIds };
