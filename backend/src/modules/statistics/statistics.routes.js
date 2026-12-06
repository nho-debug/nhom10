const express = require('express');
const pool = require('../../config/db');
const { authMiddleware, adminMiddleware } = require('../../middlewares/authMiddleware');
const { toCsvBuffer } = require('../../utils/csvExport');
const { sendSuccess, sendError } = require('../../utils/response');

const router = express.Router();
const VALID_PERIODS = new Set(['day', 'week', 'month', 'year']);

function parseDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day ? parsed : null;
}

function dateString(date) { return date.toISOString().slice(0, 10); }

function resolveReportRange(query = {}) {
  const hasStart = query.startDate !== undefined;
  const hasEnd = query.endDate !== undefined;
  if (hasStart || hasEnd || query.period === 'custom') {
    if (!hasStart || !hasEnd) return { error: 'Vui lòng nhập đủ ngày bắt đầu và ngày kết thúc.' };
    const start = parseDate(String(query.startDate));
    const end = parseDate(String(query.endDate));
    if (!start || !end) return { error: 'Ngày báo cáo không hợp lệ. Dùng định dạng YYYY-MM-DD.' };
    if (end < start) return { error: 'Ngày kết thúc không được sớm hơn ngày bắt đầu.' };
    return { startDate: dateString(start), endDate: dateString(end), period: 'custom' };
  }

  const period = String(query.period || 'day').toLowerCase();
  if (!VALID_PERIODS.has(period)) return { error: 'Chu kỳ báo cáo phải là ngày, tuần, tháng hoặc năm.' };
  const anchor = query.date === undefined ? new Date() : parseDate(String(query.date));
  if (!anchor || Number.isNaN(anchor.getTime())) return { error: 'Ngày báo cáo không hợp lệ. Dùng định dạng YYYY-MM-DD.' };
  const start = new Date(Date.UTC(anchor.getUTCFullYear(), anchor.getUTCMonth(), anchor.getUTCDate()));
  const end = new Date(start);

  if (period === 'week') {
    const mondayOffset = (start.getUTCDay() + 6) % 7;
    start.setUTCDate(start.getUTCDate() - mondayOffset);
    end.setTime(start.getTime()); end.setUTCDate(end.getUTCDate() + 6);
  } else if (period === 'month') {
    start.setUTCDate(1);
    end.setUTCMonth(end.getUTCMonth() + 1, 0);
  } else if (period === 'year') {
    start.setUTCMonth(0, 1);
    end.setUTCFullYear(end.getUTCFullYear() + 1, 0, 0);
  }

  return { startDate: dateString(start), endDate: dateString(end), period };
}

async function getReportData(range) {
  const dateParams = [range.startDate, range.endDate];
  const [[totals], [topProducts], [lowStock]] = await Promise.all([
    pool.query(
      `SELECT COUNT(*) AS total_orders,
              COALESCE(SUM(CASE WHEN order_status <> 'CANCELLED' THEN total_amount ELSE 0 END), 0) AS total_revenue,
              COALESCE(SUM(CASE WHEN order_status = 'COMPLETED' THEN 1 ELSE 0 END), 0) AS completed_orders
       FROM orders WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY)`, dateParams
    ),
    pool.query(
      `SELECT od.product_id, od.product_name_snapshot AS product_name, SUM(od.quantity) AS sold_quantity
       FROM order_details od JOIN orders o ON o.id = od.order_id
       WHERE o.created_at >= ? AND o.created_at < DATE_ADD(?, INTERVAL 1 DAY) AND o.order_status <> 'CANCELLED'
       GROUP BY od.product_id, od.product_name_snapshot ORDER BY sold_quantity DESC, product_name ASC LIMIT 10`, dateParams
    ),
    pool.query(
      `SELECT pv.id AS variant_id, pv.sku, p.name AS product_name, pv.cpu, pv.ram, pv.ssd, pv.color, pv.stock_quantity
       FROM product_variants pv JOIN products p ON p.id = pv.product_id
       WHERE pv.stock_quantity <= 5 AND pv.status = 1 AND p.status = 1
       ORDER BY pv.stock_quantity ASC, p.name ASC`
    ),
  ]);

  return {
    ...range,
    totalOrders: Number(totals?.total_orders || 0),
    totalRevenue: Number(totals?.total_revenue || 0),
    completedOrders: Number(totals?.completed_orders || 0),
    topProducts: topProducts.map((row) => ({ ...row, sold_quantity: Number(row.sold_quantity) })),
    lowStock,
    hasData: Number(totals?.total_orders || 0) > 0,
  };
}

function getValidatedRange(req, res) {
  const range = resolveReportRange(req.query);
  if (range.error) {
    sendError(res, { status: 422, message: range.error, errors: [{ field: 'dateRange', message: range.error }] });
    return null;
  }
  return range;
}

router.get('/summary', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const range = getValidatedRange(req, res);
    if (!range) return undefined;
    return sendSuccess(res, { data: await getReportData(range) });
  } catch (err) { return next(err); }
});

router.get('/export-csv', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const range = getValidatedRange(req, res);
    if (!range) return undefined;
    const report = await getReportData(range);
    const [orders] = await pool.query(
      `SELECT order_code, recipient_name, recipient_phone, total_amount, payment_method, payment_status, order_status, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS created_at
       FROM orders WHERE created_at >= ? AND created_at < DATE_ADD(?, INTERVAL 1 DAY) ORDER BY id DESC`,
      [range.startDate, range.endDate]
    );

    const headers = ['Loại dữ liệu', 'Mã đơn', 'Khách hàng / Sản phẩm / Chỉ số', 'Số lượng', 'Giá trị (VNĐ)', 'Thanh toán', 'Trạng thái', 'Ngày'];
    const rows = [
      ['Tổng hợp', '', 'Doanh thu (không gồm đơn đã hủy)', '', report.totalRevenue, '', '', `${range.startDate} – ${range.endDate}`],
      ['Tổng hợp', '', 'Tổng số đơn hàng', report.totalOrders, '', '', '', ''],
      ['Tổng hợp', '', 'Đơn hoàn thành', report.completedOrders, '', '', '', ''],
      ...report.topProducts.map((product) => ['Laptop bán chạy', '', product.product_name, product.sold_quantity, '', '', '', '']),
      ...report.lowStock.map((product) => ['Cảnh báo tồn kho', '', `${product.product_name} (${product.sku})`, product.stock_quantity, '', '', 'Sắp hết hàng', '']),
      ...orders.map((order) => ['Đơn hàng', order.order_code, order.recipient_name, '', order.total_amount, order.payment_method, `${order.payment_status} / ${order.order_status}`, order.created_at]),
    ];
    const buffer = toCsvBuffer(headers, rows);
    const safeStart = range.startDate; const safeEnd = range.endDate;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="namthanh-bao-cao-${safeStart}-${safeEnd}.csv"`);
    return res.status(200).send(buffer);
  } catch (err) { return next(err); }
});

module.exports = router;
module.exports.resolveReportRange = resolveReportRange;
