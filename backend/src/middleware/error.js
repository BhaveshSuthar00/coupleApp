const env = require('../config/env');

function isSequelizeError(err) {
  return Boolean(err && typeof err.name === 'string' && err.name.startsWith('Sequelize'));
}

function clientError(err) {
  if (err && err.name === 'ZodError') {
    return { status: 400, error: 'validation', issues: err.issues };
  }
  if (isSequelizeError(err)) {
    return { status: 500, error: 'send_failed', message: 'server_error' };
  }
  const status = err.status || 500;
  return {
    status,
    error: err.code || (status >= 500 ? 'server_error' : err.message) || 'server_error',
    message: err.publicMessage || (status < 500 ? err.message : 'server_error'),
  };
}

function errorHandler(err, req, res, next) {
  const payload = clientError(err);
  if (payload.status >= 500) {
    console.error('[chat] api error', {
      path: req?.originalUrl || req?.path,
      name: err?.name,
      message: err?.message,
      mysql: err?.parent?.sqlMessage,
      mapped: payload.error,
    });
    console.error(err);
    if (env.nodeEnv !== 'production') {
      payload.debug = err.parent?.sqlMessage || err.message;
    }
  }
  const { status, ...body } = payload;
  res.status(status).json(body);
}

function asyncHandler(fn) {
  return (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
}

module.exports = { errorHandler, asyncHandler, clientError };
