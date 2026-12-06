const express = require('express');
const pool = require('../../config/db');
const { authMiddleware, adminMiddleware } = require('../../middlewares/authMiddleware');
const { sendSuccess, sendError } = require('../../utils/response');
const couponsService = require('./coupons.service');

const router = express.Router();
const DISCOUNT_TYPES = new Set(['FIXED', 'PERCENT']);

function normalizeDateTime(value, isEnd = false) {
  if (typeof value !== 'string') return null;
  const match = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/);
  if (!match) return null;
  const [, y, m, d, hh, mm, ss] = match;
  const date = new Date(Number(y), Number(m) - 1, Number(d), Number(hh ?? (isEnd ? 23 : 0)), Number(mm ?? (isEnd ? 59 : 0)), Number(ss ?? (isEnd ? 59 : 0)));
  if (date.getFullYear() !== Number(y) || date.getMonth() !== Number(m) - 1 || date.getDate() !== Number(d) || date.getHours() !== Number(hh ?? (isEnd ? 23 : 0)) || date.getMinutes() !== Number(mm ?? (isEnd ? 59 : 0)) || date.getSeconds() !== Number(ss ?? (isEnd ? 59 : 0))) return null;
  const time = `${hh ?? (isEnd ? '23' : '00')}:${mm ?? (isEnd ? '59' : '00')}:${ss ?? (isEnd ? '59' : '00')}`;
  return { value: `${y}-${m}-${d} ${time}`, timestamp: date.getTime() };
}

function validateCoupon(payload, usedCount = 0) {
  const errors = [];
  const code = String(payload.code ?? '').trim().toUpperCase();
  const type = String(payload.discountType ?? '').toUpperCase();
  const discount = Number(payload.discountValue);
  const minOrder = Number(payload.minOrderAmount);
  const quantity = Number(payload.quantity);
  const maxDiscount = payload.maxDiscountAmount == null || payload.maxDiscountAmount === '' ? null : Number(payload.maxDiscountAmount);
  const start = normalizeDateTime(payload.startDate);
  const end = normalizeDateTime(payload.endDate, true);

  if (!/^[A-Z0-9_-]{3,60}$/.test(code)) errors.push({ field: 'code', message: 'Mã gồm 3–60 ký tự chữ, số, gạch ngang hoặc gạch dưới.' });
  if (payload.description != null && String(payload.description).length > 255) errors.push({ field: 'description', message: 'Mô tả tối đa 255 ký tự.' });
  if (!DISCOUNT_TYPES.has(type)) errors.push({ field: 'discountType', message: 'Loại giảm giá phải là FIXED hoặc PERCENT.' });
  if (!Number.isFinite(discount) || discount <= 0 || (type === 'PERCENT' && discount > 100)) errors.push({ field: 'discountValue', message: 'Mức giảm phải lớn hơn 0; phần trăm không vượt quá 100.' });
  if (!Number.isFinite(minOrder) || minOrder < 0) errors.push({ field: 'minOrderAmount', message: 'Giá trị đơn tối thiểu phải là số không âm.' });
  if (maxDiscount !== null && (!Number.isFinite(maxDiscount) || maxDiscount <= 0)) errors.push({ field: 'maxDiscountAmount', message: 'Mức giảm tối đa phải lớn hơn 0 hoặc để trống.' });
  if (!Number.isInteger(quantity) || quantity < 1 || quantity < Number(usedCount)) errors.push({ field: 'quantity', message: `Lượt dùng phải là số nguyên và không thấp hơn ${usedCount} lượt đã dùng.` });
  if (!start) errors.push({ field: 'startDate', message: 'Ngày bắt đầu không hợp lệ.' });
  if (!end) errors.push({ field: 'endDate', message: 'Ngày kết thúc không hợp lệ.' });
  if (start && end && end.timestamp < start.timestamp) errors.push({ field: 'endDate', message: 'Ngày kết thúc không được sớm hơn ngày bắt đầu.' });

  return { errors, value: { code, description: payload.description ? String(payload.description).trim() : null, discountType: type, discountValue: discount, minOrderAmount: minOrder, maxDiscountAmount: maxDiscount, quantity, startDate: start?.value, endDate: end?.value } };
}

