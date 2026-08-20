const { recomputeCoupleResolutions } = require('../services/boundaryResolve');
const { Couple } = require('../models');

async function recomputeAll() {
  const couples = await Couple.findAll();
  for (const c of couples) {
    await recomputeCoupleResolutions(c.id);
  }
}

module.exports = { recomputeAll };
