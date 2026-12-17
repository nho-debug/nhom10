const pool = require('../../config/db');
const { getCache, setCache, delCacheByPrefix } = require('../../config/redis');
const { buildProductListCacheKey, expandUsageTerms, stripVietnamese } = require('./products.validation');
const promotionsService = require('../promotions/promotions.service');

const PRODUCT_LIST_CACHE_TTL = 180;
const FILTER_OPTIONS_CACHE_TTL = 600;
const FEATURED_CACHE_TTL = 180;

const FEATURED_CACHE_KEY = 'products:featured:home';
const FILTER_OPTIONS_CACHE_KEY = 'filters:products:options:v2';

function toSlug(str) {
  return stripVietnamese(str)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

async function invalidateCatalogCaches() {
  await Promise.all([
    delCacheByPrefix('products:'),
    delCacheByPrefix('categories:'),
    delCacheByPrefix('filters:'),
  ]);
}

/**
 * Build SQL WHERE clause and parameter list for product search/filtering.
 * Always restricts to active products (p.status = 1).
 * @param {object} filters
 * @returns {{ whereClause: string, params: Array }}
 */
function buildSearchWhereClause(filters) {
  const where = ['p.status = 1'];
  const params = [];

  if (filters.keyword) {
    where.push(
      '(p.name LIKE ? OR p.brand LIKE ? OR p.usage_type LIKE ? OR pv.cpu LIKE ? OR pv.ram LIKE ? OR pv.ssd LIKE ? OR pv.gpu LIKE ?)'
    );
    const kw = `%${filters.keyword}%`;
    params.push(kw, kw, kw, kw, kw, kw, kw);
  }

  if (filters.brand) {
    where.push('LOWER(p.brand) = LOWER(?)');
    params.push(filters.brand);
  }

  if (filters.categoryId !== null) {
    where.push('p.category_id = ?');
    params.push(filters.categoryId);
  }

  if (filters.usageType) {
    const terms = expandUsageTerms(filters.usageType);
    const usageConditions = terms.map(() => '(LOWER(COALESCE(p.usage_type, "")) LIKE LOWER(?) OR LOWER(COALESCE(c.name, "")) LIKE LOWER(?))');
    where.push(`(${usageConditions.join(' OR ')})`);
    for (const term of terms) {
      const likeTerm = `%${term}%`;
      params.push(likeTerm, likeTerm);
    }
  }

  if (filters.cpu) {
    where.push('LOWER(pv.cpu) LIKE LOWER(?)');
    params.push(`%${filters.cpu}%`);
  }

  if (filters.ram) {
    where.push('LOWER(pv.ram) LIKE LOWER(?)');
    params.push(`%${filters.ram}%`);
  }

  if (filters.ssd) {
    where.push('LOWER(pv.ssd) LIKE LOWER(?)');
    params.push(`%${filters.ssd}%`);
  }

  if (filters.vga) {
    where.push('LOWER(COALESCE(pv.gpu, "")) LIKE LOWER(?)');
    params.push(`%${filters.vga}%`);
  }

  if (filters.screen) {
    where.push('LOWER(COALESCE(pv.screen, "")) LIKE LOWER(?)');
    params.push(`%${filters.screen}%`);
  }

  if (filters.minPrice !== null) {
    where.push('COALESCE(pv.price, p.base_price) >= ?');
    params.push(filters.minPrice);
  }

  if (filters.maxPrice !== null) {
    where.push('COALESCE(pv.price, p.base_price) <= ?');
    params.push(filters.maxPrice);
  }

  if (filters.featuredOnly) {
    where.push('p.is_featured = 1');
  }

  return {
    whereClause: `WHERE ${where.join(' AND ')}`,
    params,
  };
}

function getOrderByClause(sort) {
  switch (sort) {
    case 'price_asc':
      return 'effective_price ASC, p.id DESC';
    case 'price_desc':
      return 'effective_price DESC, p.id DESC';
    case 'bestseller':
      return 'sold_count DESC, p.is_featured DESC, p.id DESC';
    case 'newest':
      return 'p.created_at DESC, p.id DESC';
    case 'discount':
      return 'discount_percent DESC, p.is_featured DESC, p.id DESC';
    case 'featured':
    default:
      return 'p.is_featured DESC, sold_count DESC, p.id DESC';
  }
}

/**
 * Search and paginate active products with Redis caching.
 * @param {object} filters
 * @returns {Promise<{ data: Array, meta: object }>}
 */
async function listProducts(filters) {
  const cacheKey = buildProductListCacheKey(filters);
  const cached = await getCache(cacheKey);
  if (cached) {
    return cached;
  }

  const { whereClause, params } = buildSearchWhereClause(filters);

  const [countRows] = await pool.query(
    `SELECT COUNT(DISTINCT p.id) AS total
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN product_variants pv ON pv.product_id = p.id AND pv.status = 1
     ${whereClause}`,
    params
  );

  const total = Number(countRows[0]?.total || 0);
  const orderBy = getOrderByClause(filters.sort);

  const [rows] = await pool.query(
    `SELECT
       p.id, p.category_id, c.name AS category_name, p.name, p.slug, p.brand, p.usage_type,
       p.base_price, p.original_price, p.warranty_months, p.thumbnail_url,
       p.description, p.is_featured, p.status, p.created_at,
       MIN(COALESCE(pv.price, p.base_price)) AS effective_price,
       COALESCE(SUM(pv.stock_quantity), 0) AS total_stock,
       COALESCE(sales.sold_count, 0) AS sold_count,
       CASE
         WHEN p.original_price IS NOT NULL AND p.original_price > MIN(COALESCE(pv.price, p.base_price))
         THEN ROUND(((p.original_price - MIN(COALESCE(pv.price, p.base_price))) / p.original_price) * 100)
         ELSE 0
       END AS discount_percent,
       SUBSTRING_INDEX(
         GROUP_CONCAT(CONCAT_WS(' / ', pv.cpu, pv.ram, pv.ssd, pv.gpu, pv.screen) ORDER BY pv.id ASC SEPARATOR '||'),
         '||',
         1
       ) AS main_spec
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     LEFT JOIN product_variants pv ON pv.product_id = p.id AND pv.status = 1
     LEFT JOIN (
       SELECT od.product_id, COALESCE(SUM(od.quantity), 0) AS sold_count
       FROM order_details od
       JOIN orders o ON o.id = od.order_id AND o.order_status <> 'CANCELLED'
       GROUP BY od.product_id
     ) sales ON sales.product_id = p.id
     ${whereClause}
     GROUP BY p.id
     ORDER BY ${orderBy}
     LIMIT ? OFFSET ?`,
    [...params, filters.limit, filters.offset]
  );

  const promoState = await promotionsService.getPromotionState();
  const productIds = rows.map((r) => r.id);
  const variantsByProduct = new Map();
  if (productIds.length > 0) {
    const [variantRows] = await pool.query(
      `SELECT id, product_id, price
       FROM product_variants
       WHERE product_id IN (${productIds.map(() => '?').join(',')}) AND status = 1
       ORDER BY id ASC`,
      productIds
    );
    for (const vr of variantRows) {
      if (!variantsByProduct.has(vr.product_id)) variantsByProduct.set(vr.product_id, []);
      variantsByProduct.get(vr.product_id).push(vr);
    }
  }

  const enrichedRows = rows.map((row) => {
    const prodVariants = variantsByProduct.get(row.id) || [];
    const discountRow = promoState.discountMap.get(Number(row.id));

    if (prodVariants.length > 0) {
      const pricedVariants = prodVariants.map((v, idx) => {
        const pct = promotionsService.computeVariantDiscountPercent({
          discountRow,
          variantIndex: idx,
          flashSaleActive: promoState.flashSaleActive,
        });
        return promotionsService.calculateDiscountedPrice(v.price, pct);
      });
      pricedVariants.sort((a, b) => a.finalPrice - b.finalPrice);
      const best = pricedVariants[0];
      return {
        ...row,
        effective_price: best.finalPrice,
        original_price: best.originalPrice,
        discount_percent: best.discountPercent,
      };
    }

    const fallbackPct = promotionsService.computeVariantDiscountPercent({
      discountRow,
      variantIndex: 0,
      flashSaleActive: promoState.flashSaleActive,
    });
    const priced = promotionsService.calculateDiscountedPrice(row.base_price, fallbackPct);
    return {
      ...row,
      effective_price: priced.finalPrice,
      original_price: priced.originalPrice,
      discount_percent: priced.discountPercent,
    };
  });

  if (filters.sort === 'discount') {
    enrichedRows.sort(
      (a, b) =>
        Number(b.discount_percent || 0) - Number(a.discount_percent || 0) ||
        Number(b.is_featured || 0) - Number(a.is_featured || 0) ||
        Number(b.id) - Number(a.id)
    );
  } else if (filters.sort === 'price_asc') {
    enrichedRows.sort((a, b) => Number(a.effective_price) - Number(b.effective_price) || Number(b.id) - Number(a.id));
  } else if (filters.sort === 'price_desc') {
    enrichedRows.sort((a, b) => Number(b.effective_price) - Number(a.effective_price) || Number(b.id) - Number(a.id));
  }

  const payload = {
    data: enrichedRows,
    meta: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / filters.limit)),
    },
  };

  await setCache(cacheKey, payload, PRODUCT_LIST_CACHE_TTL);
  return payload;
}

