'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const table = await queryInterface.describeTable('couples');
    if (!table.bond_type) {
      await queryInterface.addColumn('couples', 'bond_type', {
        type: Sequelize.ENUM('dating', 'engaged', 'married'),
        allowNull: true,
      });
    }
    if (!table.together_since) {
      await queryInterface.addColumn('couples', 'together_since', {
        type: Sequelize.DATEONLY,
        allowNull: true,
      });
    }
  },

  async down(queryInterface) {
    const table = await queryInterface.describeTable('couples');
    if (table.together_since) await queryInterface.removeColumn('couples', 'together_since');
    if (table.bond_type) await queryInterface.removeColumn('couples', 'bond_type');
  },
};
