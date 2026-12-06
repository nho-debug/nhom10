const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

const env = require('../src/config/env');
const pool = require('../src/config/db');
const errorHandler = require('../src/middlewares/errorHandler');
const ordersRoutes = require('../src/modules/orders/orders.routes');
const warrantiesRoutes = require('../src/modules/warranties/warranties.routes');

test('warranties validation & effective status calculation handle empty, invalid, expired, and active cases', () => {
  assert.equal(warrantiesRoutes.validateWarrantyQuery('').isValid, false);
  assert.equal(warrantiesRoutes.validateWarrantyQuery('   ').isValid, false);
  assert.equal(warrantiesRoutes.validateWarrantyQuery('ab').isValid, false);
  assert.equal(warrantiesRoutes.validateWarrantyQuery('SN@INVALID!').isValid, false);
  assert.equal(warrantiesRoutes.validateWarrantyQuery('09123').isValid, false);

  const validSerial = warrantiesRoutes.validateWarrantyQuery('sn-asus9981');
  assert.equal(validSerial.isValid, true);
  assert.equal(validSerial.normalized, 'SN-ASUS9981');

  const validPhone = warrantiesRoutes.validateWarrantyQuery('0987 654 321');
  assert.equal(validPhone.isValid, true);
  assert.equal(validPhone.normalized, '0987654321');

  assert.equal(warrantiesRoutes.computeEffectiveWarrantyStatus({ status: 'ACTIVE', is_expired_by_date: 0 }), 'ACTIVE');
  assert.equal(warrantiesRoutes.computeEffectiveWarrantyStatus({ status: 'ACTIVE', is_expired_by_date: 1 }), 'EXPIRED');
  assert.equal(warrantiesRoutes.computeEffectiveWarrantyStatus({ status: 'IN_SERVICE', is_expired_by_date: 1 }), 'IN_SERVICE');
});