/**
 * Retrieve homepage showcase sections (featured, bestsellers, flash sale) for active products.
 * @returns {Promise<object>}
 */
async function getHomepageShowcase() {
  const cached = await getCache(FEATURED_CACHE_KEY);
  if (cached) {
    return cached;
  }

  const [featuredRes, bestsellerRes, flashSaleRes] = await Promise.all([
    listProducts({
      page: 1,
      limit: 8,
      offset: 0,
      keyword: null,
      brand: null,
      categoryId: null,
      usageType: null,
      minPrice: null,
      maxPrice: null,
      cpu: null,
      ram: null,
      ssd: null,
      vga: null,
      screen: null,
      sort: 'featured',
      featuredOnly: true,
    }),
    listProducts({
      page: 1,
      limit: 4,
      offset: 0,
      keyword: null,
      brand: null,
      categoryId: null,
      usageType: null,
      minPrice: null,
      maxPrice: null,
      cpu: null,
      ram: null,
      ssd: null,
      vga: null,
      screen: null,
      sort: 'bestseller',
      featuredOnly: false,
    }),
    listProducts({
      page: 1,
      limit: 4,
      offset: 0,
      keyword: null,
      brand: null,
      categoryId: null,
      usageType: null,
      minPrice: null,
      maxPrice: null,
      cpu: null,
      ram: null,
      ssd: null,
      vga: null,
      screen: null,
      sort: 'discount',
      featuredOnly: false,
    }),
  ]);

  const showcase = {
    featured: featuredRes.data,
    bestsellers: bestsellerRes.data,
    flashSale: flashSaleRes.data.filter((p) => Number(p.discount_percent || 0) > 0),
  };

  await setCache(FEATURED_CACHE_KEY, showcase, FEATURED_CACHE_TTL);
  return showcase;
}

