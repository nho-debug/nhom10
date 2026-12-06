const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

const env = require('../src/config/env');
const pool = require('../src/config/db');
const redisConfig = require('../src/config/redis');
const errorHandler = require('../src/middlewares/errorHandler');
const cartRoutes = require('../src/modules/cart/cart.routes');
const couponsService = require('../src/modules/coupons/coupons.service');
const couponsRoutes = require('../src/modules/coupons/coupons.routes');
const ordersService = require('../src/modules/orders/orders.service');
const ordersRoutes = require('../src/modules/orders/orders.routes');
const paymentsRoutes = require('../src/modules/payments/payments.routes');

test('couponsService.evaluateCoupon validates active, date window, usage count, min amount, and calculates discount', () => {
  const activeFixed = {
    id: 1,
    code: 'LAPTOPHAUI',
    description: 'Giam 500k',
    discount_type: 'FIXED',
    discount_value: 500000,
    min_order_amount: 10000000,
    max_discount_amount: null,
    quantity: 50,
    used_count: 1,
    status: 1,
    not_started: 0,
    is_expired: 0,
  };
  const fixedEval = couponsService.evaluateCoupon(activeFixed, 18990000);
  assert.equal(fixedEval.discountAmount, 500000);
  assert.equal(fixedEval.totalAmount, 18490000);

  const percentWithCap = {
    ...activeFixed,
    id: 2,
    code: 'SALE10',
    discount_type: 'PERCENT',
    discount_value: 10,
    max_discount_amount: 1000000,
  };
  const pctEval = couponsService.evaluateCoupon(percentWithCap, 25000000);
  assert.equal(pctEval.discountAmount, 1000000);
  assert.equal(pctEval.totalAmount, 24000000);

  assert.throws(() => couponsService.evaluateCoupon(null, 15000000), (e) => e.status === 404);
  assert.throws(() => couponsService.evaluateCoupon({ ...activeFixed, status: 0 }, 15000000), (e) => e.status === 400);
  assert.throws(() => couponsService.evaluateCoupon({ ...activeFixed, is_expired: 1 }, 15000000), (e) => e.status === 400);
  assert.throws(() => couponsService.evaluateCoupon({ ...activeFixed, used_count: 50 }, 15000000), (e) => e.status === 400);
  assert.throws(() => couponsService.evaluateCoupon(activeFixed, 5000000), (e) => e.status === 400);
});

