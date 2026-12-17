const express = require('express');
const pool = require('../../config/db');
const { authMiddleware, adminMiddleware } = require('../../middlewares/authMiddleware');
const { sendSuccess, sendError } = require('../../utils/response');
const { validateProductQuery } = require('./products.validation');
const productsService = require('./products.service');

const router = express.Router();

function validateVariant(variant = {}, { partial = false } = {}) {
  const errors = [];
  const required = ['cpu', 'ram', 'ssd', 'color'];
  for (const field of required) {
    if ((!partial || variant[field] !== undefined) && !String(variant[field] || '').trim()) errors.push(field);
  }
  const maxLengths = { cpu: 120, ram: 80, ssd: 80, gpu: 120, screen: 120, color: 60, sku: 80 };
  for (const [field, maxLength] of Object.entries(maxLengths)) {
    if (variant[field] != null && String(variant[field]).trim().length > maxLength) errors.push(field);
  }
  for (const field of ['price', 'importPrice']) {
    if (variant[field] !== undefined) {
      const amount = Number(variant[field]);
      if (!Number.isFinite(amount) || amount < (field === 'price' ? 1 : 0)) errors.push(field);
    }
  }
  if (variant.stockQuantity !== undefined && (!Number.isInteger(Number(variant.stockQuantity)) || Number(variant.stockQuantity) < 0)) errors.push('stockQuantity');
  return [...new Set(errors)];
}

router.get('/admin', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const [products] = await pool.query(
      `SELECT p.*, c.name AS category_name FROM products p
       LEFT JOIN categories c ON c.id = p.category_id ORDER BY p.id DESC`
    );
    const ids = products.map((product) => product.id);
    const variantsByProduct = new Map(ids.map((id) => [String(id), []]));
    if (ids.length) {
      const [variants] = await pool.query(
        `SELECT * FROM product_variants WHERE product_id IN (${ids.map(() => '?').join(',')}) ORDER BY id`, ids
      );
      for (const variant of variants) variantsByProduct.get(String(variant.product_id))?.push(variant);
    }
    return sendSuccess(res, { data: products.map((product) => ({ ...product, variants: variantsByProduct.get(String(product.id)) || [] })) });
  } catch (err) { return next(err); }
});

router.get('/', async (req, res, next) => {
  try {
    const { isValid, errors, filters } = validateProductQuery(req.query);
    if (!isValid) {
      return sendError(res, {
        status: 400,
        message: errors[0]?.message || 'Tham số tìm kiếm và lọc không hợp lệ',
        errors,
      });
    }

    const payload = await productsService.listProducts(filters);
    return sendSuccess(res, payload);
  } catch (err) {
    return next(err);
  }
});

