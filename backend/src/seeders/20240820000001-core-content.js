'use strict';

function item(gameSlug, tierSlug, body, cats, meta = null) {
  return { gameSlug, tierSlug, body, cats, meta };
}

module.exports = {
  async up(queryInterface) {
    const now = new Date();
    await queryInterface.bulkInsert('tiers', [
      { slug: 'spark', label: 'Spark', level: 1, requires_subscription: false, description: 'Icebreakers and light flirting', is_active: true },
      { slug: 'warm', label: 'Warm', level: 2, requires_subscription: false, description: 'Romantic dares and compliments', is_active: true },
      { slug: 'heat', label: 'Heat', level: 3, requires_subscription: true, description: 'Sensual truths and teasing', is_active: true },
      { slug: 'fire', label: 'Fire', level: 4, requires_subscription: true, description: 'Explicit talk and roleplay starters', is_active: true },
      { slug: 'custom', label: 'Custom/Kink', level: 5, requires_subscription: true, description: 'Only where both partners allowed the category', is_active: true },
    ]);

    const [tiers] = await queryInterface.sequelize.query('SELECT id, slug FROM tiers');
    const tid = Object.fromEntries(tiers.map((t) => [t.slug, t.id]));

    await queryInterface.bulkInsert('boundary_categories', [
      { slug: 'legal_ack', label: 'Legal & consent acknowledgment', description: '18+, sexual content, data handling', min_tier_id: tid.spark, is_active: true, sort_order: 0, created_at: now },
      { slug: 'romantic', label: 'Romantic', description: 'Affection, compliments, dates', min_tier_id: tid.spark, is_active: true, sort_order: 10, created_at: now },
      { slug: 'flirty', label: 'Flirty', description: 'Teasing and playful attraction', min_tier_id: tid.spark, is_active: true, sort_order: 20, created_at: now },
      { slug: 'sensual', label: 'Sensual', description: 'Touch, desire, slow burn', min_tier_id: tid.warm, is_active: true, sort_order: 30, created_at: now },
      { slug: 'explicit', label: 'Explicit', description: 'Sexual language and acts', min_tier_id: tid.heat, is_active: true, sort_order: 40, created_at: now },
      { slug: 'roleplay', label: 'Roleplay', description: 'Character and scene play', min_tier_id: tid.fire, is_active: true, sort_order: 50, created_at: now },
      { slug: 'power_exchange', label: 'Power exchange', description: 'Dom/sub dynamics', min_tier_id: tid.custom, is_active: true, sort_order: 60, created_at: now },
      { slug: 'toys', label: 'Toys', description: 'Toy talk and remote play', min_tier_id: tid.custom, is_active: true, sort_order: 70, created_at: now },
    ]);

    await queryInterface.bulkInsert('game_types', [
      { slug: 'truth_or_dare', name: 'Truth or Dare', description: 'Take turns with truths and dares.', mechanic: 'prompt_response', supports_async: true, supports_sync: true, config: JSON.stringify({ variants: ['truth', 'dare'] }), is_active: true, created_at: now },
      { slug: 'two_truths_and_a_dare', name: 'Two Truths and a Dare', description: 'Two truths plus one dare.', mechanic: 'prompt_response', supports_async: true, supports_sync: true, config: JSON.stringify({ variant: 'two_truths_and_a_dare' }), is_active: true, created_at: now },
      { slug: 'never_have_i_ever', name: 'Never Have I Ever', description: 'Swipe whether you have or have not.', mechanic: 'swipe_tally', supports_async: true, supports_sync: true, config: null, is_active: true, created_at: now },
      { slug: 'would_you_rather', name: 'Would You Rather', description: 'Answer blind, reveal together.', mechanic: 'blind_reveal', supports_async: true, supports_sync: true, config: null, is_active: true, created_at: now },
      { slug: 'dirty_talk_prompts', name: 'Dirty Talk Prompts', description: 'Opening lines into chat.', mechanic: 'scenario_chat', supports_async: true, supports_sync: true, config: null, is_active: true, created_at: now },
      { slug: 'roleplay_scenarios', name: 'Roleplay Scenario Starter', description: 'Scene openers filtered by kink tags.', mechanic: 'scenario_chat', supports_async: true, supports_sync: true, config: null, is_active: true, created_at: now },
      { slug: 'compatibility_quiz', name: 'Compatibility Quiz', description: 'Overlap score and suggested boundaries.', mechanic: 'scored_quiz', supports_async: true, supports_sync: true, config: null, is_active: true, created_at: now },
    ]);

    const [games] = await queryInterface.sequelize.query('SELECT id, slug FROM game_types');
    const gid = Object.fromEntries(games.map((g) => [g.slug, g.id]));
    const [cats] = await queryInterface.sequelize.query('SELECT id, slug FROM boundary_categories');
    const cid = Object.fromEntries(cats.map((c) => [c.slug, c.id]));

    const pack = [
      item('truth_or_dare', 'spark', 'Truth: What first made you smile about your partner?', ['romantic']),
      item('truth_or_dare', 'spark', 'Dare: Send a voice note describing your day in a flirty tone.', ['flirty']),
      item('truth_or_dare', 'warm', 'Dare: Write a short love note and send it now.', ['romantic']),
      item('truth_or_dare', 'heat', 'Truth: Which slow, sensual thing do you want more of this week?', ['sensual']),
      item('truth_or_dare', 'fire', 'Dare: Send an explicit message about what you want tonight.', ['explicit']),
      item('two_truths_and_a_dare', 'spark', 'Share two true facts about your week and one playful dare for your partner.', ['flirty']),
      item('two_truths_and_a_dare', 'warm', 'Two romantic truths and one dare that involves a compliment ritual.', ['romantic']),
      item('never_have_i_ever', 'spark', 'Never have I ever stayed up too late just to keep talking.', ['romantic']),
      item('never_have_i_ever', 'warm', 'Never have I ever planned a surprise date.', ['romantic']),
      item('never_have_i_ever', 'heat', 'Never have I ever sent a sensual photo.', ['sensual']),
      item('would_you_rather', 'spark', 'Would you rather cook together or explore a new city together?', ['romantic'], { options: ['Cook together', 'Explore a city'] }),
      item('would_you_rather', 'warm', 'Would you rather a handwritten letter or a playlist of memories?', ['romantic'], { options: ['Letter', 'Playlist'] }),
      item('would_you_rather', 'heat', 'Would you rather a long tease over chat or a timed video call?', ['sensual'], { options: ['Chat tease', 'Video call'] }),
      item('dirty_talk_prompts', 'spark', 'Send a flirty one-liner about something ordinary they did today.', ['flirty']),
      item('dirty_talk_prompts', 'warm', 'Describe a slow, affectionate hello as if you just walked in the door.', ['romantic', 'sensual']),
      item('dirty_talk_prompts', 'heat', "I've been thinking about your hands all day. Tell me where they go first.", ['sensual', 'explicit']),
      item('dirty_talk_prompts', 'fire', 'Describe, in detail, how you would undress me if I were there.', ['explicit']),
      item('roleplay_scenarios', 'spark', 'We bump into each other at a bookstore. You send the first line.', ['flirty']),
      item('roleplay_scenarios', 'warm', 'We are cooking in the same kitchen and keep getting in each other\'s way. Open the scene.', ['romantic']),
      item('roleplay_scenarios', 'fire', 'Strangers in a hotel bar. You send the first line as if we have never met.', ['roleplay', 'explicit']),
      item('roleplay_scenarios', 'custom', 'You have the remote. I wait for instruction before I touch anything.', ['power_exchange', 'toys']),
      item('compatibility_quiz', 'spark', 'How do you like to recharge together?', ['romantic'], { options: ['Quiet night in', 'Adventure out'], suggested_categories: ['romantic'] }),
      item('compatibility_quiz', 'heat', 'How explicit should our messages get this month?', ['explicit'], { options: ['Suggestive', 'Fully explicit'], suggested_categories: ['explicit'] }),
    ];

    for (const row of pack) {
      await queryInterface.bulkInsert('content_items', [
        {
          game_type_id: gid[row.gameSlug],
          tier_id: tid[row.tierSlug],
          body: row.body,
          body_meta: row.meta ? JSON.stringify(row.meta) : null,
          locale: 'en',
          is_active: true,
          created_by: 'system',
          moderation_status: 'approved',
          created_at: now,
        },
      ]);
      const [[{ id }]] = await queryInterface.sequelize.query('SELECT LAST_INSERT_ID() AS id');
      for (const slug of row.cats) {
        await queryInterface.bulkInsert('content_item_categories', [
          { content_item_id: id, category_id: cid[slug] },
        ]);
      }
    }
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('content_item_categories', null, {});
    await queryInterface.bulkDelete('content_items', null, {});
    await queryInterface.bulkDelete('game_types', null, {});
    await queryInterface.bulkDelete('boundary_categories', null, {});
    await queryInterface.bulkDelete('tiers', null, {});
  },
};
