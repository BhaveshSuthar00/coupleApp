'use strict';

module.exports = {
  async up(queryInterface) {
    const [games] = await queryInterface.sequelize.query('SELECT id, slug FROM game_types');
    const gid = Object.fromEntries(games.map((t) => [t.slug, t.id]));
    const [tiers] = await queryInterface.sequelize.query('SELECT id, slug FROM tiers');
    const tid = Object.fromEntries(tiers.map((t) => [t.slug, t.id]));
    const [cats] = await queryInterface.sequelize.query('SELECT id, slug FROM boundary_categories');
    const cid = Object.fromEntries(cats.map((t) => [t.slug, t.id]));
    if (!gid.dirty_talk_prompts || !gid.roleplay_scenarios) return;

    const now = new Date();
    const extras = [
      {
        game: 'dirty_talk_prompts',
        tier: 'spark',
        body: 'Send a flirty one-liner about something ordinary they did today.',
        cats: ['flirty'],
      },
      {
        game: 'dirty_talk_prompts',
        tier: 'warm',
        body: 'Describe a slow, affectionate hello as if you just walked in the door.',
        cats: ['romantic', 'sensual'],
      },
      {
        game: 'roleplay_scenarios',
        tier: 'spark',
        body: 'We bump into each other at a bookstore. You send the first line.',
        cats: ['flirty'],
      },
      {
        game: 'roleplay_scenarios',
        tier: 'warm',
        body: 'We are cooking in the same kitchen and keep getting in each other\'s way. Open the scene.',
        cats: ['romantic'],
      },
    ];

    for (const row of extras) {
      const [existing] = await queryInterface.sequelize.query(
        'SELECT id FROM content_items WHERE body = :body LIMIT 1',
        { replacements: { body: row.body } }
      );
      if (existing.length) continue;
      await queryInterface.bulkInsert('content_items', [
        {
          game_type_id: gid[row.game],
          tier_id: tid[row.tier],
          body: row.body,
          body_meta: null,
          locale: 'en',
          is_active: true,
          created_by: 'system',
          moderation_status: 'approved',
          created_at: now,
        },
      ]);
      const [[{ id }]] = await queryInterface.sequelize.query('SELECT LAST_INSERT_ID() AS id');
      for (const slug of row.cats) {
        if (!cid[slug]) continue;
        await queryInterface.bulkInsert('content_item_categories', [
          { content_item_id: id, category_id: cid[slug] },
        ]);
      }
    }
  },

  async down() {},
};
