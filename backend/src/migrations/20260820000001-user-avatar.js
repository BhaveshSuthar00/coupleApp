'use strict';

module.exports = {
  async up(queryInterface) {
    const table = await queryInterface.describeTable('users');
    if (table.avatar_key) return;
    await queryInterface.addColumn('users', 'avatar_key', {
      type: queryInterface.sequelize.Sequelize.DataTypes.STRING(40),
      allowNull: true,
    });
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable('users');
    if (!table.avatar_key) return;
    await queryInterface.removeColumn('users', 'avatar_key');
  },
};
