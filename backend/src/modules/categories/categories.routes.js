const express = require('express');
const pool = require('../../config/db');
const { getCache, setCache, delCacheByPrefix } = require('../../config/redis');
const { authMiddleware, adminMiddleware } = require('../../middlewares/authMiddleware');
const { sendSuccess, sendError } = require('../../utils/response');

const router = express.Router();

function toSlug(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

async function invalidateCategoryCaches() {
  await Promise.all([
    delCacheByPrefix('categories:'),
    delCacheByPrefix('products:'),
    delCacheByPrefix('filters:'),
  ]);
}

router.get('/', async (req, res, next) => {
  try {
    const cacheKey = 'categories:active';
    const cached = await getCache(cacheKey);
    if (cached) {
      return sendSuccess(res, { data: cached });
    }

    const [rows] = await pool.query(
      `SELECT c.id, c.name, c.slug, c.brand, c.description, c.status, COUNT(p.id) AS product_count
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id AND p.status = 1
       WHERE c.status = 1
       GROUP BY c.id
       ORDER BY c.id ASC`
    );

    await setCache(cacheKey, rows, 300);
    return sendSuccess(res, { data: rows });
  } catch (err) {
    return next(err);
  }
});

router.get('/admin', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.id, c.name, c.slug, c.brand, c.description, c.status, COUNT(p.id) AS product_count
       FROM categories c LEFT JOIN products p ON p.category_id = c.id
       GROUP BY c.id ORDER BY c.id DESC`
    );
    return sendSuccess(res, { data: rows });
  } catch (err) { return next(err); }
});

router.post('/', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const { name, brand = null, description = null, status = 1 } = req.body;
    if (!name || !String(name).trim()) {
      return sendError(res, { status: 422, message: 'Tên danh mục không được để trống' });
    }

    const cleanName = String(name).trim();
    if (cleanName.length > 100 || (brand && String(brand).trim().length > 100)) {
      return sendError(res, { status: 422, message: 'Tên danh mục và hãng tối đa 100 ký tự.' });
    }
    const slug = `${toSlug(cleanName)}-${Date.now().toString().slice(-4)}`;
    const normalizedStatus = Number(status) === 0 ? 0 : 1;
    const [result] = await pool.query(
      'INSERT INTO categories (name, slug, brand, description, status) VALUES (?, ?, ?, ?, ?)',
      [cleanName, slug, brand ? String(brand).trim() : null, description, normalizedStatus]
    );

    await invalidateCategoryCaches();

    return sendSuccess(res, {
      status: 201,
      message: 'Thêm danh mục thành công',
      data: { id: result.insertId, name: cleanName, slug, status: normalizedStatus },
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return sendError(res, { status: 409, message: 'Danh mục đã tồn tại' });
    }
    return next(err);
  }
});

router.put('/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const categoryId = Number(req.params.id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return sendError(res, { status: 400, message: 'Mã danh mục không hợp lệ' });
    }

    const [existing] = await pool.query('SELECT * FROM categories WHERE id = ? LIMIT 1', [categoryId]);
    if (existing.length === 0) {
      return sendError(res, { status: 404, message: 'Không tìm thấy danh mục' });
    }

    const current = existing[0];
    const nextName = req.body.name ? String(req.body.name).trim() : current.name;
    const nextBrand = req.body.brand !== undefined ? (req.body.brand ? String(req.body.brand).trim() : null) : current.brand;
    const nextDescription = req.body.description !== undefined ? req.body.description : current.description;
    const nextStatus = req.body.status !== undefined ? (Number(req.body.status) === 0 ? 0 : 1) : current.status;

    if (!nextName) {
      return sendError(res, { status: 422, message: 'Tên danh mục không được để trống' });
    }
    if (nextName.length > 100 || (nextBrand && nextBrand.length > 100)) {
      return sendError(res, { status: 422, message: 'Tên danh mục và hãng tối đa 100 ký tự.' });
    }

    await pool.query(
      'UPDATE categories SET name = ?, brand = ?, description = ?, status = ? WHERE id = ?',
      [nextName, nextBrand, nextDescription, nextStatus, categoryId]
    );

    await invalidateCategoryCaches();

    return sendSuccess(res, {
      message: 'Cập nhật danh mục thành công',
      data: { id: categoryId, name: nextName, brand: nextBrand, status: nextStatus },
    });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return sendError(res, { status: 409, message: 'Tên danh mục đã tồn tại' });
    }
    return next(err);
  }
});

router.patch('/:id/status', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const categoryId = Number(req.params.id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return sendError(res, { status: 400, message: 'Mã danh mục không hợp lệ' });
    }

    const nextStatus = Number(req.body.status);
    if (nextStatus !== 0 && nextStatus !== 1) {
      return sendError(res, { status: 422, message: 'Trạng thái danh mục phải là 0 hoặc 1' });
    }

    const [result] = await pool.query('UPDATE categories SET status = ? WHERE id = ?', [nextStatus, categoryId]);
    if (result.affectedRows === 0) {
      return sendError(res, { status: 404, message: 'Không tìm thấy danh mục' });
    }

    await invalidateCategoryCaches();

    return sendSuccess(res, {
      message: 'Cập nhật trạng thái danh mục thành công',
      data: { id: categoryId, status: nextStatus },
    });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const categoryId = Number(req.params.id);
    if (!Number.isInteger(categoryId) || categoryId <= 0) {
      return sendError(res, { status: 400, message: 'Mã danh mục không hợp lệ.' });
    }
    const [linked] = await pool.query('SELECT COUNT(*) AS total FROM products WHERE category_id = ?', [categoryId]);
    if (linked[0].total > 0) {
      return sendError(res, {
        status: 409,
        message: 'Không thể xóa danh mục đang có sản phẩm liên kết',
      });
    }

    await pool.query('DELETE FROM categories WHERE id = ?', [categoryId]);
    await invalidateCategoryCaches();
    return sendSuccess(res, { message: 'Xóa danh mục thành công' });
  } catch (err) {
    if (err.code === 'ER_ROW_IS_REFERENCED_2') return sendError(res, { status: 409, message: 'Danh mục đang được sản phẩm tham chiếu và không thể xóa.' });
    return next(err);
  }
});

module.exports = router;
