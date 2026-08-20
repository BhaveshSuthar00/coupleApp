const { pickEligibleContent } = require('../services/contentFilter');
const { GameSessionEvent, ContentItem } = require('../models');

async function usedIds(sessionId) {
  const events = await GameSessionEvent.findAll({
    where: { session_id: sessionId, event_type: ['served', 'skipped'] },
  });
  return events.map((e) => e.content_item_id).filter(Boolean);
}

async function servePrompt(ctx) {
  const excludeIds = await usedIds(ctx.session.id);
  const picked = await pickEligibleContent({
    coupleId: ctx.session.couple_id,
    gameTypeId: ctx.session.game_type_id,
    excludeIds,
  });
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
  };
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

const prompt_response = {
  async serve(ctx) {
    return servePrompt(ctx);
  },
  async onEvent() {
    return { ok: true };
  },
};

const swipe_tally = {
  async serve(ctx) {
    return servePrompt(ctx);
  },
  async onEvent() {
    return { ok: true };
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
    const result = await servePrompt(ctx);
    if (result.item) {
      const { ChatMessage } = require('../models');
      const { ensureThread } = require('../services/couples');
      const thread = await ensureThread(ctx.session.couple_id);
      await ChatMessage.create({
        thread_id: thread.id,
        sender_id: ctx.user.id,
        message_type: 'game_prompt',
        bodyPlaintext: result.item.body,
        game_session_event_id: result.eventId,
      });
      result.injectedChat = true;
    }
    return result;
  },
  async onEvent() {
    return { ok: true };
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

module.exports = { getMechanic, serializeItem };
