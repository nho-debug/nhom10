const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

const env = require('../src/config/env');
const pool = require('../src/config/db');
const redisConfig = require('../src/config/redis');
const errorHandler = require('../src/middlewares/errorHandler');
const {
  validateProductQuery,
  buildProductListCacheKey,
  expandUsageTerms,
} = require('../src/modules/products/products.validation');
const productsService = require('../src/modules/products/products.service');
const productsRoutes = require('../src/modules/products/products.routes');
const categoriesRoutes = require('../src/modules/categories/categories.routes');

test('validateProductQuery validates multi-criteria params and rejects minPrice > maxPrice', () => {
  const valid = validateProductQuery({
    keyword: 'Legion',
    brand: 'Lenovo',
    usageType: 'Đồ họa',
    minPrice: '15000000',
    maxPrice: '30000000',
    cpu: 'Core i7',
    ram: '16GB',
    ssd: '1TB',
    vga: 'RTX 4060',
    screen: '16 inch',
    sort: 'price_asc',
    page: '2',
    limit: '8',
  });

  assert.equal(valid.isValid, true);
  assert.equal(valid.filters.page, 2);
  assert.equal(valid.filters.limit, 8);
  assert.equal(valid.filters.offset, 8);
  assert.equal(valid.filters.minPrice, 15000000);
  assert.equal(valid.filters.maxPrice, 30000000);
  assert.equal(valid.filters.vga, 'RTX 4060');

  const badPriceRange = validateProductQuery({ minPrice: '25000000', maxPrice: '15000000' });
  assert.equal(badPriceRange.isValid, false);
  assert.ok(badPriceRange.errors.some((e) => e.field === 'priceRange'));

  const badPageLimit = validateProductQuery({ page: '0', limit: '-5', categoryId: 'abc' });
  assert.equal(badPageLimit.isValid, false);
  assert.ok(badPageLimit.errors.some((e) => e.field === 'page'));
  assert.ok(badPageLimit.errors.some((e) => e.field === 'limit'));
  assert.ok(badPageLimit.errors.some((e) => e.field === 'categoryId'));
});

test('buildProductListCacheKey is deterministic and expandUsageTerms maps Vietnamese usage', () => {
  const keyA = buildProductListCacheKey(validateProductQuery({ brand: 'Asus', page: '1', ram: '16GB' }).filters);
  const keyB = buildProductListCacheKey(validateProductQuery({ ram: '16GB', page: '1', brand: 'Asus' }).filters);
  assert.equal(keyA, keyB);

  const terms = expandUsageTerms('Đồ họa');
  assert.ok(terms.includes('do hoa'));
  assert.ok(terms.includes('đồ họa'));
});

