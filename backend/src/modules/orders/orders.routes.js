const express = require('express');
const pool = require('../../config/db');
const { delCacheByPrefix } = require('../../config/redis');
const { authMiddleware, adminMiddleware, optionalAuthMiddleware } = require('../../middlewares/authMiddleware');
const { sendSuccess, sendError } = require('../../utils/response');
const ordersService = require('./orders.service');

const router = express.Router();

function attachOrderSerials(items, warranties) {
  return items.map((item) => ({
    ...item,
    serialNumbers: warranties
      .filter((warranty) => Number(warranty.product_id) === Number(item.product_id)
        && (warranty.variant_id == null ? item.variant_id == null : Number(warranty.variant_id) === Number(item.variant_id)))
      .map((warranty) => warranty.serial_number),
  }));
}

const ALLOWED_TRANSITIONS = {
  PENDING: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PACKING', 'CANCELLED'],
  PACKING: ['SHIPPING', 'CANCELLED'],
  SHIPPING: ['COMPLETED'],
  COMPLETED: [],
  CANCELLED: [],
};

async function applyCustomerOrderAction(req, res, action) {
  const orderId = Number(req.params.id);
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return sendError(res, { status: 400, message: 'Mã đơn hàng không hợp lệ.' });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const [orders] = await conn.query(
      'SELECT * FROM orders WHERE id = ? AND user_id = ? FOR UPDATE',
      [orderId, req.user.id]
    );
    if (!orders.length) {
      await conn.rollback();
      return sendError(res, { status: 404, message: 'Không tìm thấy đơn hàng của bạn.' });
    }

    const order = orders[0];
    if (action === 'CANCEL') {
      if (!['PENDING', 'CONFIRMED', 'PACKING'].includes(order.order_status)) {
        await conn.rollback();
        return sendError(res, { status: 409, message: 'Đơn hàng không còn ở trạng thái được phép hủy.' });
      }
      if (order.payment_status === 'PAID') {
        await conn.rollback();
        return sendError(res, { status: 409, message: 'Đơn hàng đã thanh toán. Vui lòng liên hệ cửa hàng để được hỗ trợ hủy và hoàn tiền.' });
      }

      const [details] = await conn.query(
        'SELECT variant_id, quantity FROM order_details WHERE order_id = ? FOR UPDATE',
        [orderId]
      );
      for (const item of details) {
        const [result] = await conn.query(
          'UPDATE product_variants SET stock_quantity = stock_quantity + ? WHERE id = ?',
          [item.quantity, item.variant_id]
        );
        if (result.affectedRows !== 1) {
          throw new Error(`Không thể hoàn tồn kho cho biến thể ${item.variant_id}.`);
        }
      }

      await conn.query(
        'UPDATE orders SET order_status = ?, cancel_reason = ? WHERE id = ? AND user_id = ?',
        ['CANCELLED', 'Khách hàng yêu cầu hủy đơn hàng', orderId, req.user.id]
      );
      await conn.commit();
      await delCacheByPrefix('products:');
      return sendSuccess(res, {
        message: 'Đã hủy đơn hàng và hoàn lại tồn kho.',
        data: { id: orderId, orderCode: order.order_code, orderStatus: 'CANCELLED', paymentStatus: order.payment_status },
      });
    }

    if (order.order_status !== 'SHIPPING') {
      await conn.rollback();
      return sendError(res, { status: 409, message: 'Chỉ có thể xác nhận đã nhận hàng khi đơn đang giao.' });
    }

    const paymentStatus = order.payment_method === 'COD' ? 'PAID' : order.payment_status;
    await conn.query(
      'UPDATE orders SET order_status = ?, payment_status = ? WHERE id = ? AND user_id = ? AND order_status = ?',
      ['COMPLETED', paymentStatus, orderId, req.user.id, 'SHIPPING']
    );
    await conn.commit();
    return sendSuccess(res, {
      message: paymentStatus === 'PAID' && order.payment_method === 'COD'
        ? 'Đã xác nhận nhận hàng và thanh toán COD.'
        : 'Đã xác nhận nhận hàng thành công.',
      data: { id: orderId, orderCode: order.order_code, orderStatus: 'COMPLETED', paymentStatus },
    });
  } catch (err) {
    try { await conn.rollback(); } catch { /* Ignore rollback errors */ }
    throw err;
  } finally {
    conn.release();
  }
}