/**
 * Aggregate popular filter options from active products/variants/categories with Redis caching.
 * @returns {Promise<object>}
 */
async function getFilterOptions() {
  const cached = await getCache(FILTER_OPTIONS_CACHE_KEY);
  if (cached) {
    return cached;
  }

  const [brandRows, variantRows, categoryRows, priceRows] = await Promise.all([
    pool.query(
      `SELECT p.brand, COUNT(*) AS product_count
       FROM products p
       WHERE p.status = 1 AND p.brand IS NOT NULL AND p.brand <> ''
       GROUP BY p.brand
       ORDER BY product_count DESC, p.brand ASC`
    ),
    pool.query(
      `SELECT DISTINCT pv.cpu, pv.ram, pv.ssd, pv.gpu, pv.screen
       FROM product_variants pv
       JOIN products p ON p.id = pv.product_id
       WHERE p.status = 1 AND pv.status = 1`
    ),
    pool.query(
      `SELECT c.id, c.name, c.slug, c.brand, COUNT(p.id) AS product_count
       FROM categories c
       LEFT JOIN products p ON p.category_id = c.id AND p.status = 1
       GROUP BY c.id
       ORDER BY c.id ASC`
    ),
    pool.query(
      `SELECT
         COALESCE(MIN(COALESCE(pv.price, p.base_price)), 0) AS min_price,
         COALESCE(MAX(COALESCE(pv.price, p.base_price)), 0) AS max_price
       FROM products p
       LEFT JOIN product_variants pv ON pv.product_id = p.id AND pv.status = 1
       WHERE p.status = 1`
    ),
  ]);

  const uniqueClean = (arr) =>
    [...new Set(arr.map((item) => String(item || '').trim()).filter(Boolean))].sort((a, b) =>
      a.localeCompare(b, 'vi')
    );

  const variants = variantRows[0] || [];
  const options = {
    brands: (brandRows[0] || []).map((r) => ({ name: r.brand, count: Number(r.product_count) })),
    categories: categoryRows[0] || [],
    usageTypes: ['Văn phòng', 'Gaming', 'Đồ họa', 'Mỏng nhẹ'],
    cpus: uniqueClean(variants.map((v) => v.cpu)),
    rams: uniqueClean(variants.map((v) => v.ram)),
    ssds: uniqueClean(variants.map((v) => v.ssd)),
    vgas: uniqueClean(variants.map((v) => v.gpu)),
    screens: uniqueClean(variants.map((v) => v.screen)),
    priceRange: {
      min: Number(priceRows[0]?.[0]?.min_price || 0),
      max: Number(priceRows[0]?.[0]?.max_price || 0),
    },
  };

  await setCache(FILTER_OPTIONS_CACHE_KEY, options, FILTER_OPTIONS_CACHE_TTL);
  return options;
}

