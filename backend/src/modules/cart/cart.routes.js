const express = require('express');
const pool = require('../../config/db');
const { authMiddleware } = require('../../middlewares/authMiddleware');
const { sendSuccess, sendError } = require('../../utils/response');
const promotionsService = require('../promotions/promotions.service');

const router = express.Router();

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

async function getUserCartSummary(userId) {
  const [rows] = await pool.query(
    `SELECT
       c.id AS cart_id,
       c.product_id AS productId,
       c.variant_id AS variantId,
       c.quantity,
       p.name AS productName,
       p.brand,
       p.thumbnail_url AS thumbnailUrl,
       p.status AS productStatus,
       pv.cpu,
       pv.ram,
       pv.ssd,
       pv.gpu,
       pv.color,
       pv.price AS unitPrice,
       pv.stock_quantity AS maxStock,
       pv.status AS variantStatus
     FROM carts c
     JOIN products p ON p.id = c.product_id
     JOIN product_variants pv ON pv.id = c.variant_id
     WHERE c.user_id = ?
     ORDER BY c.updated_at DESC, c.id DESC`,
    [userId]
  );

  const promoState = await promotionsService.getPromotionState();
  let subtotal = 0;
  let totalItems = 0;
  const items = await Promise.all(
    rows.map(async (r) => {
      const price = await promotionsService.getVariantFinalPrice(
        pool,
        r.productId,
        r.variantId,
        r.unitPrice,
        promoState
      );
      const qty = Number(r.quantity || 0);
      const lineTotal = price * qty;
      const isAvailable = Number(r.productStatus) === 1 && Number(r.variantStatus) === 1 && Number(r.maxStock) > 0;
      subtotal += lineTotal;
      totalItems += qty;

      return {
        cartId: r.cart_id,
        productId: r.productId,
        variantId: r.variantId,
        productName: r.productName,
        brand: r.brand,
        thumbnailUrl: r.thumbnailUrl,
        specText: `${r.cpu} / ${r.ram} / ${r.ssd}${r.color ? ` (${r.color})` : ''}`,
        price,
        quantity: qty,
        lineTotal,
        maxStock: Number(r.maxStock || 0),
        isAvailable,
      };
    })
  );

  return {
    items,
    subtotal,
    totalItems,
  };
}

async function findActiveVariant(variantId) {
  const [rows] = await pool.query(
    `SELECT pv.*, p.name AS product_name, p.status AS product_status
     FROM product_variants pv
     JOIN products p ON p.id = pv.product_id
     WHERE pv.id = ?
     LIMIT 1`,
    [variantId]
  );
  if (rows.length === 0) {
    throw createHttpError(404, 'Không tìm thấy phiên bản sản phẩm');
  }
  const v = rows[0];
  if (Number(v.product_status) !== 1 || Number(v.status) !== 1) {
    throw createHttpError(400, 'Sản phẩm hoặc phiên bản cấu hình đã ngừng kinh doanh');
  }
  return v;
}

// Guest & logged-in cart preview (server-side stock & price check without deducting stock)
router.post('/preview', async (req, res, next) => {
  try {
    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    if (rawItems.length === 0) {
      return sendSuccess(res, {
        data: { items: [], subtotal: 0, totalItems: 0 },
      });
    }

    const aggregated = new Map();
    for (const item of rawItems) {
      const variantId = Number(item.variantId);
      const quantity = Number(item.quantity);
      if (!Number.isInteger(variantId) || variantId <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
        return sendError(res, { status: 400, message: 'Dữ liệu giỏ hàng không hợp lệ' });
      }
      aggregated.set(variantId, (aggregated.get(variantId) || 0) + quantity);
    }

    const ids = [...aggregated.keys()];
    const placeholders = ids.map(() => '?').join(', ');
    const [rows] = await pool.query(
      `SELECT pv.*, p.name AS product_name, p.brand, p.thumbnail_url, p.status AS product_status
       FROM product_variants pv
       JOIN products p ON p.id = pv.product_id
       WHERE pv.id IN (${placeholders})`,
      ids
    );

    const rowMap = new Map(rows.map((r) => [r.id, r]));
    let subtotal = 0;
    let totalItems = 0;
    const items = [];

    for (const [variantId, qty] of aggregated.entries()) {
      const v = rowMap.get(variantId);
      if (!v || Number(v.product_status) !== 1 || Number(v.status) !== 1) {
        return sendError(res, { status: 400, message: 'Có sản phẩm trong giỏ đã ngừng kinh doanh' });
      }
      if (Number(v.stock_quantity) < qty) {
        return sendError(res, {
          status: 409,
          message: `Sản phẩm "${v.product_name}" chỉ còn ${v.stock_quantity} máy trong kho`,
        });
      }

      const price = Number(v.price);
      const lineTotal = price * qty;
      subtotal += lineTotal;
      totalItems += qty;
      items.push({
        variantId: v.id,
        productId: v.product_id,
        productName: v.product_name,
        brand: v.brand,
        thumbnailUrl: v.thumbnail_url,
        specText: `${v.cpu} / ${v.ram} / ${v.ssd}`,
        price,
        quantity: qty,
        lineTotal,
        maxStock: Number(v.stock_quantity),
      });
    }

    return sendSuccess(res, {
      data: { items, subtotal, totalItems },
    });
  } catch (err) {
    return next(err);
  }
});

