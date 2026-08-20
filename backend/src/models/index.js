const { sequelize } = require('../config/database');
const User = require('./User');
const UserDevice = require('./UserDevice');
const Couple = require('./Couple');
const CoupleMember = require('./CoupleMember');
const BoundaryCategory = require('./BoundaryCategory');
const UserBoundaryPreference = require('./UserBoundaryPreference');
const CoupleBoundaryResolution = require('./CoupleBoundaryResolution');
const SafeWordEvent = require('./SafeWordEvent');
const Tier = require('./Tier');
const CoupleTierUnlock = require('./CoupleTierUnlock');
const GameType = require('./GameType');
const ContentItem = require('./ContentItem');
const ContentItemCategory = require('./ContentItemCategory');
const GameSession = require('./GameSession');
const GameSessionEvent = require('./GameSessionEvent');
const ChatThread = require('./ChatThread');
const ChatMessage = require('./ChatMessage');
const MoodCheckin = require('./MoodCheckin');
const CoupleSubscription = require('./CoupleSubscription');
const { recomputeCoupleResolutions } = require('../services/boundaryResolve');

User.hasMany(UserDevice, { foreignKey: 'user_id' });
UserDevice.belongsTo(User, { foreignKey: 'user_id' });

Couple.hasMany(CoupleMember, { foreignKey: 'couple_id' });
CoupleMember.belongsTo(Couple, { foreignKey: 'couple_id' });
User.hasMany(CoupleMember, { foreignKey: 'user_id' });
CoupleMember.belongsTo(User, { foreignKey: 'user_id' });

Couple.belongsTo(Tier, { foreignKey: 'current_tier_id', constraints: false });
BoundaryCategory.belongsTo(Tier, { foreignKey: 'min_tier_id', constraints: false, as: 'MinTier' });

UserBoundaryPreference.belongsTo(User, { foreignKey: 'user_id' });
UserBoundaryPreference.belongsTo(Couple, { foreignKey: 'couple_id' });
UserBoundaryPreference.belongsTo(BoundaryCategory, { foreignKey: 'category_id' });

CoupleBoundaryResolution.belongsTo(Couple, { foreignKey: 'couple_id' });
CoupleBoundaryResolution.belongsTo(BoundaryCategory, { foreignKey: 'category_id' });

SafeWordEvent.belongsTo(Couple, { foreignKey: 'couple_id' });
SafeWordEvent.belongsTo(User, { foreignKey: 'triggered_by' });
SafeWordEvent.belongsTo(GameSession, { foreignKey: 'session_id', constraints: false });

Couple.hasMany(CoupleTierUnlock, { foreignKey: 'couple_id' });
CoupleTierUnlock.belongsTo(Couple, { foreignKey: 'couple_id' });
CoupleTierUnlock.belongsTo(Tier, { foreignKey: 'tier_id' });
Tier.hasMany(CoupleTierUnlock, { foreignKey: 'tier_id' });

GameType.hasMany(ContentItem, { foreignKey: 'game_type_id' });
ContentItem.belongsTo(GameType, { foreignKey: 'game_type_id' });
ContentItem.belongsTo(Tier, { foreignKey: 'tier_id' });
ContentItem.belongsToMany(BoundaryCategory, {
  through: ContentItemCategory,
  foreignKey: 'content_item_id',
  otherKey: 'category_id',
});
BoundaryCategory.belongsToMany(ContentItem, {
  through: ContentItemCategory,
  foreignKey: 'category_id',
  otherKey: 'content_item_id',
});

GameSession.belongsTo(Couple, { foreignKey: 'couple_id' });
GameSession.belongsTo(GameType, { foreignKey: 'game_type_id' });
GameSession.hasMany(GameSessionEvent, { foreignKey: 'session_id' });
GameSessionEvent.belongsTo(GameSession, { foreignKey: 'session_id' });
GameSessionEvent.belongsTo(ContentItem, { foreignKey: 'content_item_id' });
GameSessionEvent.belongsTo(User, { foreignKey: 'acted_by' });

ChatThread.belongsTo(Couple, { foreignKey: 'couple_id' });
Couple.hasOne(ChatThread, { foreignKey: 'couple_id' });
ChatThread.hasMany(ChatMessage, { foreignKey: 'thread_id' });
ChatMessage.belongsTo(ChatThread, { foreignKey: 'thread_id' });
ChatMessage.belongsTo(User, { foreignKey: 'sender_id' });
ChatMessage.belongsTo(GameSessionEvent, { foreignKey: 'game_session_event_id' });

MoodCheckin.belongsTo(User, { foreignKey: 'user_id' });
MoodCheckin.belongsTo(Couple, { foreignKey: 'couple_id' });
CoupleSubscription.belongsTo(Couple, { foreignKey: 'couple_id' });

async function afterPrefSave(pref) {
  await recomputeCoupleResolutions(pref.couple_id);
}

UserBoundaryPreference.afterSave(afterPrefSave);
UserBoundaryPreference.afterDestroy(afterPrefSave);

module.exports = {
  sequelize,
  User,
  UserDevice,
  Couple,
  CoupleMember,
  BoundaryCategory,
  UserBoundaryPreference,
  CoupleBoundaryResolution,
  SafeWordEvent,
  Tier,
  CoupleTierUnlock,
  GameType,
  ContentItem,
  ContentItemCategory,
  GameSession,
  GameSessionEvent,
  ChatThread,
  ChatMessage,
  MoodCheckin,
  CoupleSubscription,
};
