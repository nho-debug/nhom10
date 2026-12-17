const pool = require('../../config/db');
const { delCacheByPrefix } = require('../../config/redis');
const couponsService = require('../coupons/coupons.service');
const promotionsService = require('../promotions/promotions.service');

const PHONE_REGEX = /^(0|\+84)[0-9]{9,10}$/;

function createHttpError(status, message, errors = []) {
  const err = new Error(message);
  err.status = status;
  err.errors = errors;
  return err;
}

function normalizePhone(raw) {
  return String(raw ?? '')
    .trim()
    .replace(/[\s.-]+/g, '');
}

/**
 * Validate checkout payload and aggregate duplicate variant items.
 * @param {object} body
 */
function validateAndNormalizeOrderInput(body = {}) {
  const errors = [];
  const recipientName = String(body.recipientName ?? '').trim();
  const recipientPhone = normalizePhone(body.recipientPhone);
  const recipientEmail = body.recipientEmail ? String(body.recipientEmail).trim().toLowerCase() : null;
  const shippingAddress = String(body.shippingAddress ?? '').trim();
  const note = body.note ? String(body.note).trim() : null;
  const paymentMethod = String(body.paymentMethod || 'COD').trim().toUpperCase();
  const couponCode = body.couponCode ? String(body.couponCode).trim().toUpperCase() : null;
  const rawItems = Array.isArray(body.items) ? body.items : [];

  if (!recipientName) {
    errors.push({ field: 'recipientName', message: 'Họ tên người nhận không được để trống' });
  }
  if (!recipientPhone || !PHONE_REGEX.test(recipientPhone)) {
    errors.push({ field: 'recipientPhone', message: 'Số điện thoại người nhận không hợp lệ' });
  }
  if (!shippingAddress) {
    errors.push({ field: 'shippingAddress', message: 'Địa chỉ nhận hàng không được để trống' });
  }
  if (!['COD', 'VIETQR'].includes(paymentMethod)) {
    errors.push({ field: 'paymentMethod', message: 'Phương thức thanh toán phải là COD hoặc VIETQR' });
  }
  if (rawItems.length === 0) {
    errors.push({ field: 'items', message: 'Giỏ hàng đang trống, không thể tạo đơn hàng' });
  }

  const aggregated = new Map();
  for (const item of rawItems) {
    const variantId = Number(item?.variantId);
    const quantity = Number(item?.quantity);
    if (!Number.isInteger(variantId) || variantId <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
      errors.push({ field: 'items', message: 'Thông tin sản phẩm hoặc số lượng không hợp lệ' });
      break;
    }
    aggregated.set(variantId, (aggregated.get(variantId) || 0) + quantity);
  }

  if (errors.length > 0) {
    const status = errors.some((e) => e.field === 'items' && rawItems.length === 0) ? 400 : 422;
    throw createHttpError(status, errors[0].message, errors);
  }

  // Sort by variantId to avoid lock-order deadlocks in FOR UPDATE
  const items = [...aggregated.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([variantId, quantity]) => ({ variantId, quantity }));

  return {
    recipientName,
    recipientPhone,
    recipientEmail,
    shippingAddress,
    note,
    paymentMethod,
    couponCode,
    items,
  };
}

/**
 * Create an order inside a single MySQL Transaction.
 * Recalculates prices/discounts on server, locks & deducts stock, updates coupon usage,
 * saves order + order_details snapshots, and clears user's ordered cart items.
 * Rolls back completely on any failure.
 */