router.get('/filters', async (req, res, next) => {
  try {
    const options = await productsService.getFilterOptions();
    return sendSuccess(res, {
      message: 'Lấy danh sách bộ lọc phổ biến thành công',
      data: options,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/featured', async (req, res, next) => {
  try {
    const showcase = await productsService.getHomepageShowcase();
    return sendSuccess(res, {
      message: 'Lấy danh sách laptop nổi bật và bán chạy thành công',
      data: showcase,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/compare', async (req, res, next) => {
  try {
    const rawIds = req.query.ids;
    const idTokens = Array.isArray(rawIds)
      ? rawIds.flatMap((v) => String(v).split(','))
      : String(rawIds || '').split(',');

    const parsedIds = [
      ...new Set(
        idTokens
          .map((token) => Number(String(token).trim()))
          .filter((num) => Number.isInteger(num) && num > 0)
      ),
    ];

    if (parsedIds.length < 2 || parsedIds.length > 3) {
      return sendError(res, {
        status: 400,
        message: 'Vui lòng chọn từ 2 đến 3 sản phẩm hợp lệ để so sánh',
      });
    }

    const compared = await productsService.compareProducts(parsedIds);
    if (compared.length < 2) {
      return sendError(res, {
        status: 404,
        message: 'Không tìm thấy đủ sản phẩm để so sánh',
      });
    }

    return sendSuccess(res, {
      message: 'Lấy dữ liệu so sánh laptop thành công',
      data: compared,
    });
  } catch (err) {
    return next(err);
  }
});

router.get('/:id', async (req, res, next) => {
  try {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      return sendError(res, { status: 400, message: 'Mã sản phẩm không hợp lệ' });
    }

    const detail = await productsService.getProductDetail(productId);
    if (!detail) {
      return sendError(res, { status: 404, message: 'Không tìm thấy sản phẩm hoặc sản phẩm đã ngừng kinh doanh' });
    }

    return sendSuccess(res, { data: detail });
  } catch (err) {
    return next(err);
  }
});

router.post('/:id/variants', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) return sendError(res, { status: 400, message: 'Mã sản phẩm không hợp lệ.' });
    const variant = req.body || {};
    const invalid = validateVariant(variant);
    if (invalid.length) return sendError(res, { status: 422, message: 'Vui lòng kiểm tra cấu hình, giá bán (> 0), giá nhập (>= 0) và tồn kho.', errors: invalid.map((field) => ({ field })) });
    const [products] = await pool.query('SELECT id FROM products WHERE id = ? LIMIT 1', [productId]);
    if (!products.length) return sendError(res, { status: 404, message: 'Không tìm thấy sản phẩm.' });
    const sku = String(variant.sku || `SKU-${productId}-${Date.now()}`).trim();
    const [result] = await pool.query(
      `INSERT INTO product_variants (product_id, sku, cpu, ram, ssd, gpu, screen, color, import_price, price, stock_quantity, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [productId, sku, String(variant.cpu).trim(), String(variant.ram).trim(), String(variant.ssd).trim(), variant.gpu || null,
        variant.screen || null, String(variant.color).trim(), Number(variant.importPrice || 0), Number(variant.price), Number(variant.stockQuantity || 0)]
    );
    await productsService.syncProductBasePrice(pool, productId);
    await productsService.invalidateCatalogCaches();
    return sendSuccess(res, { status: 201, message: 'Thêm biến thể thành công.', data: { id: result.insertId, productId } });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return sendError(res, { status: 409, message: 'Mã SKU đã tồn tại.' });
    return next(err);
  }
});

router.put('/:id/variants/:variantId', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const productId = Number(req.params.id); const variantId = Number(req.params.variantId);
    if (![productId, variantId].every((id) => Number.isInteger(id) && id > 0)) return sendError(res, { status: 400, message: 'Mã sản phẩm hoặc biến thể không hợp lệ.' });
    const [rows] = await pool.query('SELECT * FROM product_variants WHERE id = ? AND product_id = ? LIMIT 1', [variantId, productId]);
    if (!rows.length) return sendError(res, { status: 404, message: 'Không tìm thấy biến thể.' });
    const current = rows[0]; const body = req.body || {};
    const value = { sku: body.sku ?? current.sku, cpu: body.cpu ?? current.cpu, ram: body.ram ?? current.ram,
      ssd: body.ssd ?? current.ssd, gpu: body.gpu ?? current.gpu, screen: body.screen ?? current.screen,
      color: body.color ?? current.color, importPrice: body.importPrice ?? current.import_price,
      price: body.price ?? current.price, stockQuantity: body.stockQuantity ?? current.stock_quantity };
    const invalid = validateVariant(value);
    if (invalid.length) return sendError(res, { status: 422, message: 'Vui lòng kiểm tra cấu hình, giá bán (> 0), giá nhập (>= 0) và tồn kho.', errors: invalid.map((field) => ({ field })) });
    await pool.query(
      `UPDATE product_variants SET sku=?, cpu=?, ram=?, ssd=?, gpu=?, screen=?, color=?, import_price=?, price=?, stock_quantity=? WHERE id=? AND product_id=?`,
      [String(value.sku).trim(), String(value.cpu).trim(), String(value.ram).trim(), String(value.ssd).trim(), value.gpu || null,
        value.screen || null, String(value.color).trim(), Number(value.importPrice), Number(value.price), Number(value.stockQuantity), variantId, productId]
    );
    await productsService.syncProductBasePrice(pool, productId);
    await productsService.invalidateCatalogCaches();
    return sendSuccess(res, { message: 'Cập nhật biến thể thành công.', data: { id: variantId, productId } });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return sendError(res, { status: 409, message: 'Mã SKU đã tồn tại.' });
    return next(err);
  }
});

router.patch('/:id/variants/:variantId/status', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const productId = Number(req.params.id); const variantId = Number(req.params.variantId); const status = Number(req.body.status);
    if (![productId, variantId].every((id) => Number.isInteger(id) && id > 0)) return sendError(res, { status: 400, message: 'Mã sản phẩm hoặc biến thể không hợp lệ.' });
    if (![0, 1].includes(status)) return sendError(res, { status: 422, message: 'Trạng thái biến thể chỉ nhận 0 hoặc 1.' });
    const [result] = await pool.query('UPDATE product_variants SET status=? WHERE id=? AND product_id=?', [status, variantId, productId]);
    if (!result.affectedRows) return sendError(res, { status: 404, message: 'Không tìm thấy biến thể.' });
    await productsService.syncProductBasePrice(pool, productId);
    await productsService.invalidateCatalogCaches();
    return sendSuccess(res, { message: 'Cập nhật trạng thái biến thể thành công.', data: { id: variantId, status } });
  } catch (err) { return next(err); }
});

router.post('/', authMiddleware, adminMiddleware, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const {
      categoryId,
      name,
      brand,
      usageType = 'Van phong',
      basePrice,
      originalPrice = null,
      warrantyMonths = 24,
      thumbnailUrl = null,
      description = '',
      isFeatured = 0,
      variant = {},
    } = req.body;

    const normalizedVariant = { cpu: variant.cpu || 'Intel Core i5', ram: variant.ram || '16GB', ssd: variant.ssd || '512GB NVMe', color: variant.color || 'Black', importPrice: variant.importPrice ?? 0, price: variant.price ?? basePrice, stockQuantity: variant.stockQuantity ?? 10, gpu: variant.gpu, screen: variant.screen, sku: variant.sku };
    const effectiveBasePrice = Number(normalizedVariant.price);
    const variantErrors = validateVariant(normalizedVariant);
    if (!Number.isInteger(Number(categoryId)) || Number(categoryId) <= 0 || !String(name || '').trim() || String(name).trim().length > 150 || !String(brand || '').trim() || String(brand).trim().length > 100 || !Number.isFinite(effectiveBasePrice) || effectiveBasePrice <= 0 || variantErrors.length) {
      return sendError(res, {
        status: 422,
        message: 'Thông tin sản phẩm hoặc biến thể không hợp lệ. Giá bán phải lớn hơn 0, giá nhập không âm và tồn kho là số nguyên không âm.',
        errors: variantErrors.map((field) => ({ field })),
      });
    }

    const [categoryRows] = await conn.query('SELECT id FROM categories WHERE id = ? LIMIT 1', [Number(categoryId)]);
    if (!categoryRows.length) return sendError(res, { status: 422, message: 'Danh mục không tồn tại.' });

    await conn.beginTransaction();

    const slug = `${productsService.toSlug(name)}-${Date.now().toString().slice(-5)}`;
    const [prodRes] = await conn.query(
      `INSERT INTO products
       (category_id, name, slug, brand, usage_type, base_price, original_price, warranty_months, thumbnail_url, description, is_featured, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        Number(categoryId),
        String(name).trim(),
        slug,
        String(brand).trim(),
        usageType,
        effectiveBasePrice,
        originalPrice ? Number(originalPrice) : null,
        Number(warrantyMonths) || 24,
        thumbnailUrl,
        description,
        Number(isFeatured) ? 1 : 0,
      ]
    );

    const productId = prodRes.insertId;
    const sku = variant.sku || `SKU-${productId}-${Date.now().toString().slice(-4)}`;

    await conn.query(
      `INSERT INTO product_variants
       (product_id, sku, cpu, ram, ssd, gpu, screen, color, import_price, price, stock_quantity, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
      [
        productId,
        sku,
        variant.cpu || 'Intel Core i5',
        variant.ram || '16GB',
        variant.ssd || '512GB NVMe',
        variant.gpu || 'Onboard',
        variant.screen || '15.6 inch FHD',
        variant.color || 'Black',
        Number(normalizedVariant.importPrice),
        Number(normalizedVariant.price),
        Number(normalizedVariant.stockQuantity),
      ]
    );

    await productsService.syncProductBasePrice(conn, productId);
    await conn.commit();
    await productsService.invalidateCatalogCaches();

    return sendSuccess(res, {
      status: 201,
      message: 'Thêm sản phẩm thành công',
      data: { id: productId, name: String(name).trim(), slug },
    });
  } catch (err) {
    await conn.rollback();
    return next(err);
  } finally {
    conn.release();
  }
});

router.put('/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      return sendError(res, { status: 400, message: 'Mã sản phẩm không hợp lệ' });
    }

    const [existing] = await pool.query('SELECT * FROM products WHERE id = ? LIMIT 1', [productId]);
    if (existing.length === 0) {
      return sendError(res, { status: 404, message: 'Không tìm thấy sản phẩm' });
    }

    const current = existing[0];
    const nextName = req.body.name ? String(req.body.name).trim() : current.name;
    const nextBrand = req.body.brand ? String(req.body.brand).trim() : current.brand;
    const nextCategoryId = req.body.categoryId ? Number(req.body.categoryId) : current.category_id;
    const nextUsageType = req.body.usageType !== undefined ? req.body.usageType : current.usage_type;
    const nextBasePrice =
      req.body.basePrice !== undefined && req.body.basePrice !== null && req.body.basePrice !== ''
        ? Number(req.body.basePrice)
        : Number(current.base_price);
    const nextOriginalPrice =
      req.body.originalPrice !== undefined
        ? req.body.originalPrice
          ? Number(req.body.originalPrice)
          : null
        : current.original_price;
    const nextFeatured = req.body.isFeatured !== undefined ? (Number(req.body.isFeatured) ? 1 : 0) : current.is_featured;
    const nextStatus = req.body.status !== undefined ? (Number(req.body.status) === 0 ? 0 : 1) : current.status;
    const nextThumbnail = req.body.thumbnailUrl !== undefined ? (req.body.thumbnailUrl ? String(req.body.thumbnailUrl).trim() : null) : current.thumbnail_url;
    const nextDescription = req.body.description !== undefined ? req.body.description : current.description;

    if (!nextName || nextName.length > 150 || !nextBrand || nextBrand.length > 100 || !Number.isFinite(nextBasePrice) || nextBasePrice <= 0 || !Number.isInteger(nextCategoryId) || nextCategoryId <= 0 || (nextThumbnail && nextThumbnail.length > 500)) {
      return sendError(res, { status: 422, message: 'Thông tin cập nhật sản phẩm không hợp lệ' });
    }
    const [categoryRows] = await pool.query('SELECT id FROM categories WHERE id = ? LIMIT 1', [nextCategoryId]);
    if (!categoryRows.length) return sendError(res, { status: 422, message: 'Danh mục không tồn tại.' });

    await pool.query(
      `UPDATE products
       SET category_id = ?, name = ?, brand = ?, usage_type = ?, base_price = ?, original_price = ?, is_featured = ?, status = ?, thumbnail_url = ?, description = ?
       WHERE id = ?`,
      [nextCategoryId, nextName, nextBrand, nextUsageType, nextBasePrice, nextOriginalPrice, nextFeatured, nextStatus, nextThumbnail, nextDescription, productId]
    );

    await productsService.syncProductBasePrice(pool, productId);
    await productsService.invalidateCatalogCaches();

    return sendSuccess(res, {
      message: 'Cập nhật sản phẩm thành công',
      data: { id: productId, name: nextName, brand: nextBrand, status: nextStatus },
    });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  const conn = await pool.getConnection();
  try {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) return sendError(res, { status: 400, message: 'Mã sản phẩm không hợp lệ.' });
    const [orders] = await conn.query('SELECT COUNT(*) AS total FROM order_details WHERE product_id = ?', [productId]);
    if (Number(orders[0].total) > 0) return sendError(res, { status: 409, message: 'Sản phẩm đã có đơn hàng; hãy ngừng kinh doanh thay vì xóa.' });
    const [exists] = await conn.query('SELECT id FROM products WHERE id = ? LIMIT 1', [productId]);
    if (!exists.length) return sendError(res, { status: 404, message: 'Không tìm thấy sản phẩm.' });
    const [refs] = await conn.query(`SELECT (SELECT COUNT(*) FROM carts WHERE product_id = ?) + (SELECT COUNT(*) FROM warranties WHERE product_id = ?) + (SELECT COUNT(*) FROM favorites WHERE product_id = ?) AS total`, [productId, productId, productId]);
    if (Number(refs[0].total) > 0) return sendError(res, { status: 409, message: 'Sản phẩm đang được tham chiếu bởi dữ liệu khác; hãy ngừng kinh doanh thay vì xóa.' });
    await conn.beginTransaction();
    await conn.query('DELETE FROM product_images WHERE product_id = ?', [productId]);
    await conn.query('DELETE FROM product_variants WHERE product_id = ?', [productId]);
    await conn.query('DELETE FROM products WHERE id = ?', [productId]);
    await conn.commit();
    await productsService.invalidateCatalogCaches();
    return sendSuccess(res, { message: 'Xóa sản phẩm thành công.' });
  } catch (err) {
    await conn.rollback();
    if (err.code === 'ER_ROW_IS_REFERENCED_2') return sendError(res, { status: 409, message: 'Sản phẩm đang có dữ liệu lịch sử hoặc tham chiếu; hãy ngừng kinh doanh thay vì xóa.' });
    return next(err);
  }
  finally { conn.release(); }
});

router.patch('/:id/status', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const productId = Number(req.params.id);
    if (!Number.isInteger(productId) || productId <= 0) {
      return sendError(res, { status: 400, message: 'Mã sản phẩm không hợp lệ' });
    }

    const nextStatus = Number(req.body.status);
    if (nextStatus !== 0 && nextStatus !== 1) {
      return sendError(res, { status: 422, message: 'Trạng thái sản phẩm phải là 0 hoặc 1' });
    }

    const [result] = await pool.query('UPDATE products SET status = ? WHERE id = ?', [nextStatus, productId]);
    if (result.affectedRows === 0) {
      return sendError(res, { status: 404, message: 'Không tìm thấy sản phẩm' });
    }

    await productsService.invalidateCatalogCaches();

    return sendSuccess(res, {
      message: nextStatus === 1 ? 'Đã kích hoạt kinh doanh lại sản phẩm' : 'Đã ngừng kinh doanh sản phẩm',
      data: { id: productId, status: nextStatus },
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
