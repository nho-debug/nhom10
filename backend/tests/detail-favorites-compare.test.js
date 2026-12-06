const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

const env = require('../src/config/env');
const pool = require('../src/config/db');
const errorHandler = require('../src/middlewares/errorHandler');
const favoritesRepository = require('../src/modules/favorites/favorites.repository');
const favoritesRoutes = require('../src/modules/favorites/favorites.routes');
const productsService = require('../src/modules/products/products.service');
const productsRoutes = require('../src/modules/products/products.routes');

test('productsService.getProductDetail includes variants, album images with thumbnail fallback, and discontinued status', async (t) => {
  const origQuery = pool.query;
  t.after(() => {
    pool.query = origQuery;
  });

  pool.query = async (sql) => {
    if (sql.includes('FROM products p')) {
      return [
        [
          {
            id: 1,
            name: 'Asus TUF Gaming A15',
            brand: 'Asus',
            category_name: 'Laptop Gaming',
            base_price: 18990000,
            original_price: 21990000,
            warranty_months: 24,
            thumbnail_url: 'https://example.com/thumb.jpg',
            status: 1,
          },
        ],
      ];
    }
    if (sql.includes('FROM product_variants')) {
      return [
        [
          {
            id: 11,
            product_id: 1,
            ram: '16GB DDR5',
            ssd: '512GB NVMe',
            price: 18990000,
            stock_quantity: 5,
            status: 1,
          },
          {
            id: 12,
            product_id: 1,
            ram: '32GB DDR5',
            ssd: '1TB NVMe',
            price: 21490000,
            stock_quantity: 0,
            status: 0,
          },
        ],
      ];
    }
    if (sql.includes('FROM product_images')) {
      return [[{ id: 101, image_url: 'https://example.com/gallery-1.jpg', sort_order: 1 }]];
    }
    return [[]];
  };

  const detail = await productsService.getProductDetail(1);
  assert.equal(detail.id, 1);
  assert.equal(detail.variants.length, 2);
  assert.equal(detail.total_stock, 5);
  assert.equal(detail.effective_price, 18990000);
  assert.equal(detail.images.length, 2);
  assert.equal(detail.images[0].image_url, 'https://example.com/thumb.jpg');
});

test('HTTP integration: /api/v1/products/compare validates 2-3 IDs and returns side-by-side specs', async (t) => {
  const origCompare = productsService.compareProducts;
  t.after(() => {
    productsService.compareProducts = origCompare;
  });

  productsService.compareProducts = async (ids) =>
    ids.map((id) => ({
      id,
      name: `Laptop ${id}`,
      brand: id === 1 ? 'Asus' : 'Lenovo',
      effective_price: id === 1 ? 18990000 : 26500000,
      total_stock: 5,
      status: 1,
      defaultVariant: { cpu: 'Ryzen 5', ram: '16GB', ssd: '512GB', gpu: 'RTX 3050' },
    }));

  const app = express();
  app.use(express.json());
  app.use('/api/v1/products', productsRoutes);
  app.use(errorHandler);

  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  t.after(() => server.close());

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/products`;

  const oneIdRes = await fetch(`${baseUrl}/compare?ids=1`);
  assert.equal(oneIdRes.status, 400);

  const fourIdsRes = await fetch(`${baseUrl}/compare?ids=1,2,3,4`);
  assert.equal(fourIdsRes.status, 400);

  const validRes = await fetch(`${baseUrl}/compare?ids=1,2`);
  assert.equal(validRes.status, 200);
  const validJson = await validRes.json();
  assert.equal(validJson.success, true);
  assert.equal(validJson.data.length, 2);
  assert.equal(validJson.data[0].defaultVariant.ram, '16GB');
});

test('HTTP integration: /api/v1/favorites enforces auth and toggles/removes user favorites', async (t) => {
  const origList = favoritesRepository.listByUser;
  const origFindProd = favoritesRepository.findProductById;
  const origExists = favoritesRepository.exists;
  const origAdd = favoritesRepository.add;
  const origRemove = favoritesRepository.remove;

  t.after(() => {
    favoritesRepository.listByUser = origList;
    favoritesRepository.findProductById = origFindProd;
    favoritesRepository.exists = origExists;
    favoritesRepository.add = origAdd;
    favoritesRepository.remove = origRemove;
  });

  const favSet = new Set();
  favoritesRepository.findProductById = async (id) => (id === 1 ? { id: 1, name: 'Asus TUF', status: 1 } : null);
  favoritesRepository.exists = async (_uid, pid) => favSet.has(pid);
  favoritesRepository.add = async (_uid, pid) => {
    favSet.add(pid);
  };
  favoritesRepository.remove = async (_uid, pid) => {
    return favSet.delete(pid);
  };
  favoritesRepository.listByUser = async () =>
    [...favSet].map((id) => ({ id, name: 'Asus TUF', brand: 'Asus', status: 1, total_stock: 10 }));

  const app = express();
  app.use(express.json());
  app.use('/api/v1/favorites', favoritesRoutes);
  app.use(errorHandler);

  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  t.after(() => server.close());

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/favorites`;
  const userToken = jwt.sign({ id: 2, role: 'CUSTOMER', email: 'customer@namthanh.vn' }, env.jwt.secret);

  // Unauthenticated blocked
  const unauthRes = await fetch(baseUrl);
  assert.equal(unauthRes.status, 401);

  // Toggle on -> isFavorite true
  const toggleOn = await fetch(`${baseUrl}/toggle`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${userToken}`,
    },
    body: JSON.stringify({ productId: 1 }),
  });
  assert.equal(toggleOn.status, 200);
  const toggleOnJson = await toggleOn.json();
  assert.equal(toggleOnJson.data.isFavorite, true);
  assert.equal(toggleOnJson.data.items.length, 1);

  // Toggle off -> isFavorite false
  const toggleOff = await fetch(`${baseUrl}/toggle`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${userToken}`,
    },
    body: JSON.stringify({ productId: 1 }),
  });
  assert.equal(toggleOff.status, 200);
  const toggleOffJson = await toggleOff.json();
  assert.equal(toggleOffJson.data.isFavorite, false);
  assert.equal(toggleOffJson.data.items.length, 0);

  // Missing product returns 404
  const notFoundRes = await fetch(baseUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${userToken}`,
    },
    body: JSON.stringify({ productId: 999 }),
  });
  assert.equal(notFoundRes.status, 404);
});
