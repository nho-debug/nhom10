const pool = require('../../config/db');

let schemaReadyPromise = null;

async function ensurePromotionsSchema() {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS promotion_settings (
          id TINYINT UNSIGNED PRIMARY KEY,
          flash_sale_enabled TINYINT(1) NOT NULL DEFAULT 0,
          flash_sale_title VARCHAR(150) NOT NULL DEFAULT 'FLASH SALE HÔM NAY',
          flash_sale_end_at DATETIME NULL,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS promotion_product_discounts (
          product_id BIGINT UNSIGNED PRIMARY KEY,
          normal_discount_percent TINYINT UNSIGNED NOT NULL DEFAULT 0,
          flash_sale_discount_percent TINYINT UNSIGNED NOT NULL DEFAULT 0,
          is_flash_sale TINYINT(1) NOT NULL DEFAULT 0,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          CONSTRAINT fk_promo_discount_product FOREIGN KEY (product_id) REFERENCES products(id)
            ON UPDATE CASCADE ON DELETE CASCADE
        )
      `);

      await pool.query(`
        CREATE TABLE IF NOT EXISTS banner_slides (
          id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
          title VARCHAR(150) NULL,
          subtitle VARCHAR(255) NULL,
          image_url VARCHAR(500) NOT NULL,
          link_url VARCHAR(500) NULL,
          sort_order INT NOT NULL DEFAULT 0,
          is_active TINYINT(1) NOT NULL DEFAULT 1,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        )
      `);

      await pool.query(`
        INSERT IGNORE INTO promotion_settings (id, flash_sale_enabled, flash_sale_title, flash_sale_end_at)
        VALUES (1, 0, 'FLASH SALE HÔM NAY', NULL)
      `);

      const [[{ discountCount }]] = await pool.query(
        'SELECT COUNT(*) AS discountCount FROM promotion_product_discounts'
      );
      if (Number(discountCount) === 0) {
        await pool.query(`
          INSERT IGNORE INTO promotion_product_discounts
            (product_id, normal_discount_percent, flash_sale_discount_percent, is_flash_sale)
          SELECT
            p.id,
            CASE WHEN MOD(p.id, 3) = 1 THEN 7 WHEN MOD(p.id, 4) = 3 THEN 5 ELSE 0 END,
            CASE MOD(p.id, 4)
              WHEN 1 THEN 12
              WHEN 2 THEN 9
              WHEN 3 THEN 14
              ELSE 8
            END,
            1
          FROM products p
        `);
      }

      const [[{ bannerCount }]] = await pool.query(
        'SELECT COUNT(*) AS bannerCount FROM banner_slides'
      );
      if (Number(bannerCount) === 0) {
        await pool.query(`
          INSERT INTO banner_slides (title, subtitle, image_url, link_url, sort_order, is_active)
          VALUES
            ('Laptop Gaming Hiệu Năng Cao', 'Trang bị RTX Series, màn hình 144Hz+ chiến game & đồ họa mượt mà', 'https://images.unsplash.com/photo-1603302576837-37561b2e2302?w=1400', '', 1, 1),
            ('Ultrabook Văn Phòng Mỏng Nhẹ', 'Thiết kế tinh tế, pin bền bỉ cả ngày cho học tập & doanh nhân', 'https://images.unsplash.com/photo-1588872657578-7efd1f1555ed?w=1400', '', 2, 1),
            ('MacBook & Studio Sáng Tạo', 'Màn hình chuẩn màu, hiệu năng vượt trội, bảo hành chính hãng 24T', 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=1400', '', 3, 1)
        `);
      }
    })().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}

function isFlashSaleActive(settings, discountMap = null) {
  if (!settings || Number(settings.flash_sale_enabled) !== 1) return false;
  if (settings.flash_sale_end_at) {
    const endTime = new Date(settings.flash_sale_end_at).getTime();
    if (!Number.isFinite(endTime) || endTime <= Date.now()) {
      return false;
    }
  }
  if (discountMap) {
    let hasEligible = false;
    for (const row of discountMap.values()) {
      if (Number(row.is_flash_sale) === 1 && Number(row.flash_sale_discount_percent) > 0) {
        hasEligible = true;
        break;
      }
    }
    if (!hasEligible) return false;
  }
  return true;
}

function computeVariantDiscountPercent({ discountRow, variantIndex = 0, flashSaleActive = false }) {
  const normalPct = Math.max(0, Math.min(90, Number(discountRow?.normal_discount_percent || 0)));
  const flashPct =
    flashSaleActive && Number(discountRow?.is_flash_sale) === 1
      ? Math.max(0, Math.min(90, Number(discountRow?.flash_sale_discount_percent || 0)))
      : 0;

  const basePct = Math.max(normalPct, flashPct);
  if (basePct <= 0) return 0;

  return Math.min(90, basePct + (Number(variantIndex || 0) % 3));
}

function calculateDiscountedPrice(baseVariantPrice, discountPercent) {
  const price = Number(baseVariantPrice || 0);
  const pct = Number(discountPercent || 0);
  if (!Number.isFinite(price) || price <= 0 || pct <= 0) {
    return {
      finalPrice: price,
      originalPrice: null,
      discountPercent: 0,
    };
  }
  const rawDiscounted = (price * (100 - pct)) / 100;
  const rounded = Math.max(1000, Math.round(rawDiscounted / 1000) * 1000);
  if (rounded >= price) {
    return {
      finalPrice: price,
      originalPrice: null,
      discountPercent: 0,
    };
  }
  return {
    finalPrice: rounded,
    originalPrice: price,
    discountPercent: pct,
  };
}

async function getPromotionState() {
  await ensurePromotionsSchema();
  const [[settingsRows], [discountRows]] = await Promise.all([
    pool.query(
      "SELECT id, flash_sale_enabled, flash_sale_title, DATE_FORMAT(flash_sale_end_at, '%Y-%m-%dT%H:%i:%s') AS flash_sale_end_at FROM promotion_settings WHERE id = 1 LIMIT 1"
    ),
    pool.query(
      'SELECT product_id, normal_discount_percent, flash_sale_discount_percent, is_flash_sale FROM promotion_product_discounts'
    ),
  ]);

  const settings = settingsRows[0] || {
    id: 1,
    flash_sale_enabled: 0,
    flash_sale_title: 'FLASH SALE HÔM NAY',
    flash_sale_end_at: null,
  };
  const discountMap = new Map(discountRows.map((row) => [Number(row.product_id), row]));
  const flashSaleActive = isFlashSaleActive(settings, discountMap);

  return {
    settings,
    discountMap,
    flashSaleActive,
  };
}

async function getPublicPromotions() {
  const { settings, flashSaleActive } = await getPromotionState();
  const [banners] = await pool.query(
    'SELECT id, title, subtitle, image_url, link_url, sort_order FROM banner_slides WHERE is_active = 1 ORDER BY sort_order ASC, id ASC'
  );

  return {
    flashSale: {
      enabled: Number(settings.flash_sale_enabled) === 1,
      active: flashSaleActive,
      title: settings.flash_sale_title || 'FLASH SALE HÔM NAY',
      endAt: settings.flash_sale_end_at || null,
    },
    banners,
  };
}

async function getAdminPromotions() {
  const { settings, discountMap, flashSaleActive } = await getPromotionState();
  const [[products], [banners]] = await Promise.all([
    pool.query(
      'SELECT id, name, brand, base_price, status FROM products ORDER BY id DESC'
    ),
    pool.query(
      'SELECT id, title, subtitle, image_url, link_url, sort_order, is_active FROM banner_slides ORDER BY sort_order ASC, id ASC'
    ),
  ]);

  const productDiscounts = products.map((product) => {
    const row = discountMap.get(Number(product.id));
    return {
      productId: product.id,
      name: product.name,
      brand: product.brand,
      basePrice: Number(product.base_price || 0),
      status: Number(product.status),
      normalDiscountPercent: Number(row?.normal_discount_percent || 0),
      flashSaleDiscountPercent: Number(row?.flash_sale_discount_percent || 0),
      isFlashSale: Number(row?.is_flash_sale || 0) === 1,
    };
  });

  return {
    flashSale: {
      enabled: Number(settings.flash_sale_enabled) === 1,
      active: flashSaleActive,
      title: settings.flash_sale_title || 'FLASH SALE HÔM NAY',
      endAt: settings.flash_sale_end_at || null,
    },
    productDiscounts,
    banners,
  };
}

async function updateFlashSaleConfig({ enabled, title, endAt, productDiscounts = [] }) {
  await ensurePromotionsSchema();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const cleanTitle = String(title || 'FLASH SALE HÔM NAY').trim().slice(0, 150) || 'FLASH SALE HÔM NAY';
    const cleanEndAt = endAt ? String(endAt).trim().replace('T', ' ').slice(0, 19) : null;

    await conn.query(
      `UPDATE promotion_settings
       SET flash_sale_enabled = ?, flash_sale_title = ?, flash_sale_end_at = ?
       WHERE id = 1`,
      [enabled ? 1 : 0, cleanTitle, cleanEndAt]
    );

    if (Array.isArray(productDiscounts)) {
      for (const item of productDiscounts) {
        const productId = Number(item.productId);
        if (!Number.isInteger(productId) || productId <= 0) continue;
        const normalPct = Math.max(0, Math.min(90, Math.round(Number(item.normalDiscountPercent || 0))));
        const flashPct = Math.max(0, Math.min(90, Math.round(Number(item.flashSaleDiscountPercent || 0))));
        const isFlash = item.isFlashSale ? 1 : 0;

        await conn.query(
          `INSERT INTO promotion_product_discounts
             (product_id, normal_discount_percent, flash_sale_discount_percent, is_flash_sale)
           VALUES (?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             normal_discount_percent = VALUES(normal_discount_percent),
             flash_sale_discount_percent = VALUES(flash_sale_discount_percent),
             is_flash_sale = VALUES(is_flash_sale)`,
          [productId, normalPct, flashPct, isFlash]
        );
      }
    }

    await conn.commit();
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }

  return getAdminPromotions();
}

async function createBannerSlide({ title, subtitle, imageUrl, linkUrl, sortOrder = 0, isActive = 1 }) {
  await ensurePromotionsSchema();
  const [res] = await pool.query(
    `INSERT INTO banner_slides (title, subtitle, image_url, link_url, sort_order, is_active)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      title ? String(title).trim().slice(0, 150) : null,
      subtitle ? String(subtitle).trim().slice(0, 255) : null,
      String(imageUrl).trim(),
      linkUrl ? String(linkUrl).trim().slice(0, 500) : null,
      Number.isFinite(Number(sortOrder)) ? Math.round(Number(sortOrder)) : 0,
      isActive ? 1 : 0,
    ]
  );
  return { id: res.insertId };
}

async function updateBannerSlide(id, { title, subtitle, imageUrl, linkUrl, sortOrder = 0, isActive = 1 }) {
  await ensurePromotionsSchema();
  const [res] = await pool.query(
    `UPDATE banner_slides
     SET title = ?, subtitle = ?, image_url = ?, link_url = ?, sort_order = ?, is_active = ?
     WHERE id = ?`,
    [
      title ? String(title).trim().slice(0, 150) : null,
      subtitle ? String(subtitle).trim().slice(0, 255) : null,
      String(imageUrl).trim(),
      linkUrl ? String(linkUrl).trim().slice(0, 500) : null,
      Number.isFinite(Number(sortOrder)) ? Math.round(Number(sortOrder)) : 0,
      isActive ? 1 : 0,
      id,
    ]
  );
  return res.affectedRows > 0;
}

async function deleteBannerSlide(id) {
  await ensurePromotionsSchema();
  const [res] = await pool.query('DELETE FROM banner_slides WHERE id = ?', [id]);
  return res.affectedRows > 0;
}

async function getVariantFinalPrice(executor, productId, variantId, basePrice, promoStateArg = null) {
  const promoState = promoStateArg || (await getPromotionState());
  const discountRow = promoState.discountMap.get(Number(productId));
  if (!discountRow) return Number(basePrice || 0);

  const [siblings] = await executor.query(
    'SELECT id FROM product_variants WHERE product_id = ? AND status = 1 ORDER BY id ASC',
    [productId]
  );
  const idx = Math.max(0, siblings.findIndex((s) => Number(s.id) === Number(variantId)));
  const pct = computeVariantDiscountPercent({
    discountRow,
    variantIndex: idx,
    flashSaleActive: promoState.flashSaleActive,
  });
  return calculateDiscountedPrice(basePrice, pct).finalPrice;
}

module.exports = {
  ensurePromotionsSchema,
  isFlashSaleActive,
  computeVariantDiscountPercent,
  calculateDiscountedPrice,
  getVariantFinalPrice,
  getPromotionState,
  getPublicPromotions,
  getAdminPromotions,
  updateFlashSaleConfig,
  createBannerSlide,
  updateBannerSlide,
  deleteBannerSlide,
};
