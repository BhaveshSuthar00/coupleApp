'use strict';

module.exports = {
  async up(queryInterface) {
    const table = await queryInterface.describeTable('chat_messages');
    if (table.reply_to_id) return;
    await queryInterface.sequelize.query(`
      ALTER TABLE chat_messages
        ADD COLUMN reply_to_id BIGINT UNSIGNED NULL AFTER game_session_event_id,
        ADD CONSTRAINT fk_chat_messages_reply_to
          FOREIGN KEY (reply_to_id) REFERENCES chat_messages(id) ON DELETE SET NULL
    `);
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(`
      ALTER TABLE chat_messages
        DROP FOREIGN KEY fk_chat_messages_reply_to,
        DROP COLUMN reply_to_id
    `);
  },
};