router.post('/', optionalAuthMiddleware, async (req, res, next) => {
  try {
    const order = await ordersService.createOrder(req.user ? req.user.id : null, req.body);
    return sendSuccess(res, {
      status: 201,
      message: 'Đặt hàng thành công',
      data: order,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/my', authMiddleware, async (req, res, next) => {
  try {
    const statusFilter = req.query.status ? String(req.query.status).trim().toUpperCase() : null;
    const codeFilter = req.query.orderCode ? String(req.query.orderCode).trim().toUpperCase() : null;

    const where = ['o.user_id = ?'];
    const params = [req.user.id];

    if (statusFilter) {
      where.push('o.order_status = ?');
      params.push(statusFilter);
    }
    if (codeFilter) {
      where.push('UPPER(o.order_code) LIKE ?');
      params.push(`%${codeFilter}%`);
    }

    const [rows] = await pool.query(
      `SELECT o.id, o.order_code, o.recipient_name, o.recipient_phone, o.shipping_address,
              o.subtotal_amount, o.discount_amount, o.total_amount,
              o.payment_method, o.payment_status, o.order_status, o.cancel_reason, o.created_at,
              COUNT(od.id) AS item_count,
              GROUP_CONCAT(CONCAT(od.product_name_snapshot, ' (x', od.quantity, ')') ORDER BY od.id ASC SEPARATOR ', ') AS items_summary
       FROM orders o
       LEFT JOIN order_details od ON od.order_id = o.id
       WHERE ${where.join(' AND ')}
       GROUP BY o.id
       ORDER BY o.id DESC`,
      params
    );
    return sendSuccess(res, {
      message: 'Lấy danh sách đơn hàng của bạn thành công',
      data: rows,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/:identifier', authMiddleware, async (req, res, next) => {
  try {
    const raw = String(req.params.identifier || '').trim();
    if (!raw) {
      return sendError(res, { status: 400, message: 'Mã đơn hàng không hợp lệ' });
    }

    const isNumericId = /^\d+$/.test(raw);
    const [orders] = await pool.query(
      isNumericId
        ? 'SELECT * FROM orders WHERE id = ? LIMIT 1'
        : 'SELECT * FROM orders WHERE UPPER(order_code) = ? LIMIT 1',
      [isNumericId ? Number(raw) : raw.toUpperCase()]
    );

    if (orders.length === 0) {
      return sendError(res, { status: 404, message: 'Không tìm thấy đơn hàng' });
    }

    const order = orders[0];
    let isAdmin = false;
    if (req.user.role === 'ADMIN') {
      const [adminRows] = await pool.query('SELECT role, is_active FROM users WHERE id = ? LIMIT 1', [Number(req.user.id)]);
      isAdmin = Boolean(adminRows.length && adminRows[0].role === 'ADMIN' && Number(adminRows[0].is_active) === 1);
    }
    const isOwner = order.user_id !== null && Number(order.user_id) === Number(req.user.id);
    if (!isAdmin && !isOwner) {
      return sendError(res, { status: 403, message: 'Bạn không có quyền truy cập đơn hàng này' });
    }

    const [items] = await pool.query(
      `SELECT id, product_id, variant_id, product_name_snapshot, variant_spec_snapshot,
              quantity, unit_price, line_total
       FROM order_details
       WHERE order_id = ?
       ORDER BY id ASC`,
      [order.id]
    );

    const [[txRows], [warrantyRows]] = await Promise.all([
      pool.query(
        `SELECT transaction_ref, transfer_content, amount, status, verified_at, created_at
         FROM payment_transactions WHERE order_id = ? ORDER BY id DESC LIMIT 1`,
        [order.id]
      ),
      pool.query('SELECT serial_number, product_id, variant_id FROM warranties WHERE order_id = ? ORDER BY id ASC', [order.id]),
    ]);

    return sendSuccess(res, {
      message: 'Lấy chi tiết đơn hàng thành công',
      data: {
        id: order.id,
        orderCode: order.order_code,
        userId: order.user_id,
        recipientName: order.recipient_name,
        recipientPhone: order.recipient_phone,
        recipientEmail: order.recipient_email,
        shippingAddress: order.shipping_address,
        note: order.note,
        subtotalAmount: Number(order.subtotal_amount),
        discountAmount: Number(order.discount_amount),
        totalAmount: Number(order.total_amount),
        paymentMethod: order.payment_method,
        paymentStatus: order.payment_status,
        orderStatus: order.order_status,
        cancelReason: order.cancel_reason,
        createdAt: order.created_at,
        items: attachOrderSerials(items, warrantyRows),
        latestPaymentTx: txRows[0] || null,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/admin/:identifier', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const raw = String(req.params.identifier || '').trim();
    if (!raw) return sendError(res, { status: 400, message: 'Mã đơn hàng không hợp lệ.' });
    const isNumericId = /^\d+$/.test(raw);
    const [orders] = await pool.query(isNumericId ? 'SELECT * FROM orders WHERE id = ? LIMIT 1' : 'SELECT * FROM orders WHERE UPPER(order_code) = ? LIMIT 1', [isNumericId ? Number(raw) : raw.toUpperCase()]);
    if (!orders.length) return sendError(res, { status: 404, message: 'Không tìm thấy đơn hàng.' });
    const order = orders[0];
    const [[items], [transactions], [warrantyRows]] = await Promise.all([
      pool.query(`SELECT id, product_id, variant_id, product_name_snapshot, variant_spec_snapshot, quantity, unit_price, line_total FROM order_details WHERE order_id = ? ORDER BY id ASC`, [order.id]),
      pool.query(`SELECT transaction_ref, transfer_content, amount, status, verified_at, created_at FROM payment_transactions WHERE order_id = ? ORDER BY id DESC LIMIT 1`, [order.id]),
      pool.query('SELECT serial_number, product_id, variant_id FROM warranties WHERE order_id = ? ORDER BY id ASC', [order.id]),
    ]);
    return sendSuccess(res, { data: {
      id: order.id, orderCode: order.order_code, userId: order.user_id, recipientName: order.recipient_name,
      recipientPhone: order.recipient_phone, recipientEmail: order.recipient_email, shippingAddress: order.shipping_address,
      note: order.note, subtotalAmount: Number(order.subtotal_amount), discountAmount: Number(order.discount_amount),
      totalAmount: Number(order.total_amount), paymentMethod: order.payment_method, paymentStatus: order.payment_status,
      orderStatus: order.order_status, cancelReason: order.cancel_reason, createdAt: order.created_at,
      items: attachOrderSerials(items, warrantyRows), latestPaymentTx: transactions[0] || null,
    } });
  } catch (err) { return next(err); }
});

router.get('/', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT id, order_code, recipient_name, recipient_phone, shipping_address,
              total_amount, payment_method, payment_status, order_status, created_at
       FROM orders ORDER BY id DESC`
    );
    return sendSuccess(res, { data: rows });
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/cancel', authMiddleware, async (req, res, next) => {
  try {
    return await applyCustomerOrderAction(req, res, 'CANCEL');
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/received', authMiddleware, async (req, res, next) => {
  try {
    return await applyCustomerOrderAction(req, res, 'RECEIVED');
  } catch (err) {
    return next(err);
  }
});

router.patch('/:id/status', authMiddleware, adminMiddleware, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const orderId = Number(req.params.id);
    const { status: nextStatus, cancelReason = null } = req.body || {};
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return sendError(res, { status: 400, message: 'Mã đơn hàng không hợp lệ.' });
    }
    if (typeof nextStatus !== 'string' || !Object.prototype.hasOwnProperty.call(ALLOWED_TRANSITIONS, nextStatus)) {
      return sendError(res, { status: 422, message: 'Trạng thái đơn hàng không hợp lệ.' });
    }
    if (cancelReason != null && (typeof cancelReason !== 'string' || cancelReason.trim().length > 255)) {
      return sendError(res, { status: 422, message: 'Lý do hủy tối đa 255 ký tự.' });
    }

    await conn.beginTransaction();

    const [orders] = await conn.query('SELECT * FROM orders WHERE id = ? FOR UPDATE', [orderId]);
    if (orders.length === 0) {
      await conn.rollback();
      return sendError(res, { status: 404, message: 'Không tìm thấy đơn hàng' });
    }

    const currentOrder = orders[0];
    const allowed = ALLOWED_TRANSITIONS[currentOrder.order_status] || [];
    if (!allowed.includes(nextStatus)) {
      await conn.rollback();
      return sendError(res, {
        status: 409,
        message: `Không thể chuyển trạng thái từ "${currentOrder.order_status}" sang "${nextStatus}"`,
      });
    }

    if (nextStatus === 'SHIPPING') {
      const [[orderItems], [warrantyRows]] = await Promise.all([
        conn.query(
          'SELECT product_id, variant_id, quantity FROM order_details WHERE order_id = ? ORDER BY id ASC',
          [orderId]
        ),
        conn.query(
          "SELECT product_id, variant_id FROM warranties WHERE order_id = ? AND status <> 'VOID' FOR UPDATE",
          [orderId]
        ),
      ]);

      const assignedCounts = new Map();
      for (const w of warrantyRows) {
        const key = `${w.product_id}:${w.variant_id ?? ''}`;
        assignedCounts.set(key, (assignedCounts.get(key) || 0) + 1);
      }

      let totalRequired = 0;
      let totalAssigned = 0;
      for (const item of orderItems) {
        const qty = Math.max(0, Number(item.quantity || 0));
        const key = `${item.product_id}:${item.variant_id ?? ''}`;
        const assignedForItem = Math.min(qty, assignedCounts.get(key) || 0);
        totalRequired += qty;
        totalAssigned += assignedForItem;
      }

      if (totalRequired === 0 || totalAssigned < totalRequired) {
        await conn.rollback();
        const missing = Math.max(0, totalRequired - totalAssigned);
        return sendError(res, {
          status: 422,
          message: `Đơn hàng còn thiếu ${missing} mã Serial/IMEI (${totalAssigned}/${totalRequired} máy đã gắn Serial). Vui lòng nhập đủ mã Serial trước khi chuyển sang Giao hàng.`,
        });
      }
    }

    if (nextStatus === 'CANCELLED') {
      const [details] = await conn.query('SELECT variant_id, quantity FROM order_details WHERE order_id = ?', [orderId]);
      for (const d of details) {
        await conn.query(
          'UPDATE product_variants SET stock_quantity = stock_quantity + ? WHERE id = ?',
          [d.quantity, d.variant_id]
        );
      }
    }

    await conn.query(
      'UPDATE orders SET order_status = ?, cancel_reason = ? WHERE id = ?',
      [nextStatus, nextStatus === 'CANCELLED' ? (String(cancelReason || '').trim() || null) : null, orderId]
    );

    await conn.commit();
    await delCacheByPrefix('products:');

    return sendSuccess(res, {
      message: 'Cập nhật trạng thái đơn hàng thành công',
      data: { id: orderId, orderStatus: nextStatus },
    });
  } catch (err) {
    await conn.rollback();
    return next(err);
  } finally {
    conn.release();
  }
});

module.exports = router;
