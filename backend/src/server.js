const http = require('http');
const { Server } = require('socket.io');
const env = require('./config/env');
const { sequelize } = require('./models');
const { app } = require('./app');
const { attachSockets } = require('./sockets');

const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: env.frontendOrigin, credentials: false },
});
attachSockets(io);

async function start() {
  await sequelize.authenticate();
  server.listen(env.port, () => {
    console.log(`API listening on ${env.port}`);
  });
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
