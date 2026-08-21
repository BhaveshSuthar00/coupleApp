async function ensureLiveSessionSchema() {
  const { sequelize } = require('../models');
  await sequelize.query(
    `ALTER TABLE game_sessions
     MODIFY COLUMN status ENUM('pending','active','paused','completed','abandoned') NOT NULL DEFAULT 'active'`
  );
  const [cols] = await sequelize.query(
    `SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'game_sessions' AND COLUMN_NAME = 'host_user_id'`
  );
  if (!cols.length) {
    await sequelize.query(
      'ALTER TABLE game_sessions ADD COLUMN host_user_id BIGINT UNSIGNED NULL AFTER game_type_id'
    );
  }
}

function liveInvitePayload(session, gameType, host) {
  return {
    id: session.id,
    game_type_id: session.game_type_id,
    game_name: gameType?.name || 'a game',
    host_user_id: session.host_user_id,
    host_name: host?.display_name || 'Your partner',
    mode: session.mode,
    status: session.status,
  };
}

module.exports = { ensureLiveSessionSchema, liveInvitePayload };
