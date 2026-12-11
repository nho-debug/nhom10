const express = require('express');
const pool = require('../../config/db');
const env = require('../../config/env');
const { authMiddleware, adminMiddleware } = require('../../middlewares/authMiddleware');
const { sendSuccess, sendError } = require('../../utils/response');

const router = express.Router();

function buildVietQrImageUrl({ bankBin, accountNo, accountName, amount, transferContent }) {
  return (
    `https://img.vietqr.io/image/${bankBin}-${accountNo}-compact2.png` +
    `?amount=${amount}&addInfo=${encodeURIComponent(transferContent)}&accountName=${encodeURIComponent(accountName)}`
  );
}

router.post('/vietqr/:orderCode', async (req, res, next) => {
  try {
    const cleanCode = String(req.params.orderCode || '').trim().toUpperCase();
    if (!cleanCode) {
      return sendError(res, { status: 400, message: 'Mã đơn hàng không hợp lệ' });
    }

    const [orders] = await pool.query('SELECT * FROM orders WHERE order_code = ? LIMIT 1', [cleanCode]);
    if (orders.length === 0) {
      return sendError(res, { status: 404, message: 'Không tìm thấy đơn hàng để tạo mã VietQR' });
    }

    const order = orders[0];
    if (order.order_status === 'CANCELLED') {
      return sendError(res, { status: 409, message: 'Đơn hàng đã hủy, không thể tạo mã thanh toán VietQR' });
    }
    if (order.payment_status === 'PAID') {
      return sendError(res, { status: 409, message: 'Đơn hàng đã được thanh toán hoàn tất' });
    }

    const amount = Math.round(Number(order.total_amount));
    const transferContent = `THANH TOAN ${order.order_code}`;
    const qrUrl = buildVietQrImageUrl({
      bankBin: env.vietqr.bankBin,
      accountNo: env.vietqr.accountNo,
      accountName: env.vietqr.accountName,
      amount,
      transferContent,
    });

    await pool.query(
      `INSERT INTO payment_transactions (order_id, provider, transfer_content, amount, qr_payload, status)
       VALUES (?, 'VIETQR', ?, ?, ?, 'PENDING')`,
      [order.id, transferContent, amount, qrUrl]
    );

    return sendSuccess(res, {
      message: 'Tạo mã VietQR thành công',
      data: {
        orderCode: order.order_code,
        amount,
        transferContent,
        bankBin: env.vietqr.bankBin,
        accountNo: env.vietqr.accountNo,
        accountName: env.vietqr.accountName,
        qrImageUrl: qrUrl,
        paymentStatus: order.payment_status,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/status/:orderCode', async (req, res, next) => {
  try {
    const cleanCode = String(req.params.orderCode || '').trim().toUpperCase();
    const [orders] = await pool.query(
      `SELECT id, order_code, total_amount, payment_method, payment_status, order_status
       FROM orders
       WHERE order_code = ?
       LIMIT 1`,
      [cleanCode]
    );
    if (orders.length === 0) {
      return sendError(res, { status: 404, message: 'Không tìm thấy đơn hàng' });
    }

    const order = orders[0];
    const [txRows] = await pool.query(
      `SELECT transaction_ref, status, verified_at
       FROM payment_transactions
       WHERE order_id = ? AND status = 'SUCCESS'
       ORDER BY id DESC
       LIMIT 1`,
      [order.id]
    );

    return sendSuccess(res, {
      data: {
        orderCode: order.order_code,
        totalAmount: Number(order.total_amount),
        paymentMethod: order.payment_method,
        paymentStatus: order.payment_status,
        orderStatus: order.order_status,
        transactionRef: txRows[0]?.transaction_ref || null,
        verifiedAt: txRows[0]?.verified_at || null,
      },
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/confirm', authMiddleware, adminMiddleware, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const { orderCode, transactionRef, amount, paymentMethod } = req.body;
    const cleanOrderCode = String(orderCode || '').trim().toUpperCase();
    const cleanTxRef = String(transactionRef || '').trim();

    if (!cleanOrderCode || !cleanTxRef) {
      return sendError(res, { status: 422, message: 'Thiếu mã đơn hàng hoặc mã giao dịch đối soát' });
    }

    await conn.beginTransaction();

    const [dupTx] = await conn.query(
      'SELECT id FROM payment_transactions WHERE transaction_ref = ? AND status = "SUCCESS" LIMIT 1',
      [cleanTxRef]
    );
    if (dupTx.length > 0) {
      await conn.rollback();
      return sendError(res, { status: 409, message: 'Mã giao dịch đã được xác nhận trước đó (chống trùng lặp)' });
    }

    const [orders] = await conn.query(
      'SELECT * FROM orders WHERE order_code = ? FOR UPDATE',
      [cleanOrderCode]
    );
    if (orders.length === 0) {
      await conn.rollback();
      return sendError(res, { status: 404, message: 'Không tìm thấy đơn hàng' });
    }

    const order = orders[0];
    const provider = String(paymentMethod || order.payment_method).trim().toUpperCase();
    if (!['COD', 'VIETQR'].includes(provider) || provider !== order.payment_method) {
      await conn.rollback();
      return sendError(res, { status: 422, message: 'Phương thức xác nhận không khớp với đơn hàng.' });
    }
    if (order.order_status === 'CANCELLED') {
      await conn.rollback();
      return sendError(res, { status: 409, message: 'Không thể xác nhận thanh toán cho đơn hàng đã hủy' });
    }
    if (order.payment_status === 'PAID') {
      await conn.rollback();
      return sendError(res, { status: 409, message: 'Đơn hàng đã ở trạng thái Đã thanh toán' });
    }
    if (amount !== undefined && Math.round(Number(amount)) !== Math.round(Number(order.total_amount))) {
      await conn.rollback();
      return sendError(res, {
        status: 422,
        message: 'Số tiền đối soát không khớp với tổng tiền đơn hàng',
      });
    }

    await conn.query('UPDATE orders SET payment_status = "PAID" WHERE id = ?', [order.id]);
    const transferContent = provider === 'VIETQR'
      ? `THANH TOAN ${order.order_code}`
      : `THU TIEN COD ${order.order_code}`;
    await conn.query(
      `INSERT INTO payment_transactions (order_id, provider, transaction_ref, transfer_content, amount, status, verified_at)
       VALUES (?, ?, ?, ?, ?, 'SUCCESS', NOW())`,
      [order.id, provider, cleanTxRef, transferContent, order.total_amount]
    );

    await conn.commit();
    return sendSuccess(res, {
      message: 'Xác nhận thanh toán thành công',
      data: {
        orderCode: order.order_code,
        transactionRef: cleanTxRef,
        paymentMethod: provider,
        paymentStatus: 'PAID',
      },
    });
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      // Ignore rollback errors
    }
    if (err.code === 'ER_DUP_ENTRY') {
      return sendError(res, { status: 409, message: 'Mã giao dịch đã tồn tại trong hệ thống' });
    }
    return next(err);
  } finally {
    conn.release();
  }
});

module.exports = router;
