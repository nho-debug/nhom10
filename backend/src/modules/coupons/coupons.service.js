const pool = require('../../config/db');

function createHttpError(status, message, errors = []) {
  const err = new Error(message);
  err.status = status;
  err.errors = errors;
  return err;
}

/**
 * Evaluate a coupon row against order subtotal and current DB clock flags.
 * Throws descriptive HTTP error if invalid, disabled, expired, out of stock, or below min amount.
 * @param {object|null} coupon
 * @param {number} subtotal
 * @returns {{ couponId: number, code: string, description: string|null, discountType: string, discountValue: number, minOrderAmount: number, maxDiscountAmount: number|null, discountAmount: number, totalAmount: number }}
 */
function evaluateCoupon(coupon, subtotal) {
  if (!coupon) {
    throw createHttpError(404, 'Mã giảm giá không tồn tại');
  }
  if (Number(coupon.status) !== 1) {
    throw createHttpError(400, 'Mã giảm giá đã ngừng áp dụng');
  }
  if (Number(coupon.not_started) === 1) {
    throw createHttpError(400, 'Mã giảm giá chưa đến thời gian áp dụng');
  }
  if (Number(coupon.is_expired) === 1) {
    throw createHttpError(400, 'Mã giảm giá đã hết hạn sử dụng');
  }
  if (Number(coupon.used_count) >= Number(coupon.quantity)) {
    throw createHttpError(400, 'Mã giảm giá đã hết lượt sử dụng');
  }

  const minOrderAmount = Number(coupon.min_order_amount || 0);
  if (subtotal < minOrderAmount) {
    const formattedMin = new Intl.NumberFormat('vi-VN').format(minOrderAmount);
    throw createHttpError(
      400,
      `Đơn hàng chưa đạt giá trị tối thiểu (${formattedMin} ₫) để áp dụng mã giảm giá`
    );
  }

  let discountAmount = 0;
  if (coupon.discount_type === 'PERCENT') {
    discountAmount = (subtotal * Number(coupon.discount_value)) / 100;
    if (coupon.max_discount_amount) {
      discountAmount = Math.min(discountAmount, Number(coupon.max_discount_amount));
    }
  } else {
    discountAmount = Number(coupon.discount_value);
  }

  discountAmount = Math.round(Math.min(Math.max(0, discountAmount), subtotal));
  const totalAmount = Math.max(0, subtotal - discountAmount);

  return {
    couponId: coupon.id,
    code: coupon.code,
    description: coupon.description,
    discountType: coupon.discount_type,
    discountValue: Number(coupon.discount_value),
    minOrderAmount,
    maxDiscountAmount: coupon.max_discount_amount ? Number(coupon.max_discount_amount) : null,
    discountAmount,
    totalAmount,
  };
}

/**
 * Fetch coupon by code using given queryable (pool or transaction connection).
 * @param {object} dbConn
 * @param {string} rawCode
 * @param {boolean} forUpdate
 * @returns {Promise<object|null>}
 */
async function findCouponByCode(dbConn, rawCode, forUpdate = false) {
  const cleanCode = String(rawCode || '').trim().toUpperCase();
  if (!cleanCode) {
    throw createHttpError(422, 'Vui lòng nhập mã giảm giá');
  }
  const lockClause = forUpdate ? 'FOR UPDATE' : '';
  const [rows] = await dbConn.query(
    `SELECT *,
            (NOW() < start_date) AS not_started,
            (NOW() > end_date) AS is_expired
     FROM coupons
     WHERE UPPER(code) = ?
     ${lockClause}`,
    [cleanCode]
  );
  return rows[0] || null;
}

/**
 * Validate and preview a coupon against a subtotal or server-computed items.
 * @param {{ code: string, subtotal?: number, items?: Array<{variantId: number, quantity: number}> }} params
 */
async function previewCoupon({ code, subtotal, items }) {
  let effectiveSubtotal = Number(subtotal || 0);

  if (Array.isArray(items) && items.length > 0) {
    effectiveSubtotal = 0;
    const ids = [...new Set(items.map((i) => Number(i.variantId)).filter((id) => Number.isInteger(id) && id > 0))];
    if (ids.length === 0) {
      throw createHttpError(400, 'Giỏ hàng không hợp lệ để kiểm tra mã giảm giá');
    }
    const placeholders = ids.map(() => '?').join(', ');
    const [variants] = await pool.query(
      `SELECT pv.id, pv.price, pv.status, p.status AS product_status
       FROM product_variants pv
       JOIN products p ON p.id = pv.product_id
       WHERE pv.id IN (${placeholders})`,
      ids
    );
    const priceMap = new Map(variants.map((v) => [v.id, v]));
    for (const item of items) {
      const v = priceMap.get(Number(item.variantId));
      const qty = Number(item.quantity);
      if (!v || Number(v.status) !== 1 || Number(v.product_status) !== 1 || !Number.isInteger(qty) || qty <= 0) {
        throw createHttpError(400, 'Sản phẩm trong giỏ không hợp lệ hoặc đã ngừng kinh doanh');
      }
      effectiveSubtotal += Number(v.price) * qty;
    }
  } else if (!Number.isFinite(effectiveSubtotal) || effectiveSubtotal <= 0) {
    throw createHttpError(422, 'Giỏ hàng trống hoặc tạm tính không hợp lệ');
  }

  const coupon = await findCouponByCode(pool, code, false);
  const evaluation = evaluateCoupon(coupon, effectiveSubtotal);
  return {
    ...evaluation,
    subtotal: effectiveSubtotal,
  };
}

module.exports = {
  evaluateCoupon,
  findCouponByCode,
  previewCoupon,
};
