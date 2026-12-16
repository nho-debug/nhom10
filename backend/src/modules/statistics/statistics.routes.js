const express = require('express');
const pool = require('../../config/db');
const { authMiddleware, adminMiddleware } = require('../../middlewares/authMiddleware');
const { createXlsxBuffer } = require('../../utils/xlsxExport');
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

function nextDateString(value) {
  const date = parseDate(value);
  if (!date) return null;
  date.setUTCDate(date.getUTCDate() + 1);
  return dateString(date);
}

function getSqlDateBounds(range) {
  const endExclusive = nextDateString(range.endDate);
  if (!endExclusive) throw new Error('Khoảng ngày báo cáo không hợp lệ.');
  return [`${range.startDate} 00:00:00`, `${endExclusive} 00:00:00`];
}

const reportDatePredicate = (column) => `${column} >= ? AND ${column} < ?`;

async function withVietnamReportTimezone(callback) {
  const conn = await pool.getConnection();
  let originalTimezone;
  let reusableConnection = true;
  try {
    const [[row]] = await conn.query('SELECT @@session.time_zone AS session_timezone');
    originalTimezone = row.session_timezone;
    await conn.query("SET time_zone = '+07:00'");
    return await callback(conn);
  } finally {
    if (originalTimezone !== undefined) {
      try { await conn.query('SET time_zone = ?', [originalTimezone]); }
      catch { reusableConnection = false; }
    }
    if (reusableConnection) conn.release();
    else conn.destroy();
  }
}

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

async function getReportData(range, db = pool) {
  const dateParams = getSqlDateBounds(range);
  const [totalsResult, topProductsResult, lowStockResult] = await Promise.all([
    db.query(
      `SELECT COUNT(o.id) AS total_orders,
              COALESCE(SUM(CASE WHEN o.order_status <> 'CANCELLED' THEN o.total_amount ELSE 0 END), 0) AS total_revenue,
              COALESCE(SUM(CASE WHEN o.order_status = 'COMPLETED' THEN 1 ELSE 0 END), 0) AS completed_orders
       FROM orders o WHERE ${reportDatePredicate('o.created_at')}`, dateParams
    ),
    db.query(
      `SELECT od.product_id, od.product_name_snapshot AS product_name, SUM(od.quantity) AS sold_quantity
       FROM order_details od JOIN orders o ON o.id = od.order_id
       WHERE ${reportDatePredicate('o.created_at')} AND o.order_status <> 'CANCELLED'
       GROUP BY od.product_id, od.product_name_snapshot ORDER BY sold_quantity DESC, product_name ASC LIMIT 10`, dateParams
    ),
    db.query(
      `SELECT pv.id AS variant_id, pv.sku, p.name AS product_name, pv.cpu, pv.ram, pv.ssd, pv.color, pv.stock_quantity
       FROM product_variants pv JOIN products p ON p.id = pv.product_id
       WHERE pv.stock_quantity <= 5 AND pv.status = 1 AND p.status = 1
       ORDER BY pv.stock_quantity ASC, p.name ASC`
    ),
  ]);
  const totals = totalsResult[0]?.[0] || {};
  const topProducts = topProductsResult[0] || [];
  const lowStock = lowStockResult[0] || [];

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
    return await withVietnamReportTimezone(async (db) => sendSuccess(res, { data: await getReportData(range, db) }));
  } catch (err) { return next(err); }
});

router.get('/export-xlsx', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const range = getValidatedRange(req, res);
    if (!range) return undefined;
    return await withVietnamReportTimezone(async (db) => {
      const report = await getReportData(range, db);
      const [orders] = await db.query(
        `SELECT order_code, recipient_name, recipient_phone, total_amount, payment_method, payment_status, order_status, DATE_FORMAT(created_at, '%Y-%m-%d %H:%i:%s') AS created_at
         FROM orders WHERE ${reportDatePredicate('created_at')} ORDER BY id DESC`,
        getSqlDateBounds(range)
      );

      const periodLabels = { day: 'Ngày', week: 'Tuần', month: 'Tháng', year: 'Năm', custom: 'Tùy chỉnh' };
      const sheets = [
        {
          name: 'Tổng quan', widths: [30, 24],
          rows: [
            [{ value: 'Chỉ số', style: 1 }, { value: 'Giá trị', style: 1 }],
            ['Kỳ thống kê', periodLabels[range.period] || range.period],
            ['Từ ngày', { value: range.startDate, type: 'date', style: 4 }],
            ['Đến hết ngày', { value: range.endDate, type: 'date', style: 4 }],
            ['Tổng doanh thu (không gồm đơn hủy)', { value: report.totalRevenue, style: 2 }],
            ['Tổng đơn hàng', report.totalOrders],
            ['Đơn hoàn thành', report.completedOrders],
          ],
        },
        {
          name: 'Laptop bán chạy', widths: [36, 18], autoFilter: true, freezeRows: 1,
          rows: [
            [{ value: 'Laptop', style: 1 }, { value: 'Số lượng bán', style: 1 }],
            ...report.topProducts.map((product) => [product.product_name, product.sold_quantity]),
          ],
        },
        {
          name: 'Đơn hàng', widths: [22, 28, 18, 20, 16, 16, 18, 22], autoFilter: true, freezeRows: 1,
          rows: [
            ['Mã đơn', 'Khách hàng', 'Số điện thoại', 'Tổng tiền', 'Thanh toán', 'Trạng thái thanh toán', 'Trạng thái đơn', 'Ngày đặt'].map((value) => ({ value, style: 1 })),
            ...orders.map((order) => [
              order.order_code,
              order.recipient_name,
              order.recipient_phone,
              { value: Number(order.total_amount || 0), style: 2 },
              order.payment_method,
              order.payment_status,
              order.order_status,
              { value: order.created_at, type: 'date', style: 3 },
            ]),
          ],
        },
        {
          name: 'Tồn kho thấp', widths: [34, 22, 25, 16, 18, 18, 14], autoFilter: true, freezeRows: 1,
          rows: [
            ['Laptop', 'SKU', 'CPU', 'RAM', 'SSD', 'Màu', 'Tồn kho'].map((value) => ({ value, style: 1 })),
            ...report.lowStock.map((product) => [product.product_name, product.sku, product.cpu, product.ram, product.ssd, product.color, Number(product.stock_quantity)]),
          ],
        },
      ];
      const buffer = createXlsxBuffer(sheets);
      const filename = `namthanh-bao-cao-${range.period}-${range.startDate}-${range.endDate}.xlsx`;
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      return res.status(200).send(buffer);
    });
  } catch (err) { return next(err); }
});

module.exports = router;
module.exports.resolveReportRange = resolveReportRange;
