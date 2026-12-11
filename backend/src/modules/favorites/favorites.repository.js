const pool = require('../../config/db');

/**
 * List all favorite products of a user with latest price, stock, and main specs.
 * @param {number} userId
 * @returns {Promise<Array>}
 */
async function listByUser(userId) {
  const [rows] = await pool.query(
    `SELECT
       f.id AS favorite_id,
       f.created_at AS favorited_at,
       p.id,
       p.category_id,
       c.name AS category_name,
       p.name,
       p.slug,
       p.brand,
       p.usage_type,
       p.base_price,
       p.original_price,
       p.warranty_months,
       p.thumbnail_url,
       p.status,
       MIN(COALESCE(pv.price, p.base_price)) AS effective_price,
       COALESCE(SUM(CASE WHEN pv.status = 1 THEN pv.stock_quantity ELSE 0 END), 0) AS total_stock,
       SUBSTRING_INDEX(
         GROUP_CONCAT(CONCAT_WS(' / ', pv.cpu, pv.ram, pv.ssd, pv.gpu, pv.screen) ORDER BY pv.id ASC SEPARATOR '||'),
         '||',
         1
       ) AS main_spec
     FROM favorites f
     JOIN products p ON p.id = f.product_id
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN product_variants pv ON pv.product_id = p.id
     WHERE f.user_id = ? AND p.status = 1
     GROUP BY f.id, p.id
     ORDER BY f.created_at DESC`,
    [userId]
  );
  return rows;
}

/**
 * Check whether a product exists.
 * @param {number} productId
 * @returns {Promise<object|null>}
 */
async function findProductById(productId) {
  const [rows] = await pool.query('SELECT id, name, status FROM products WHERE id = ? LIMIT 1', [productId]);
  return rows[0] || null;
}

/**
 * Check if product is already in user's favorites.
 * @param {number} userId
 * @param {number} productId
 * @returns {Promise<boolean>}
 */
async function exists(userId, productId) {
  const [rows] = await pool.query(
    'SELECT id FROM favorites WHERE user_id = ? AND product_id = ? LIMIT 1',
    [userId, productId]
  );
  return rows.length > 0;
}

/**
 * Add product to user's favorites (idempotent).
 * @param {number} userId
 * @param {number} productId
 * @returns {Promise<void>}
 */
async function add(userId, productId) {
  await pool.query(
    'INSERT IGNORE INTO favorites (user_id, product_id) VALUES (?, ?)',
    [userId, productId]
  );
}

/**
 * Remove product from user's favorites.
 * @param {number} userId
 * @param {number} productId
 * @returns {Promise<boolean>}
 */
async function remove(userId, productId) {
  const [result] = await pool.query(
    'DELETE FROM favorites WHERE user_id = ? AND product_id = ?',
    [userId, productId]
  );
  return result.affectedRows > 0;
}

module.exports = {
  listByUser,
  findProductById,
  exists,
  add,
  remove,
};