/**
 * Fetch product detail with category name, variants, and image album.
 * Returns null for products that do not exist or are not available to storefront customers.
 * @param {number} productId
 * @returns {Promise<object|null>}
 */
async function getProductDetail(productId) {
  const [products] = await pool.query(
    `SELECT p.*, c.name AS category_name
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.id = ? AND p.status = 1
     LIMIT 1`,
    [productId]
  );
  if (products.length === 0) {
    return null;
  }

  const product = products[0];
  const [variants] = await pool.query(
    'SELECT * FROM product_variants WHERE product_id = ? ORDER BY status DESC, id ASC',
    [productId]
  );
  const [dbImages] = await pool.query(
    'SELECT id, image_url, sort_order FROM product_images WHERE product_id = ? ORDER BY sort_order ASC, id ASC',
    [productId]
  );

  const images = [...dbImages];
  if (product.thumbnail_url && !images.some((img) => img.image_url === product.thumbnail_url)) {
    images.unshift({ id: 0, image_url: product.thumbnail_url, sort_order: -1 });
  }

  const promoState = await promotionsService.getPromotionState();
  const discountRow = promoState.discountMap.get(Number(product.id));
  let activeIdx = 0;
  const enrichedVariants = variants.map((v) => {
    const isActive = Number(v.status) !== 0;
    const idx = isActive ? activeIdx++ : 0;
    const pct = isActive
      ? promotionsService.computeVariantDiscountPercent({
          discountRow,
          variantIndex: idx,
          flashSaleActive: promoState.flashSaleActive,
        })
      : 0;
    const priced = promotionsService.calculateDiscountedPrice(v.price, pct);
    return {
      ...v,
      list_price: Number(v.price),
      price: priced.finalPrice,
      original_price: priced.originalPrice,
      discount_percent: priced.discountPercent,
    };
  });

  const activeVariants = enrichedVariants.filter((v) => Number(v.status) !== 0);
  const totalStock = activeVariants.reduce((sum, v) => sum + Math.max(0, Number(v.stock_quantity || 0)), 0);
  const cheapestVariant =
    activeVariants.length > 0
      ? [...activeVariants].sort((a, b) => Number(a.price) - Number(b.price))[0]
      : null;
  const effectivePrice = cheapestVariant ? Number(cheapestVariant.price) : Number(product.base_price || 0);

  return {
    ...product,
    effective_price: effectivePrice,
    original_price: cheapestVariant ? cheapestVariant.original_price : null,
    discount_percent: cheapestVariant ? cheapestVariant.discount_percent : 0,
    total_stock: totalStock,
    variants: enrichedVariants,
    images,
  };
}

