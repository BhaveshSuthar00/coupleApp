const http = require('http');
const { Server } = require('socket.io');
const env = require('./config/env');
const { sequelize } = require('./models');
const { app } = require('./app');
const { attachSockets } = require('./sockets');
const { ensureReplyToColumn } = require('./services/chat');
const { ensureAvatarColumn } = require('./services/avatars');
const { ensureTogetherColumns } = require('./services/together');
const { ensureLiveSessionSchema } = require('./services/liveSession');

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: env.nodeEnv === 'production' ? env.frontendOrigin : true,
    credentials: false,
  },
});
attachSockets(io);

async function start() {
  env.assertProductionSecrets();
  await sequelize.authenticate();
  await ensureReplyToColumn();
  await ensureAvatarColumn();
  await ensureTogetherColumns();
  await ensureLiveSessionSchema();
  server.listen(env.port, () => {
    console.log(`API listening on ${env.port}`);
    console.log('[chat] send path ready (raw SQL insert)');
  });
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
