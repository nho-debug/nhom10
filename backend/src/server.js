const app = require('./app');
const env = require('./config/env');
const { connectRedis } = require('./config/redis');

async function startServer() {
  await connectRedis();
  app.listen(env.port, () => {
    console.log(`[Backend] NamThanh Laptop API listening on http://localhost:${env.port}`);
  });
}

startServer();
