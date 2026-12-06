const USAGE_ALIASES = {
  'van phong': ['van phong', 'văn phòng', 'hoc sinh', 'học sinh'],
  'gaming': ['gaming', 'choi game', 'chơi game'],
  'do hoa': ['do hoa', 'đồ họa', 'ky thuat', 'kỹ thuật'],
  'mong nhe': ['mong nhe', 'mỏng nhẹ'],
};

function stripVietnamese(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

function parseOptionalNonNegativeNumber(rawVal, fieldName, label) {
  if (rawVal === undefined || rawVal === null || String(rawVal).trim() === '') {
    return { value: null, error: null };
  }
  const parsed = Number(rawVal);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return {
      value: null,
      error: { field: fieldName, message: `${label} phải là số không âm hợp lệ` },
    };
  }
  return { value: parsed, error: null };
}

/**
 * Validate and normalize product search/filter query parameters.
 * @param {object} query
 * @returns {{ isValid: boolean, errors: Array<{field: string, message: string}>, filters: object }}
 */
function validateProductQuery(query = {}) {
  const errors = [];

  let page = 1;
  if (query.page !== undefined && String(query.page).trim() !== '') {
    const parsedPage = Number(query.page);
    if (!Number.isInteger(parsedPage) || parsedPage < 1) {
      errors.push({ field: 'page', message: 'Trang (page) phải là số nguyên lớn hơn hoặc bằng 1' });
    } else {
      page = parsedPage;
    }
  }

  let limit = 12;
  if (query.limit !== undefined && String(query.limit).trim() !== '') {
    const parsedLimit = Number(query.limit);
    if (!Number.isInteger(parsedLimit) || parsedLimit <= 0) {
      errors.push({ field: 'limit', message: 'Số lượng mỗi trang (limit) phải là số nguyên dương' });
    } else {
      limit = Math.min(50, parsedLimit);
    }
  }

  const { value: minPrice, error: minErr } = parseOptionalNonNegativeNumber(
    query.minPrice,
    'minPrice',
    'Giá tối thiểu'
  );
  if (minErr) errors.push(minErr);

  const { value: maxPrice, error: maxErr } = parseOptionalNonNegativeNumber(
    query.maxPrice,
    'maxPrice',
    'Giá tối đa'
  );
  if (maxErr) errors.push(maxErr);

  if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
    errors.push({
      field: 'priceRange',
      message: 'Giá tối thiểu (minPrice) không được lớn hơn giá tối đa (maxPrice)',
    });
  }

  let categoryId = null;
  if (query.categoryId !== undefined && String(query.categoryId).trim() !== '') {
    const parsedCategoryId = Number(query.categoryId);
    if (!Number.isInteger(parsedCategoryId) || parsedCategoryId <= 0) {
      errors.push({ field: 'categoryId', message: 'Mã danh mục (categoryId) không hợp lệ' });
    } else {
      categoryId = parsedCategoryId;
    }
  }

  const cleanText = (val) => {
    const s = String(val ?? '').trim();
    return s || null;
  };

  const brandRaw = cleanText(query.brand);
  const brand = brandRaw && !['tất cả', 'tat ca', 'all'].includes(brandRaw.toLowerCase()) ? brandRaw : null;

  const usageRaw = cleanText(query.usageType || query.usage);
  const usageType =
    usageRaw && !['tất cả', 'tat ca', 'all'].includes(usageRaw.toLowerCase()) ? usageRaw : null;

  const allowedSorts = new Set(['featured', 'bestseller', 'price_asc', 'price_desc', 'newest', 'discount']);
  const sortRaw = cleanText(query.sort);
  const sort = sortRaw && allowedSorts.has(sortRaw) ? sortRaw : 'featured';

  const featuredOnly = String(query.featured ?? '') === '1' || String(query.featured ?? '') === 'true';

  return {
    isValid: errors.length === 0,
    errors,
    filters: {
      page,
      limit,
      offset: (page - 1) * limit,
      keyword: cleanText(query.keyword),
      brand,
      categoryId,
      usageType,
      minPrice,
      maxPrice,
      cpu: cleanText(query.cpu),
      ram: cleanText(query.ram),
      ssd: cleanText(query.ssd),
      vga: cleanText(query.vga || query.gpu),
      screen: cleanText(query.screen),
      sort,
      featuredOnly,
    },
  };
}

/**
 * Build deterministic cache key from normalized filter object.
 * @param {object} filters
 * @returns {string}
 */
function buildProductListCacheKey(filters) {
  const ordered = Object.keys(filters)
    .filter((k) => k !== 'offset' && filters[k] !== null && filters[k] !== false)
    .sort()
    .reduce((acc, k) => {
      acc[k] = filters[k];
      return acc;
    }, {});
  return `products:list:${JSON.stringify(ordered)}`;
}

/**
 * Expand usage type into normalized search terms matching seed/DB variants.
 * @param {string} usageType
 * @returns {string[]}
 */
function expandUsageTerms(usageType) {
  const normalized = stripVietnamese(usageType);
  return USAGE_ALIASES[normalized] || [String(usageType).trim()];
}

module.exports = {
  validateProductQuery,
  buildProductListCacheKey,
  expandUsageTerms,
  stripVietnamese,
};
