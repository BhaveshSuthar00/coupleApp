export const GAME_MARKS = {
  truth_or_dare: '🎲',
  two_truths_and_a_dare: '🃏',
  never_have_i_ever: '✋',
  would_you_rather: '⚖️',
  dirty_talk_prompts: '🔥',
  roleplay_scenarios: '🎭',
  compatibility_quiz: '💞',
};

export const MECHANIC_COPY = {
  prompt_response: 'Take turns answering a prompt.',
  swipe_tally: 'Tap have or never, then keep the round going.',
  blind_reveal: 'Answer privately, then reveal together.',
  scenario_chat: 'A scene opener lands in chat for both of you.',
  scored_quiz: 'Answer a few questions and see how you overlap.',
};

export function playsInChat(mechanic) {
  return mechanic === 'prompt_response' || mechanic === 'swipe_tally' || mechanic === 'scenario_chat';
}

export function markFor(slug) {
  return GAME_MARKS[slug] || '✦';
}