test('HTTP integration: /api/v1/cart checks stock without deducting stock and recalculates subtotal', async (t) => {
  const origQuery = pool.query;
  t.after(() => {
    pool.query = origQuery;
  });

  let variantStock = 3;
  const cartRows = [];

  pool.query = async (sql, params = []) => {
    if (sql.includes('FROM product_variants pv') && sql.includes('WHERE pv.id = ?')) {
      return [
        [
          {
            id: 1,
            product_id: 1,
            product_name: 'Asus TUF Gaming A15',
            product_status: 1,
            status: 1,
            price: 18990000,
            stock_quantity: variantStock,
          },
        ],
      ];
    }
    if (sql.includes('SELECT id, quantity FROM carts')) {
      const found = cartRows.find((r) => r.user_id === params[0] && r.variant_id === params[1]);
      return [found ? [found] : []];
    }
    if (sql.includes('INSERT INTO carts')) {
      cartRows.push({
        cart_id: cartRows.length + 1,
        user_id: params[0],
        productId: params[1],
        variant_id: params[2],
        variantId: params[2],
        quantity: params[3],
        productName: 'Asus TUF Gaming A15',
        brand: 'Asus',
        thumbnailUrl: null,
        productStatus: 1,
        cpu: 'Ryzen 5',
        ram: '16GB',
        ssd: '512GB',
        gpu: 'RTX 3050',
        color: 'Black',
        unitPrice: 18990000,
        maxStock: variantStock,
        variantStatus: 1,
      });
      return [{ insertId: cartRows.length }];
    }
    if (sql.includes('UPDATE carts SET quantity')) {
      const target = cartRows.find((r) => r.id === params[1] || (r.user_id === params[1] && r.variant_id === params[2]));
      if (target) target.quantity = params[0];
      return [{ affectedRows: target ? 1 : 0 }];
    }
    if (sql.includes('DELETE FROM carts')) {
      const idx = cartRows.findIndex((r) => r.user_id === params[0] && r.variant_id === params[1]);
      if (idx >= 0) cartRows.splice(idx, 1);
      return [{ affectedRows: idx >= 0 ? 1 : 0 }];
    }
    if (sql.includes('FROM carts c')) {
      return [cartRows.filter((r) => r.user_id === params[0])];
    }
    return [[]];
  };

  const app = express();
  app.use(express.json());
  app.use('/api/v1/cart', cartRoutes);
  app.use(errorHandler);

  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  t.after(() => server.close());

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/cart`;
  const token = jwt.sign({ id: 2, role: 'CUSTOMER', email: 'c@namthanh.vn' }, env.jwt.secret);

  // Add 2 units -> succeeds, subtotal = 37,980,000, stock untouched
  const addRes = await fetch(`${baseUrl}/items`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ variantId: 1, quantity: 2 }),
  });
  assert.equal(addRes.status, 201);
  const addJson = await addRes.json();
  assert.equal(addJson.data.subtotal, 37980000);
  assert.equal(addJson.data.totalItems, 2);
  assert.equal(variantStock, 3);

  // Update quantity to 5 (> stock 3) -> 409 conflict
  const overStockRes = await fetch(`${baseUrl}/items/1`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
    body: JSON.stringify({ quantity: 5 }),
  });
  assert.equal(overStockRes.status, 409);

  // Remove item -> subtotal = 0
  const delRes = await fetch(`${baseUrl}/items/1`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  assert.equal(delRes.status, 200);
  const delJson = await delRes.json();
  assert.equal(delJson.data.subtotal, 0);
});

test('ordersService.createOrder runs inside MySQL Transaction, recalculates totals, deducts stock, and rolls back on error', async (t) => {
  const origGetConnection = pool.getConnection;
  const origDelPrefix = redisConfig.delCacheByPrefix;
  t.after(() => {
    pool.getConnection = origGetConnection;
    redisConfig.delCacheByPrefix = origDelPrefix;
  });

  redisConfig.delCacheByPrefix = async () => {};

  let stockV1 = 5;
  let couponUsed = 0;
  let committed = false;
  let rolledBack = false;
  let released = false;
  let insertedOrderParams = null;
  let insertedDetailParams = null;

  const mockConn = {
    async beginTransaction() {
      committed = false;
      rolledBack = false;
      released = false;
    },
    async query(sql, params = []) {
      if (sql.includes('FROM product_variants pv')) {
        return [
          [
            {
              id: 1,
              product_id: 1,
              product_name: 'Asus TUF Gaming A15',
              product_status: 1,
              status: 1,
              cpu: 'Ryzen 5',
              ram: '16GB',
              ssd: '512GB',
              gpu: 'RTX 3050',
              price: 18990000,
              stock_quantity: stockV1,
            },
          ],
        ];
      }
      if (sql.includes('UPDATE product_variants SET stock_quantity')) {
        stockV1 -= params[0];
        return [{ affectedRows: 1 }];
      }
      if (sql.includes('FROM coupons')) {
        return [
          [
            {
              id: 1,
              code: 'LAPTOPHAUI',
              description: 'Giam 500k',
              discount_type: 'FIXED',
              discount_value: 500000,
              min_order_amount: 10000000,
              max_discount_amount: null,
              quantity: 50,
              used_count: couponUsed,
              status: 1,
              not_started: 0,
              is_expired: 0,
            },
          ],
        ];
      }
      if (sql.includes('UPDATE coupons SET used_count')) {
        couponUsed += 1;
        return [{ affectedRows: 1 }];
      }
      if (sql.includes('INSERT INTO orders')) {
        insertedOrderParams = params;
        return [{ insertId: 101 }];
      }
      if (sql.includes('INSERT INTO order_details')) {
        insertedDetailParams = params;
        return [{ insertId: 201 }];
      }
      return [{ affectedRows: 1 }];
    },
    async commit() {
      committed = true;
    },
    async rollback() {
      rolledBack = true;
    },
    release() {
      released = true;
    },
  };

  pool.getConnection = async () => mockConn;

  // Happy path: client passes fake/omitted price; server computes 18,990,000 * 2 - 500,000 = 37,480,000
  const created = await ordersService.createOrder(2, {
    recipientName: 'Nguyen Van A',
    recipientPhone: '0987654321',
    shippingAddress: '299 Cau Giay, Ha Noi',
    paymentMethod: 'VIETQR',
    couponCode: 'laptophaui',
    items: [{ variantId: 1, quantity: 2 }],
  });

  assert.equal(committed, true);
  assert.equal(rolledBack, false);
  assert.equal(released, true);
  assert.equal(created.subtotalAmount, 37980000);
  assert.equal(created.discountAmount, 500000);
  assert.equal(created.totalAmount, 37480000);
  assert.equal(created.paymentMethod, 'VIETQR');
  assert.equal(created.paymentStatus, 'UNPAID');
  assert.equal(stockV1, 3);
  assert.equal(couponUsed, 1);
  assert.equal(insertedOrderParams[1], 2); // user_id = 2
  assert.equal(insertedDetailParams[6], 18990000); // unit_price snapshot

  // Negative path: quantity 10 > remaining stock 3 -> triggers ROLLBACK
  await assert.rejects(
    () =>
      ordersService.createOrder(2, {
        recipientName: 'Nguyen Van A',
        recipientPhone: '0987654321',
        shippingAddress: '299 Cau Giay, Ha Noi',
        paymentMethod: 'COD',
        items: [{ variantId: 1, quantity: 10 }],
      }),
    (err) => err.status === 409
  );
  assert.equal(rolledBack, true);
  assert.equal(committed, false);
  assert.equal(released, true);
});

test('HTTP integration: /api/v1/payments generates dynamic VietQR and enforces idempotent confirmation', async (t) => {
  const origQuery = pool.query;
  const origGetConnection = pool.getConnection;
  t.after(() => {
    pool.query = origQuery;
    pool.getConnection = origGetConnection;
  });

  const orderRecord = {
    id: 55,
    order_code: 'NT12345678',
    total_amount: 18490000,
    payment_method: 'VIETQR',
    payment_status: 'UNPAID',
    order_status: 'PENDING',
  };
  const confirmedRefs = new Set();

  pool.query = async (sql, params) => {
    if (sql.includes('FROM orders WHERE order_code')) {
      return [params[0] === orderRecord.order_code ? [orderRecord] : []];
    }
    if (sql.includes('INSERT INTO payment_transactions')) {
      return [{ insertId: 1 }];
    }
    if (sql.includes('FROM payment_transactions')) {
      return [[]];
    }
    return [[]];
  };

  pool.getConnection = async () => ({
    async beginTransaction() {},
    async query(sql, params) {
      if (sql.includes('SELECT id FROM payment_transactions WHERE transaction_ref')) {
        return [confirmedRefs.has(params[0]) ? [{ id: 1 }] : []];
      }
      if (sql.includes('FROM orders WHERE order_code = ? FOR UPDATE')) {
        return [params[0] === orderRecord.order_code ? [orderRecord] : []];
      }
      if (sql.includes('UPDATE orders SET payment_status = "PAID"')) {
        orderRecord.payment_status = 'PAID';
        return [{ affectedRows: 1 }];
      }
      if (sql.includes('INSERT INTO payment_transactions')) {
        confirmedRefs.add(params[1]);
        return [{ insertId: 2 }];
      }
      return [[]];
    },
    async commit() {},
    async rollback() {},
    release() {},
  });

  const app = express();
  app.use(express.json());
  app.use('/api/v1/payments', paymentsRoutes);
  app.use('/api/v1/coupons', couponsRoutes);
  app.use('/api/v1/orders', ordersRoutes);
  app.use(errorHandler);

  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  t.after(() => server.close());

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/payments`;
  const adminToken = jwt.sign({ id: 1, role: 'ADMIN', email: 'admin@namthanh.vn' }, env.jwt.secret);

  // 1. Generate VietQR with exact amount + order code
  const qrRes = await fetch(`${baseUrl}/vietqr/NT12345678`, { method: 'POST' });
  assert.equal(qrRes.status, 200);
  const qrJson = await qrRes.json();
  assert.equal(qrJson.data.amount, 18490000);
  assert.equal(qrJson.data.transferContent, 'THANH TOAN NT12345678');
  assert.ok(qrJson.data.qrImageUrl.includes('amount=18490000'));

  // 2. Confirm with mismatched amount -> 422
  const badAmtRes = await fetch(`${baseUrl}/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ orderCode: 'NT12345678', transactionRef: 'FT999', amount: 1000 }),
  });
  assert.equal(badAmtRes.status, 422);

  // 3. Valid confirm -> 200 PAID
  const okConfirm = await fetch(`${baseUrl}/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ orderCode: 'NT12345678', transactionRef: 'FT999', amount: 18490000 }),
  });
  assert.equal(okConfirm.status, 200);
  const okConfirmJson = await okConfirm.json();
  assert.equal(okConfirmJson.data.paymentStatus, 'PAID');

  // 4. Duplicate transactionRef rejected -> 409 idempotency check
  const dupConfirm = await fetch(`${baseUrl}/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ orderCode: 'NT12345678', transactionRef: 'FT999' }),
  });
  assert.equal(dupConfirm.status, 409);
});
