'use strict';

const SQL = `
CREATE TABLE users (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    email               VARCHAR(255) NOT NULL UNIQUE,
    password_hash       VARCHAR(255) NOT NULL,
    display_name        VARCHAR(100) NOT NULL,
    date_of_birth       DATE NOT NULL,
    age_verified_at     DATETIME NULL,
    age_verification_method VARCHAR(50) NULL,
    email_verified_at   DATETIME NULL,
    totp_secret         VARCHAR(255) NULL,
    totp_enabled        BOOLEAN NOT NULL DEFAULT FALSE,
    status               ENUM('active','suspended','deleted') NOT NULL DEFAULT 'active',
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    deleted_at          DATETIME NULL
) ENGINE=InnoDB;

CREATE TABLE user_devices (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id             BIGINT UNSIGNED NOT NULL,
    device_label        VARCHAR(150) NULL,
    refresh_token_hash  VARCHAR(255) NOT NULL,
    last_seen_at        DATETIME NULL,
    revoked_at          DATETIME NULL,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_user_devices_user (user_id)
) ENGINE=InnoDB;

CREATE TABLE couples (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    invite_code         VARCHAR(20) NOT NULL UNIQUE,
    invite_code_expires_at DATETIME NULL,
    status              ENUM('pending','active','paused','unlinked') NOT NULL DEFAULT 'pending',
    current_tier_id     BIGINT UNSIGNED NULL,
    streak_days         INT UNSIGNED NOT NULL DEFAULT 0,
    last_active_at      DATETIME NULL,
    unlink_requested_by BIGINT UNSIGNED NULL,
    unlink_requested_at DATETIME NULL,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE couple_members (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    couple_id           BIGINT UNSIGNED NOT NULL,
    user_id             BIGINT UNSIGNED NOT NULL,
    accepted_at         DATETIME NULL,
    role                ENUM('member') NOT NULL DEFAULT 'member',
    joined_at           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (couple_id) REFERENCES couples(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE KEY uq_couple_user (couple_id, user_id),
    INDEX idx_couple_members_user (user_id)
) ENGINE=InnoDB;

CREATE TABLE boundary_categories (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    slug                VARCHAR(100) NOT NULL UNIQUE,
    label                VARCHAR(150) NOT NULL,
    description         TEXT NULL,
    min_tier_id         BIGINT UNSIGNED NULL,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    sort_order          INT NOT NULL DEFAULT 0,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE user_boundary_preferences (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id             BIGINT UNSIGNED NOT NULL,
    couple_id           BIGINT UNSIGNED NOT NULL,
    category_id         BIGINT UNSIGNED NOT NULL,
    answer              ENUM('yes','maybe','no') NOT NULL,
    updated_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (couple_id) REFERENCES couples(id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES boundary_categories(id) ON DELETE CASCADE,
    UNIQUE KEY uq_user_couple_category (user_id, couple_id, category_id)
) ENGINE=InnoDB;

CREATE TABLE couple_boundary_resolutions (
    couple_id           BIGINT UNSIGNED NOT NULL,
    category_id         BIGINT UNSIGNED NOT NULL,
    resolved_status     ENUM('allowed','soft','blocked') NOT NULL,
    recomputed_at       DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (couple_id, category_id),
    FOREIGN KEY (couple_id) REFERENCES couples(id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES boundary_categories(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE safe_word_events (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    couple_id           BIGINT UNSIGNED NOT NULL,
    triggered_by        BIGINT UNSIGNED NOT NULL,
    session_id          BIGINT UNSIGNED NULL,
    triggered_at        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resumed_at          DATETIME NULL,
    FOREIGN KEY (couple_id) REFERENCES couples(id) ON DELETE CASCADE,
    FOREIGN KEY (triggered_by) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE tiers (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    slug                VARCHAR(50) NOT NULL UNIQUE,
    label                VARCHAR(100) NOT NULL,
    level                TINYINT UNSIGNED NOT NULL UNIQUE,
    requires_subscription BOOLEAN NOT NULL DEFAULT FALSE,
    description         TEXT NULL,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE
) ENGINE=InnoDB;

CREATE TABLE couple_tier_unlocks (
    couple_id           BIGINT UNSIGNED NOT NULL,
    tier_id             BIGINT UNSIGNED NOT NULL,
    unlocked_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    unlocked_via        ENUM('mutual_progression','subscription','promo') NOT NULL DEFAULT 'mutual_progression',
    PRIMARY KEY (couple_id, tier_id),
    FOREIGN KEY (couple_id) REFERENCES couples(id) ON DELETE CASCADE,
    FOREIGN KEY (tier_id) REFERENCES tiers(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE game_types (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    slug                VARCHAR(60) NOT NULL UNIQUE,
    name                VARCHAR(120) NOT NULL,
    description         TEXT NULL,
    mechanic            ENUM('prompt_response','blind_reveal','swipe_tally','scenario_chat','scored_quiz')
                          NOT NULL,
    supports_async       BOOLEAN NOT NULL DEFAULT TRUE,
    supports_sync         BOOLEAN NOT NULL DEFAULT TRUE,
    config              JSON NULL,
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE content_items (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    game_type_id        BIGINT UNSIGNED NOT NULL,
    tier_id             BIGINT UNSIGNED NOT NULL,
    body                TEXT NOT NULL,
    body_meta           JSON NULL,
    locale              VARCHAR(10) NOT NULL DEFAULT 'en',
    is_active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_by          ENUM('system','moderator','user_submitted') NOT NULL DEFAULT 'system',
    moderation_status   ENUM('approved','pending','rejected') NOT NULL DEFAULT 'approved',
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (game_type_id) REFERENCES game_types(id) ON DELETE CASCADE,
    FOREIGN KEY (tier_id) REFERENCES tiers(id) ON DELETE RESTRICT,
    INDEX idx_content_game_tier (game_type_id, tier_id, is_active)
) ENGINE=InnoDB;

CREATE TABLE content_item_categories (
    content_item_id     BIGINT UNSIGNED NOT NULL,
    category_id         BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (content_item_id, category_id),
    FOREIGN KEY (content_item_id) REFERENCES content_items(id) ON DELETE CASCADE,
    FOREIGN KEY (category_id) REFERENCES boundary_categories(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE game_sessions (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    couple_id           BIGINT UNSIGNED NOT NULL,
    game_type_id        BIGINT UNSIGNED NOT NULL,
    mode                ENUM('sync','async') NOT NULL DEFAULT 'async',
    status              ENUM('active','paused','completed','abandoned') NOT NULL DEFAULT 'active',
    started_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ended_at            DATETIME NULL,
    scheduled_for        DATETIME NULL,
    FOREIGN KEY (couple_id) REFERENCES couples(id) ON DELETE CASCADE,
    FOREIGN KEY (game_type_id) REFERENCES game_types(id) ON DELETE CASCADE,
    INDEX idx_sessions_couple_status (couple_id, status)
) ENGINE=InnoDB;

CREATE TABLE game_session_events (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    session_id          BIGINT UNSIGNED NOT NULL,
    content_item_id     BIGINT UNSIGNED NULL,
    acted_by             BIGINT UNSIGNED NULL,
    event_type          ENUM('served','responded','skipped','completed','reacted') NOT NULL,
    response_body        TEXT NULL,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (session_id) REFERENCES game_sessions(id) ON DELETE CASCADE,
    FOREIGN KEY (content_item_id) REFERENCES content_items(id) ON DELETE SET NULL,
    FOREIGN KEY (acted_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_events_session (session_id)
) ENGINE=InnoDB;

CREATE TABLE chat_threads (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    couple_id           BIGINT UNSIGNED NOT NULL UNIQUE,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (couple_id) REFERENCES couples(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE chat_messages (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    thread_id           BIGINT UNSIGNED NOT NULL,
    sender_id           BIGINT UNSIGNED NOT NULL,
    message_type        ENUM('text','game_prompt','system') NOT NULL DEFAULT 'text',
    body_ciphertext     VARBINARY(4000) NOT NULL,
    body_iv             VARBINARY(16) NOT NULL,
    body_auth_tag       VARBINARY(16) NOT NULL,
    dek_version         SMALLINT UNSIGNED NOT NULL,
    game_session_event_id BIGINT UNSIGNED NULL,
    reply_to_id         BIGINT UNSIGNED NULL,
    read_at             DATETIME NULL,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (thread_id) REFERENCES chat_threads(id) ON DELETE CASCADE,
    FOREIGN KEY (sender_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (game_session_event_id) REFERENCES game_session_events(id) ON DELETE SET NULL,
    FOREIGN KEY (reply_to_id) REFERENCES chat_messages(id) ON DELETE SET NULL,
    INDEX idx_messages_thread_created (thread_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE mood_checkins (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id             BIGINT UNSIGNED NOT NULL,
    couple_id           BIGINT UNSIGNED NOT NULL,
    mood                ENUM('low_energy','playful','romantic','spicy') NOT NULL,
    checkin_date        DATE NOT NULL,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (couple_id) REFERENCES couples(id) ON DELETE CASCADE,
    UNIQUE KEY uq_user_couple_date (user_id, couple_id, checkin_date)
) ENGINE=InnoDB;

CREATE TABLE couple_subscriptions (
    id                  BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    couple_id           BIGINT UNSIGNED NOT NULL,
    plan_slug           VARCHAR(50) NOT NULL,
    status              ENUM('active','canceled','past_due','trialing') NOT NULL,
    current_period_end  DATETIME NOT NULL,
    provider             VARCHAR(50) NOT NULL,
    provider_ref         VARCHAR(255) NULL,
    created_at          DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (couple_id) REFERENCES couples(id) ON DELETE CASCADE
) ENGINE=InnoDB;
`;

module.exports = {
  async up(queryInterface) {
    const statements = SQL.split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const stmt of statements) {
      await queryInterface.sequelize.query(stmt);
    }
  },

  async down(queryInterface) {
    const tables = [
      'couple_subscriptions',
      'mood_checkins',
      'chat_messages',
      'chat_threads',
      'game_session_events',
      'game_sessions',
      'content_item_categories',
      'content_items',
      'game_types',
      'couple_tier_unlocks',
      'tiers',
      'safe_word_events',
      'couple_boundary_resolutions',
      'user_boundary_preferences',
      'boundary_categories',
      'couple_members',
      'couples',
      'user_devices',
      'users',
    ];
    for (const t of tables) {
      await queryInterface.sequelize.query(`DROP TABLE IF EXISTS ${t}`);
    }
  },
};