async function createOrder(userId, body) {
  const input = validateAndNormalizeOrderInput(body);
  const conn = await pool.getConnection();

  try {
    await conn.beginTransaction();

    const promoState = await promotionsService.getPromotionState();
    let subtotal = 0;
    const normalizedItems = [];

    for (const item of input.items) {
      const [variantRows] = await conn.query(
        `SELECT pv.*, p.name AS product_name, p.status AS product_status
         FROM product_variants pv
         JOIN products p ON p.id = pv.product_id
         WHERE pv.id = ?
         FOR UPDATE`,
        [item.variantId]
      );

      if (variantRows.length === 0) {
        throw createHttpError(404, 'Không tìm thấy phiên bản sản phẩm trong giỏ hàng');
      }

      const v = variantRows[0];
      if (Number(v.status) !== 1 || Number(v.product_status) !== 1) {
        throw createHttpError(400, `Sản phẩm "${v.product_name}" hoặc phiên bản đã ngừng kinh doanh`);
      }
      if (Number(v.stock_quantity) < item.quantity) {
        throw createHttpError(
          409,
          `Sản phẩm "${v.product_name}" không đủ tồn kho (còn ${v.stock_quantity} máy)`
        );
      }

      const unitPrice = await promotionsService.getVariantFinalPrice(
        conn,
        v.product_id,
        v.id,
        v.price,
        promoState
      );
      const lineTotal = unitPrice * item.quantity;
      subtotal += lineTotal;

      normalizedItems.push({
        productId: v.product_id,
        variantId: v.id,
        productName: v.product_name,
        specText: `${v.cpu} / ${v.ram} / ${v.ssd}${v.gpu ? ` / ${v.gpu}` : ''}`,
        quantity: item.quantity,
        unitPrice,
        lineTotal,
      });

      await conn.query(
        'UPDATE product_variants SET stock_quantity = stock_quantity - ? WHERE id = ?',
        [item.quantity, v.id]
      );
    }

    let discountAmount = 0;
    let couponId = null;

    if (input.couponCode) {
      const coupon = await couponsService.findCouponByCode(conn, input.couponCode, true);
      const evaluation = couponsService.evaluateCoupon(coupon, subtotal);
      couponId = evaluation.couponId;
      discountAmount = evaluation.discountAmount;

      await conn.query('UPDATE coupons SET used_count = used_count + 1 WHERE id = ?', [couponId]);
    }

    const totalAmount = Math.max(0, subtotal - discountAmount);
    const randomSuffix = String(Math.floor(10 + Math.random() * 90));
    const orderCode = `NT${Date.now().toString().slice(-8)}${randomSuffix}`;

    const [orderRes] = await conn.query(
      `INSERT INTO orders
       (order_code, user_id, coupon_id, recipient_name, recipient_phone, recipient_email, shipping_address, note,
        subtotal_amount, discount_amount, total_amount, payment_method, payment_status, order_status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'UNPAID', 'PENDING')`,
      [
        orderCode,
        userId || null,
        couponId,
        input.recipientName,
        input.recipientPhone,
        input.recipientEmail,
        input.shippingAddress,
        input.note,
        subtotal,
        discountAmount,
        totalAmount,
        input.paymentMethod,
      ]
    );

    const orderId = orderRes.insertId;
    for (const it of normalizedItems) {
      await conn.query(
        `INSERT INTO order_details
         (order_id, product_id, variant_id, product_name_snapshot, variant_spec_snapshot, quantity, unit_price, line_total)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [orderId, it.productId, it.variantId, it.productName, it.specText, it.quantity, it.unitPrice, it.lineTotal]
      );
    }

    if (userId) {
      const orderedVariantIds = normalizedItems.map((i) => i.variantId);
      const placeholders = orderedVariantIds.map(() => '?').join(', ');
      await conn.query(
        `DELETE FROM carts WHERE user_id = ? AND variant_id IN (${placeholders})`,
        [userId, ...orderedVariantIds]
      );
    }

    await conn.commit();

    await Promise.all([delCacheByPrefix('products:'), delCacheByPrefix('filters:')]);

    return {
      id: orderId,
      orderCode,
      subtotalAmount: subtotal,
      discountAmount,
      totalAmount,
      paymentMethod: input.paymentMethod,
      paymentStatus: 'UNPAID',
      orderStatus: 'PENDING',
    };
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      // Ignore rollback errors so original failure surfaces
    }
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  createOrder,
  validateAndNormalizeOrderInput,
};
