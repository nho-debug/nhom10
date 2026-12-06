const express = require('express');
const pool = require('../../config/db');
const { authMiddleware, adminMiddleware } = require('../../middlewares/authMiddleware');
const { sendSuccess, sendError } = require('../../utils/response');

const router = express.Router();

const PHONE_REGEX = /^(0|\+84)[0-9]{9,10}$/;
const SERIAL_REGEX = /^[A-Za-z0-9][A-Za-z0-9-_]{3,49}$/;
const WARRANTY_STATUSES = new Set(['ACTIVE', 'IN_SERVICE', 'EXPIRED', 'VOID']);

function normalizeDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day ? value : null;
}

function validateWarrantyQuery(rawInput) {
  const trimmed = String(rawInput ?? '').trim();
  if (!trimmed) {
    return {
      isValid: false,
      message: 'Vui lòng nhập mã Serial/IMEI hoặc số điện thoại',
      normalized: '',
    };
  }

  const compactPhone = trimmed.replace(/[\s.-]+/g, '');
  const looksLikePhoneAttempt = /^(\+84|0)[0-9\s.-]*$/.test(trimmed) && !/[A-Za-z]/.test(trimmed.replace(/^\+84/, ''));

  if (looksLikePhoneAttempt) {
    if (!PHONE_REGEX.test(compactPhone)) {
      return {
        isValid: false,
        message: 'Số điện thoại tra cứu không đúng định dạng (cần 10-11 chữ số bắt đầu bằng 0 hoặc +84)',
        normalized: trimmed,
      };
    }
    return { isValid: true, message: '', normalized: compactPhone };
  }

  if (!SERIAL_REGEX.test(trimmed)) {
    return {
      isValid: false,
      message: 'Mã Serial/IMEI không đúng định dạng (4-50 ký tự, chỉ gồm chữ, số, dấu "-" hoặc "_")',
      normalized: trimmed,
    };
  }

  return { isValid: true, message: '', normalized: trimmed.toUpperCase() };
}

function computeEffectiveWarrantyStatus(row) {
  if (row.status === 'IN_SERVICE' || row.status === 'VOID') {
    return row.status;
  }
  if (row.status === 'EXPIRED' || Number(row.is_expired_by_date) === 1) {
    return 'EXPIRED';
  }
  return 'ACTIVE';
}