/**
 * Retrieve 2-3 products side-by-side for specification and price comparison.
 * @param {number[]} productIds
 * @returns {Promise<Array>}
 */
async function compareProducts(productIds) {
  const placeholders = productIds.map(() => '?').join(', ');
  const [products] = await pool.query(
    `SELECT p.*, c.name AS category_name
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.id IN (${placeholders}) AND p.status = 1`,
    productIds
  );

  if (products.length === 0) {
    return [];
  }

  const [variants] = await pool.query(
    `SELECT * FROM product_variants WHERE product_id IN (${placeholders}) ORDER BY status DESC, id ASC`,
    productIds
  );

  const variantsByProduct = new Map();
  for (const v of variants) {
    if (!variantsByProduct.has(v.product_id)) {
      variantsByProduct.set(v.product_id, []);
    }
    variantsByProduct.get(v.product_id).push(v);
  }

  const promoState = await promotionsService.getPromotionState();
  const productMap = new Map(products.map((p) => [p.id, p]));
  return productIds
    .map((id) => productMap.get(id))
    .filter(Boolean)
    .map((product) => {
      const rawVariants = variantsByProduct.get(product.id) || [];
      const discountRow = promoState.discountMap.get(Number(product.id));
      let activeIdx = 0;
      const prodVariants = rawVariants.map((v) => {
        const isActive = Number(v.status) !== 0;
        const idx = isActive ? activeIdx++ : 0;
        const pct = isActive
          ? promotionsService.computeVariantDiscountPercent({
              discountRow,
              variantIndex: idx,
              flashSaleActive: promoState.flashSaleActive,
            })
          : 0;
        const priced = promotionsService.calculateDiscountedPrice(v.price, pct);
        return {
          ...v,
          list_price: Number(v.price),
          price: priced.finalPrice,
          original_price: priced.originalPrice,
          discount_percent: priced.discountPercent,
        };
      });
      const activeVariants = prodVariants.filter((v) => Number(v.status) !== 0);
      const defaultVariant = activeVariants[0] || prodVariants[0] || null;
      const totalStock = activeVariants.reduce((sum, v) => sum + Math.max(0, Number(v.stock_quantity || 0)), 0);
      const cheapest = activeVariants.length > 0 ? [...activeVariants].sort((a, b) => Number(a.price) - Number(b.price))[0] : null;
      const effectivePrice = cheapest ? Number(cheapest.price) : Number(product.base_price || 0);

      return {
        ...product,
        effective_price: effectivePrice,
        original_price: cheapest ? cheapest.original_price : null,
        discount_percent: cheapest ? cheapest.discount_percent : 0,
        total_stock: totalStock,
        defaultVariant,
        variants: prodVariants,
      };
    });
}

async function syncProductBasePrice(executor, productId) {
  const [rows] = await executor.query(
    `SELECT MIN(price) AS min_price
     FROM product_variants
     WHERE product_id = ? AND status = 1`,
    [productId]
  );
  const minPrice = rows[0]?.min_price;
  if (minPrice !== null && minPrice !== undefined) {
    await executor.query('UPDATE products SET base_price = ? WHERE id = ?', [Number(minPrice), productId]);
    return Number(minPrice);
  }
  return null;
}

module.exports = {
  toSlug,
  invalidateCatalogCaches,
  syncProductBasePrice,
  listProducts,
  getHomepageShowcase,
  getFilterOptions,
  getProductDetail,
  compareProducts,
};
