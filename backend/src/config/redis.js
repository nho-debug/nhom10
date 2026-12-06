const { createClient } = require('redis');
const env = require('./env');

const client = createClient({ url: env.redisUrl });
let isReady = false;

client.on('ready', () => {
  isReady = true;
});

client.on('error', (err) => {
  isReady = false;
  if (env.nodeEnv !== 'test') {
    console.warn('[Redis] Warning:', err.message);
  }
});

async function connectRedis() {
  if (!client.isOpen) {
    try {
      await client.connect();
    } catch (err) {
      console.warn('[Redis] Fallback to DB because connection failed:', err.message);
    }
  }
}

async function getCache(key) {
  if (!isReady || !client.isOpen) return null;
  try {
    const raw = await client.get(key);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

async function setCache(key, value, ttlSeconds = 300) {
  if (!isReady || !client.isOpen) return;
  try {
    await client.set(key, JSON.stringify(value), { EX: ttlSeconds });
  } catch {
    // Ignore cache write errors
  }
}

async function delCacheByPrefix(prefix) {
  if (!isReady || !client.isOpen) return;
  try {
    const keys = await client.keys(`${prefix}*`);
    if (keys.length > 0) {
      await client.del(keys);
    }
  } catch {
    // Ignore cache delete errors
  }
}

module.exports = {
  client,
  connectRedis,
  getCache,
  setCache,
  delCacheByPrefix,
};
