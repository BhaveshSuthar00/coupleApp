const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const MoodCheckin = sequelize.define(
  'MoodCheckin',
  {
    id: { type: DataTypes.BIGINT.UNSIGNED, autoIncrement: true, primaryKey: true },
    user_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    couple_id: { type: DataTypes.BIGINT.UNSIGNED, allowNull: false },
    mood: {
      type: DataTypes.ENUM('low_energy', 'playful', 'romantic', 'spicy'),
      allowNull: false,
    },
    checkin_date: { type: DataTypes.DATEONLY, allowNull: false },
  },
  { tableName: 'mood_checkins', updatedAt: false }
);

module.exports = MoodCheckin;