router.use(authMiddleware);

router.get('/', async (req, res, next) => {
  try {
    const summary = await getUserCartSummary(req.user.id);
    return sendSuccess(res, {
      message: 'Lấy giỏ hàng thành công',
      data: summary,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/items', async (req, res, next) => {
  try {
    const variantId = Number(req.body?.variantId);
    const quantity = req.body?.quantity === undefined ? 1 : Number(req.body.quantity);

    if (!Number.isInteger(variantId) || variantId <= 0 || !Number.isInteger(quantity) || quantity <= 0) {
      return sendError(res, { status: 422, message: 'Mã phiên bản hoặc số lượng thêm vào giỏ không hợp lệ' });
    }

    const variant = await findActiveVariant(variantId);
    const [existingRows] = await pool.query(
      'SELECT id, quantity FROM carts WHERE user_id = ? AND variant_id = ? LIMIT 1',
      [req.user.id, variantId]
    );
    const currentQty = existingRows.length > 0 ? Number(existingRows[0].quantity) : 0;
    const nextQty = currentQty + quantity;

    if (Number(variant.stock_quantity) <= 0) {
      return sendError(res, { status: 409, message: `Sản phẩm "${variant.product_name}" hiện đã hết hàng` });
    }
    if (nextQty > Number(variant.stock_quantity)) {
      return sendError(res, {
        status: 409,
        message: `Số lượng vượt quá tồn kho hiện có (còn ${variant.stock_quantity} máy)`,
      });
    }

    if (existingRows.length > 0) {
      await pool.query('UPDATE carts SET quantity = ? WHERE id = ?', [nextQty, existingRows[0].id]);
    } else {
      await pool.query(
        'INSERT INTO carts (user_id, product_id, variant_id, quantity) VALUES (?, ?, ?, ?)',
        [req.user.id, variant.product_id, variantId, nextQty]
      );
    }

    const summary = await getUserCartSummary(req.user.id);
    return sendSuccess(res, {
      status: 201,
      message: 'Đã thêm sản phẩm vào giỏ hàng',
      data: summary,
    });
  } catch (err) {
    return next(err);
  }
});

router.patch('/items/:variantId', async (req, res, next) => {
  try {
    const variantId = Number(req.params.variantId);
    const quantity = Number(req.body?.quantity);

    if (!Number.isInteger(variantId) || variantId <= 0 || !Number.isInteger(quantity) || quantity < 0) {
      return sendError(res, { status: 422, message: 'Số lượng cập nhật phải là số nguyên không âm' });
    }

    if (quantity === 0) {
      await pool.query('DELETE FROM carts WHERE user_id = ? AND variant_id = ?', [req.user.id, variantId]);
      const summary = await getUserCartSummary(req.user.id);
      return sendSuccess(res, { message: 'Đã xóa sản phẩm khỏi giỏ hàng', data: summary });
    }

    const variant = await findActiveVariant(variantId);
    if (quantity > Number(variant.stock_quantity)) {
      return sendError(res, {
        status: 409,
        message: `Số lượng vượt quá tồn kho hiện có (còn ${variant.stock_quantity} máy)`,
      });
    }

    const [result] = await pool.query(
      'UPDATE carts SET quantity = ? WHERE user_id = ? AND variant_id = ?',
      [quantity, req.user.id, variantId]
    );
    if (result.affectedRows === 0) {
      await pool.query(
        'INSERT INTO carts (user_id, product_id, variant_id, quantity) VALUES (?, ?, ?, ?)',
        [req.user.id, variant.product_id, variantId, quantity]
      );
    }

    const summary = await getUserCartSummary(req.user.id);
    return sendSuccess(res, { message: 'Cập nhật giỏ hàng thành công', data: summary });
  } catch (err) {
    return next(err);
  }
});

router.delete('/items/:variantId', async (req, res, next) => {
  try {
    const variantId = Number(req.params.variantId);
    if (!Number.isInteger(variantId) || variantId <= 0) {
      return sendError(res, { status: 400, message: 'Mã phiên bản không hợp lệ' });
    }

    await pool.query('DELETE FROM carts WHERE user_id = ? AND variant_id = ?', [req.user.id, variantId]);
    const summary = await getUserCartSummary(req.user.id);
    return sendSuccess(res, { message: 'Đã xóa sản phẩm khỏi giỏ hàng', data: summary });
  } catch (err) {
    return next(err);
  }
});

router.delete('/', async (req, res, next) => {
  try {
    await pool.query('DELETE FROM carts WHERE user_id = ?', [req.user.id]);
    return sendSuccess(res, {
      message: 'Đã làm trống giỏ hàng',
      data: { items: [], subtotal: 0, totalItems: 0 },
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
module.exports.getUserCartSummary = getUserCartSummary;
