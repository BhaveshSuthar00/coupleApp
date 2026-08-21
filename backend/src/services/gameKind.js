const CHAT_MECHANICS = new Set(['prompt_response', 'swipe_tally', 'scenario_chat']);

const GAME_MARKS = {
  truth_or_dare: '🎲',
  two_truths_and_a_dare: '🃏',
  never_have_i_ever: '✋',
  would_you_rather: '⚖️',
  dirty_talk_prompts: '🔥',
  roleplay_scenarios: '🎭',
  compatibility_quiz: '💞',
};

function playsInChat(mechanic) {
  return CHAT_MECHANICS.has(String(mechanic || ''));
}

function markForSlug(slug) {
  return GAME_MARKS[slug] || '✦';
}

function formatChatPrompt({ name, slug, body }) {
  const mark = markForSlug(slug);
  const title = name || 'Game';
  const text = String(body || '').trim();
  return `${mark} ${title}\n\n${text}`;
}

module.exports = { CHAT_MECHANICS, GAME_MARKS, playsInChat, markForSlug, formatChatPrompt };