test('HTTP integration: products & categories endpoints, validation, cache invalidation, and status hiding', async (t) => {
  const origListProducts = productsService.listProducts;
  const origGetFilterOptions = productsService.getFilterOptions;
  const origGetShowcase = productsService.getHomepageShowcase;
  const origGetDetail = productsService.getProductDetail;
  const origInvalidate = productsService.invalidateCatalogCaches;
  const origPoolQuery = pool.query;
  const origGetCache = redisConfig.getCache;
  const origSetCache = redisConfig.setCache;
  const origDelPrefix = redisConfig.delCacheByPrefix;

  t.after(() => {
    productsService.listProducts = origListProducts;
    productsService.getFilterOptions = origGetFilterOptions;
    productsService.getHomepageShowcase = origGetShowcase;
    productsService.getProductDetail = origGetDetail;
    productsService.invalidateCatalogCaches = origInvalidate;
    pool.query = origPoolQuery;
    redisConfig.getCache = origGetCache;
    redisConfig.setCache = origSetCache;
    redisConfig.delCacheByPrefix = origDelPrefix;
  });

  const invalidatedPrefixes = [];
  let cachedCategories = null;
  let lastQueryFilters = null;

  redisConfig.getCache = async (key) => (key === 'categories:active' ? cachedCategories : null);
  redisConfig.setCache = async (key, val) => {
    if (key === 'categories:active') cachedCategories = val;
  };
  redisConfig.delCacheByPrefix = async (prefix) => {
    invalidatedPrefixes.push(prefix);
  };

  productsService.listProducts = async (filters) => {
    lastQueryFilters = filters;
    return {
      data: [
        {
          id: 1,
          name: 'Asus TUF Gaming A15',
          brand: 'Asus',
          status: 1,
          effective_price: 18990000,
          total_stock: 15,
        },
      ],
      meta: { page: filters.page, limit: filters.limit, total: 1, totalPages: 1 },
    };
  };

  productsService.getFilterOptions = async () => ({
    brands: [{ name: 'Asus', count: 1 }],
    categories: [{ id: 1, name: 'Laptop Gaming', product_count: 1 }],
    usageTypes: ['Văn phòng', 'Gaming', 'Đồ họa', 'Mỏng nhẹ'],
    cpus: ['AMD Ryzen 5 7535HS'],
    rams: ['16GB DDR5'],
    ssds: ['512GB NVMe PCIe'],
    vgas: ['NVIDIA GeForce RTX 3050 4GB'],
    screens: ['15.6 inch FHD 144Hz'],
    priceRange: { min: 15490000, max: 26500000 },
  });

  productsService.getHomepageShowcase = async () => ({
    featured: [{ id: 1, name: 'Asus TUF Gaming A15', status: 1 }],
    bestsellers: [{ id: 1, name: 'Asus TUF Gaming A15', status: 1 }],
    flashSale: [{ id: 1, name: 'Asus TUF Gaming A15', status: 1, discount_percent: 14 }],
  });

  productsService.getProductDetail = async (id) => (id === 999 ? null : { id, name: 'Asus TUF', variants: [] });
  productsService.invalidateCatalogCaches = async () => {
    invalidatedPrefixes.push('products:', 'categories:', 'filters:');
  };

  pool.query = async (sql, params) => {
    if (sql.includes('UPDATE products SET status')) {
      return [{ affectedRows: Number(params[1]) === 1 ? 1 : 0 }];
    }
    if (sql.includes('FROM categories c')) {
      return [[{ id: 1, name: 'Laptop Gaming', slug: 'laptop-gaming', product_count: 1 }]];
    }
    if (sql.includes('INSERT INTO categories')) {
      return [{ insertId: 5 }];
    }
    if (sql.includes('SELECT COUNT(*) AS total FROM products WHERE category_id')) {
      return [[{ total: Number(params[0]) === 1 ? 2 : 0 }]];
    }
    return [[]];
  };

  const app = express();
  app.use(express.json());
  app.use('/api/v1/products', productsRoutes);
  app.use('/api/v1/categories', categoriesRoutes);
  app.use(errorHandler);

  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  t.after(() => server.close());

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1`;
  const adminToken = jwt.sign({ id: 1, role: 'ADMIN', email: 'admin@namthanh.vn' }, env.jwt.secret);

  // 1. minPrice > maxPrice returns 400 with explicit error
  const badPriceRes = await fetch(`${baseUrl}/products?minPrice=30000000&maxPrice=15000000`);
  assert.equal(badPriceRes.status, 400);
  const badPriceJson = await badPriceRes.json();
  assert.equal(badPriceJson.success, false);
  assert.ok(badPriceJson.errors.some((e) => e.field === 'priceRange'));

  // 2. Multi-criteria search passes normalized filters & returns pagination meta
  const searchRes = await fetch(
    `${baseUrl}/products?keyword=Asus&brand=Asus&usageType=Gaming&cpu=Ryzen&ram=16GB&ssd=512GB&vga=RTX&screen=144Hz&minPrice=10000000&maxPrice=25000000&sort=price_asc&page=1&limit=8`
  );
  assert.equal(searchRes.status, 200);
  const searchJson = await searchRes.json();
  assert.equal(searchJson.success, true);
  assert.equal(searchJson.meta.totalPages, 1);
  assert.equal(lastQueryFilters.ssd, '512GB');
  assert.equal(lastQueryFilters.vga, 'RTX');
  assert.equal(lastQueryFilters.screen, '144Hz');

  // 3. Filters & Featured endpoints
  const filtersRes = await fetch(`${baseUrl}/products/filters`);
  assert.equal(filtersRes.status, 200);
  const filtersJson = await filtersRes.json();
  assert.ok(filtersJson.data.vgas.includes('NVIDIA GeForce RTX 3050 4GB'));

  const featuredRes = await fetch(`${baseUrl}/products/featured`);
  assert.equal(featuredRes.status, 200);
  const featuredJson = await featuredRes.json();
  assert.equal(featuredJson.data.flashSale.length, 1);

  // 4. Discontinued / missing product detail returns 404
  const discontinuedRes = await fetch(`${baseUrl}/products/999`);
  assert.equal(discontinuedRes.status, 404);

  // 5. Admin toggling product status invalidates caches
  invalidatedPrefixes.length = 0;
  const statusRes = await fetch(`${baseUrl}/products/1/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ status: 0 }),
  });
  assert.equal(statusRes.status, 200);
  assert.ok(invalidatedPrefixes.includes('products:'));
  assert.ok(invalidatedPrefixes.includes('filters:'));

  // 6. Categories GET, POST (cache invalidation), DELETE linked conflict (409)
  const catListRes = await fetch(`${baseUrl}/categories`);
  assert.equal(catListRes.status, 200);
  const catListJson = await catListRes.json();
  assert.equal(catListJson.data.length, 1);

  const catCreateRes = await fetch(`${baseUrl}/categories`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${adminToken}`,
    },
    body: JSON.stringify({ name: 'Ultrabook', brand: 'HP' }),
  });
  assert.equal(catCreateRes.status, 201);

  const catDeleteConflict = await fetch(`${baseUrl}/categories/1`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` },
  });
  assert.equal(catDeleteConflict.status, 409);
});