router.get('/lookup', async (req, res, next) => {
  try {
    const rawQuery = req.query.q ?? req.query.serial ?? '';
    const validation = validateWarrantyQuery(rawQuery);
    if (!validation.isValid) {
      return sendError(res, {
        status: 422,
        message: validation.message,
        errors: [{ field: 'q', message: validation.message }],
      });
    }

    const normalized = validation.normalized;
    const [rows] = await pool.query(
      `SELECT w.id, w.serial_number, w.customer_phone, w.start_date, w.end_date, w.status, w.note,
              (w.end_date < CURDATE()) AS is_expired_by_date,
              p.name AS product_name, p.brand,
              pv.cpu, pv.ram, pv.ssd
       FROM warranties w
       JOIN products p ON p.id = w.product_id
       LEFT JOIN product_variants pv ON pv.id = w.variant_id
       WHERE UPPER(w.serial_number) = UPPER(?) OR w.customer_phone = ?
       ORDER BY w.id DESC`,
      [normalized, normalized]
    );

    if (rows.length === 0) {
      return sendError(res, {
        status: 404,
        message: `Không tìm thấy thông tin bảo hành cho "${String(rawQuery).trim()}"`,
      });
    }

    const formatted = rows.map((row) => ({
      id: row.id,
      serial_number: row.serial_number,
      customer_phone: row.customer_phone,
      product_name: row.product_name,
      brand: row.brand,
      variant_spec: [row.cpu, row.ram, row.ssd].filter(Boolean).join(' / ') || null,
      start_date: row.start_date,
      end_date: row.end_date,
      status: computeEffectiveWarrantyStatus(row),
      raw_status: row.status,
      note: row.note,
    }));

    return sendSuccess(res, {
      message: 'Tra cứu bảo hành thành công',
      data: formatted,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/admin', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const query = String(req.query.q ?? '').trim().toUpperCase();
    if (query.length > 100) return sendError(res, { status: 422, message: 'Từ khóa tra cứu tối đa 100 ký tự.' });
    const [rows] = await pool.query(
      `SELECT w.id, w.serial_number, w.order_id, o.order_code, w.product_id, p.name AS product_name, p.brand,
              w.variant_id, pv.cpu, pv.ram, pv.ssd, w.customer_phone,
              DATE_FORMAT(w.start_date, '%Y-%m-%d') AS start_date, DATE_FORMAT(w.end_date, '%Y-%m-%d') AS end_date, w.status, w.note
       FROM warranties w JOIN products p ON p.id = w.product_id
       LEFT JOIN product_variants pv ON pv.id = w.variant_id
       LEFT JOIN orders o ON o.id = w.order_id
       WHERE ? = '' OR UPPER(w.serial_number) LIKE ? OR UPPER(o.order_code) = ?
       ORDER BY w.id DESC LIMIT 100`,
      [query, `%${query}%`, query]
    );
    return sendSuccess(res, { data: rows });
  } catch (err) { return next(err); }
});

router.post('/admin', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const body = req.body || {};
    const serial = String(body.serialNumber || '').trim().toUpperCase();
    const productId = Number(body.productId);
    const variantId = body.variantId === '' || body.variantId == null ? null : Number(body.variantId);
    const startDate = normalizeDate(body.startDate);
    const endDate = normalizeDate(body.endDate);
    const status = String(body.status || 'ACTIVE').toUpperCase();
    if (!SERIAL_REGEX.test(serial)) return sendError(res, { status: 422, message: 'Serial/IMEI phải gồm 4–50 ký tự chữ, số, dấu gạch ngang hoặc gạch dưới.' });
    if (!Number.isInteger(productId) || productId <= 0) return sendError(res, { status: 422, message: 'Vui lòng chọn sản phẩm hợp lệ.' });
    if (variantId !== null && (!Number.isInteger(variantId) || variantId <= 0)) return sendError(res, { status: 422, message: 'Biến thể không hợp lệ.' });
    if (!startDate || !endDate || endDate < startDate) return sendError(res, { status: 422, message: 'Ngày hết hạn bảo hành phải hợp lệ và không được sớm hơn ngày bắt đầu.' });
    if (!WARRANTY_STATUSES.has(status)) return sendError(res, { status: 422, message: 'Trạng thái bảo hành không hợp lệ.' });
    const customerPhone = body.customerPhone ? String(body.customerPhone).replace(/[\s.-]+/g, '') : null;
    if (customerPhone && !PHONE_REGEX.test(customerPhone)) return sendError(res, { status: 422, message: 'Số điện thoại khách hàng không hợp lệ.' });
    const note = body.note == null || body.note === '' ? null : String(body.note).trim();
    if (note && note.length > 2000) return sendError(res, { status: 422, message: 'Ghi chú tối đa 2000 ký tự.' });

    const [products] = await pool.query('SELECT id FROM products WHERE id = ? LIMIT 1', [productId]);
    if (!products.length) return sendError(res, { status: 404, message: 'Không tìm thấy sản phẩm.' });
    if (variantId !== null) {
      const [variants] = await pool.query('SELECT id FROM product_variants WHERE id = ? AND product_id = ? LIMIT 1', [variantId, productId]);
      if (!variants.length) return sendError(res, { status: 422, message: 'Biến thể không thuộc sản phẩm đã chọn.' });
    }

    let orderId = null;
    if (body.orderId) {
      const rawOrder = String(body.orderId).trim();
      const [orders] = await pool.query(/^\d+$/.test(rawOrder) ? 'SELECT id FROM orders WHERE id = ? LIMIT 1' : 'SELECT id FROM orders WHERE UPPER(order_code) = ? LIMIT 1', [/^\d+$/.test(rawOrder) ? Number(rawOrder) : rawOrder.toUpperCase()]);
      if (!orders.length) return sendError(res, { status: 404, message: 'Không tìm thấy đơn hàng.' });
      orderId = orders[0].id;
      const [orderedItems] = await pool.query('SELECT id FROM order_details WHERE order_id = ? AND product_id = ? AND (? IS NULL OR variant_id = ?) LIMIT 1', [orderId, productId, variantId, variantId]);
      if (!orderedItems.length) return sendError(res, { status: 422, message: 'Sản phẩm/biến thể không khớp với đơn hàng đã chọn.' });
    }

    const [result] = await pool.query(
      `INSERT INTO warranties (serial_number, order_id, product_id, variant_id, customer_phone, start_date, end_date, status, note)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [serial, orderId, productId, variantId, customerPhone, startDate, endDate, status, note]
    );
    return sendSuccess(res, { status: 201, message: 'Đã tiếp nhận bảo hành.', data: { id: result.insertId, serialNumber: serial } });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return sendError(res, { status: 409, message: 'Serial/IMEI đã được tiếp nhận bảo hành.' });
    return next(err);
  }
});

router.patch('/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const warrantyId = Number(req.params.id);
    if (!Number.isInteger(warrantyId) || warrantyId <= 0) {
      return sendError(res, { status: 400, message: 'Mã bảo hành không hợp lệ' });
    }

    const [rows] = await pool.query("SELECT DATE_FORMAT(start_date, '%Y-%m-%d') AS start_date, DATE_FORMAT(end_date, '%Y-%m-%d') AS end_date, status FROM warranties WHERE id = ? LIMIT 1", [warrantyId]);
    if (!rows.length) return sendError(res, { status: 404, message: 'Không tìm thấy bản ghi bảo hành.' });
    const body = req.body || {};
    const startDate = body.startDate === undefined ? String(rows[0].start_date).slice(0, 10) : normalizeDate(body.startDate);
    const endDate = body.endDate === undefined ? String(rows[0].end_date).slice(0, 10) : normalizeDate(body.endDate);
    const status = body.status === undefined ? rows[0].status : String(body.status).toUpperCase();
    if (!startDate || !endDate || endDate < startDate) return sendError(res, { status: 422, message: 'Ngày hết hạn bảo hành phải hợp lệ và không được sớm hơn ngày bắt đầu.' });
    if (!WARRANTY_STATUSES.has(status)) return sendError(res, { status: 422, message: 'Trạng thái bảo hành không hợp lệ.' });
    const note = body.note === undefined ? null : body.note === '' ? '' : String(body.note).trim();
    if (note && note.length > 2000) return sendError(res, { status: 422, message: 'Ghi chú tối đa 2000 ký tự.' });
    await pool.query(
      `UPDATE warranties SET start_date = ?, end_date = ?, status = ?, note = IF(? IS NULL, note, ?) WHERE id = ?`,
      [startDate, endDate, status, note, note, warrantyId]
    );
    return sendSuccess(res, { message: 'Cập nhật thông tin bảo hành thành công.' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
module.exports.validateWarrantyQuery = validateWarrantyQuery;
module.exports.computeEffectiveWarrantyStatus = computeEffectiveWarrantyStatus;
