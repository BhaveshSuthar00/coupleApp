'use strict';

module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.query(
      `ALTER TABLE game_sessions
       MODIFY COLUMN status ENUM('pending','active','paused','completed','abandoned') NOT NULL DEFAULT 'active'`
    );
    const [cols] = await queryInterface.sequelize.query(
      `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
       WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'game_sessions' AND COLUMN_NAME = 'host_user_id'`
    );
    if (!cols.length) {
      await queryInterface.sequelize.query(
        'ALTER TABLE game_sessions ADD COLUMN host_user_id BIGINT UNSIGNED NULL AFTER game_type_id'
      );
    }
  },

  async down(queryInterface) {
    await queryInterface.sequelize.query(
      'ALTER TABLE game_sessions DROP COLUMN host_user_id'
    );
    await queryInterface.sequelize.query(
      `ALTER TABLE game_sessions
       MODIFY COLUMN status ENUM('active','paused','completed','abandoned') NOT NULL DEFAULT 'active'`
    );
  },
};
