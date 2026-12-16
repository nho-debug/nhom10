const path = require('path');

require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { client, connectRedis, delCacheByPrefix } = require('../src/config/redis');

async function clearCatalogCache() {
  try {
    await connectRedis();

    if (!client.isOpen) {
      console.log('Redis is unavailable; catalog cache was not cleared.');
      return;
    }

    await Promise.all(['products:', 'categories:', 'filters:'].map(delCacheByPrefix));
    console.log('Catalog, category, and filter caches cleared.');
  } finally {
    if (client.isOpen) {
      await client.quit();
    }
  }
}

clearCatalogCache().catch((error) => {
  console.error('Could not clear catalog cache:', error.message);
  process.exitCode = 1;
});