router.get('/admin', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const [rows] = await pool.query("SELECT id, code, description, discount_type, discount_value, min_order_amount, max_discount_amount, quantity, used_count, DATE_FORMAT(start_date, '%Y-%m-%dT%H:%i:%s') AS start_date, DATE_FORMAT(end_date, '%Y-%m-%dT%H:%i:%s') AS end_date, status FROM coupons ORDER BY id DESC");
    return sendSuccess(res, { data: rows });
  } catch (err) { return next(err); }
});

router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.query('SELECT id, code, description, discount_type, discount_value, min_order_amount, max_discount_amount, quantity, used_count, start_date, end_date, status FROM coupons WHERE status = 1 ORDER BY id DESC');
    return sendSuccess(res, { data: rows });
  } catch (err) { return next(err); }
});

async function handleApplyCoupon(req, res, next) {
  try {
    const result = await couponsService.previewCoupon({ code: req.body?.code, subtotal: req.body?.subtotal, items: req.body?.items });
    return sendSuccess(res, { message: 'Áp dụng mã giảm giá thành công', data: result });
  } catch (err) { return next(err); }
}

router.post('/apply', handleApplyCoupon);
router.post('/validate', handleApplyCoupon);

router.post('/', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const body = { ...req.body, discountType: req.body?.discountType ?? 'FIXED', minOrderAmount: req.body?.minOrderAmount ?? 0, quantity: req.body?.quantity ?? 1 };
    const { errors, value } = validateCoupon(body);
    if (errors.length) return sendError(res, { status: 422, message: errors[0].message, errors });
    const [result] = await pool.query(
      `INSERT INTO coupons (code, description, discount_type, discount_value, min_order_amount, max_discount_amount, quantity, start_date, end_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [value.code, value.description, value.discountType, value.discountValue, value.minOrderAmount, value.maxDiscountAmount, value.quantity, value.startDate, value.endDate]
    );
    return sendSuccess(res, { status: 201, message: 'Tạo mã giảm giá thành công.', data: { id: result.insertId, code: value.code } });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return sendError(res, { status: 409, message: 'Mã giảm giá đã tồn tại.' });
    return next(err);
  }
});

router.put('/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) return sendError(res, { status: 400, message: 'Mã khuyến mãi không hợp lệ.' });
    const [rows] = await pool.query('SELECT used_count FROM coupons WHERE id = ? LIMIT 1', [id]);
    if (!rows.length) return sendError(res, { status: 404, message: 'Không tìm thấy mã giảm giá.' });
    const { errors, value } = validateCoupon(req.body || {}, Number(rows[0].used_count));
    if (errors.length) return sendError(res, { status: 422, message: errors[0].message, errors });
    await pool.query(
      `UPDATE coupons SET code=?, description=?, discount_type=?, discount_value=?, min_order_amount=?, max_discount_amount=?, quantity=?, start_date=?, end_date=? WHERE id=?`,
      [value.code, value.description, value.discountType, value.discountValue, value.minOrderAmount, value.maxDiscountAmount, value.quantity, value.startDate, value.endDate, id]
    );
    return sendSuccess(res, { message: 'Cập nhật mã giảm giá thành công.', data: { id, code: value.code } });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return sendError(res, { status: 409, message: 'Mã giảm giá đã tồn tại.' });
    return next(err);
  }
});

router.patch('/:id/status', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const id = Number(req.params.id); const status = Number(req.body?.status);
    if (!Number.isInteger(id) || id <= 0) return sendError(res, { status: 400, message: 'Mã khuyến mãi không hợp lệ.' });
    if (![0, 1].includes(status)) return sendError(res, { status: 422, message: 'Trạng thái chỉ nhận 0 hoặc 1.' });
    const [result] = await pool.query('UPDATE coupons SET status=? WHERE id=?', [status, id]);
    if (!result.affectedRows) {
      const [rows] = await pool.query('SELECT id FROM coupons WHERE id=? LIMIT 1', [id]);
      if (!rows.length) return sendError(res, { status: 404, message: 'Không tìm thấy mã giảm giá.' });
    }
    return sendSuccess(res, { message: status ? 'Đã kích hoạt mã giảm giá.' : 'Đã ngừng mã giảm giá.', data: { id, status } });
  } catch (err) { return next(err); }
});

module.exports = router;
