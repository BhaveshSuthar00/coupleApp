'use strict';

module.exports = {
  async up(queryInterface) {
    const table = await queryInterface.describeTable('chat_messages');
    if (table.reply_to_id) return;
    await queryInterface.addColumn('chat_messages', 'reply_to_id', {
      type: queryInterface.sequelize.Sequelize.DataTypes.BIGINT.UNSIGNED,
      allowNull: true,
    });
    await queryInterface.addConstraint('chat_messages', {
      fields: ['reply_to_id'],
      type: 'foreign key',
      name: 'fk_chat_messages_reply_to',
      references: { table: 'chat_messages', field: 'id' },
      onDelete: 'SET NULL',
      onUpdate: 'CASCADE',
    });
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable('chat_messages');
    if (!table.reply_to_id) return;
    await queryInterface.removeConstraint('chat_messages', 'fk_chat_messages_reply_to').catch(() => {});
    await queryInterface.removeColumn('chat_messages', 'reply_to_id');
  },
};