test('HTTP integration: order tracking enforces ownership (403), reports 404, and returns detail items', async (t) => {
  const origQuery = pool.query;
  t.after(() => {
    pool.query = origQuery;
  });

  const sampleOrders = [
    {
      id: 10,
      order_code: 'NT10000010',
      user_id: 2,
      recipient_name: 'Khach A',
      recipient_phone: '0987654321',
      recipient_email: 'a@namthanh.vn',
      shipping_address: 'Ha Noi',
      note: null,
      subtotal_amount: 18990000,
      discount_amount: 500000,
      total_amount: 18490000,
      payment_method: 'COD',
      payment_status: 'UNPAID',
      order_status: 'SHIPPING',
      cancel_reason: null,
      created_at: '2026-12-01T10:00:00Z',
    },
    {
      id: 11,
      order_code: 'NT10000011',
      user_id: 3,
      recipient_name: 'Khach B',
      recipient_phone: '0911223344',
      shipping_address: 'HCM',
      subtotal_amount: 26500000,
      discount_amount: 0,
      total_amount: 26500000,
      payment_method: 'VIETQR',
      payment_status: 'PAID',
      order_status: 'COMPLETED',
      created_at: '2026-12-02T10:00:00Z',
    },
  ];

  pool.query = async (sql, params = []) => {
    if (sql.includes('FROM orders o')) {
      return [
        sampleOrders
          .filter((o) => o.user_id === params[0])
          .map((o) => ({ ...o, item_count: 1, items_summary: 'Asus TUF Gaming A15 (x1)' })),
      ];
    }
    if (sql.includes('SELECT * FROM orders WHERE UPPER(order_code)')) {
      const found = sampleOrders.find((o) => o.order_code === params[0]);
      return [found ? [found] : []];
    }
    if (sql.includes('FROM order_details')) {
      return [
        [
          {
            id: 1,
            product_id: 1,
            variant_id: 1,
            product_name_snapshot: 'Asus TUF Gaming A15',
            variant_spec_snapshot: 'Ryzen 5 / 16GB / 512GB',
            quantity: 1,
            unit_price: 18990000,
            line_total: 18990000,
          },
        ],
      ];
    }
    if (sql.includes('FROM payment_transactions')) {
      return [[]];
    }
    return [[]];
  };

  const app = express();
  app.use(express.json());
  app.use('/api/v1/orders', ordersRoutes);
  app.use(errorHandler);

  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  t.after(() => server.close());

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/orders`;
  const user2Token = jwt.sign({ id: 2, role: 'CUSTOMER', email: 'a@namthanh.vn' }, env.jwt.secret);
  const adminToken = jwt.sign({ id: 1, role: 'ADMIN', email: 'admin@namthanh.vn' }, env.jwt.secret);

  // Unauthenticated blocked
  const unauthRes = await fetch(`${baseUrl}/my`);
  assert.equal(unauthRes.status, 401);

  // Customer gets own orders list
  const myRes = await fetch(`${baseUrl}/my`, { headers: { Authorization: `Bearer ${user2Token}` } });
  assert.equal(myRes.status, 200);
  const myJson = await myRes.json();
  assert.equal(myJson.data.length, 1);
  assert.equal(myJson.data[0].order_code, 'NT10000010');

  // Customer views own order detail -> 200 with items
  const ownDetail = await fetch(`${baseUrl}/NT10000010`, { headers: { Authorization: `Bearer ${user2Token}` } });
  assert.equal(ownDetail.status, 200);
  const ownJson = await ownDetail.json();
  assert.equal(ownJson.data.items.length, 1);
  assert.equal(ownJson.data.orderStatus, 'SHIPPING');

  // Customer tries to view another user's order -> 403 Forbidden
  const forbiddenDetail = await fetch(`${baseUrl}/NT10000011`, { headers: { Authorization: `Bearer ${user2Token}` } });
  assert.equal(forbiddenDetail.status, 403);

  // Admin can view any order -> 200
  const adminDetail = await fetch(`${baseUrl}/NT10000011`, { headers: { Authorization: `Bearer ${adminToken}` } });
  assert.equal(adminDetail.status, 200);

  // Missing order -> 404
  const notFound = await fetch(`${baseUrl}/NT99999999`, { headers: { Authorization: `Bearer ${user2Token}` } });
  assert.equal(notFound.status, 404);
});

test('HTTP integration: /api/v1/warranties/lookup validates format, maps expired status, and reports 404', async (t) => {
  const origQuery = pool.query;
  t.after(() => {
    pool.query = origQuery;
  });

  pool.query = async (_sql, params = []) => {
    if (params[0] === 'SN-ASUS9981') {
      return [
        [
          {
            id: 1,
            serial_number: 'SN-ASUS9981',
            customer_phone: '0987654321',
            start_date: '2024-01-01',
            end_date: '2025-01-01',
            status: 'ACTIVE',
            is_expired_by_date: 1,
            note: 'Het han theo ngay',
            product_name: 'Asus TUF Gaming A15',
            brand: 'Asus',
            cpu: 'Ryzen 5',
            ram: '16GB',
            ssd: '512GB',
          },
        ],
      ];
    }
    return [[]];
  };

  const app = express();
  app.use(express.json());
  app.use('/api/v1/warranties', warrantiesRoutes);
  app.use(errorHandler);

  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  t.after(() => server.close());

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/warranties`;

  // Empty or invalid format -> 422
  const emptyRes = await fetch(`${baseUrl}/lookup?q=`);
  assert.equal(emptyRes.status, 422);

  const badFormatRes = await fetch(`${baseUrl}/lookup?q=!!bad!!`);
  assert.equal(badFormatRes.status, 422);

  // Not found -> 404
  const notFoundRes = await fetch(`${baseUrl}/lookup?q=SN-UNKNOWN01`);
  assert.equal(notFoundRes.status, 404);

  // Valid lookup computes effective EXPIRED status
  const okRes = await fetch(`${baseUrl}/lookup?q=sn-asus9981`);
  assert.equal(okRes.status, 200);
  const okJson = await okRes.json();
  assert.equal(okJson.data[0].serial_number, 'SN-ASUS9981');
  assert.equal(okJson.data[0].status, 'EXPIRED');
  assert.equal(okJson.data[0].variant_spec, 'Ryzen 5 / 16GB / 512GB');
});
