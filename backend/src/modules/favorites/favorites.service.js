const favoritesRepository = require('./favorites.repository');

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function parseProductId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    throw createHttpError(400, 'Mã sản phẩm không hợp lệ');
  }
  return id;
}

async function getFavorites(userId) {
  return favoritesRepository.listByUser(userId);
}

async function addFavorite(userId, rawProductId) {
  const productId = parseProductId(rawProductId);
  const product = await favoritesRepository.findProductById(productId);
  if (!product) {
    throw createHttpError(404, 'Không tìm thấy sản phẩm');
  }

  await favoritesRepository.add(userId, productId);
  const items = await favoritesRepository.listByUser(userId);
  return {
    productId,
    isFavorite: true,
    items,
  };
}

async function removeFavorite(userId, rawProductId) {
  const productId = parseProductId(rawProductId);
  await favoritesRepository.remove(userId, productId);
  const items = await favoritesRepository.listByUser(userId);
  return {
    productId,
    isFavorite: false,
    items,
  };
}

async function toggleFavorite(userId, rawProductId) {
  const productId = parseProductId(rawProductId);
  const product = await favoritesRepository.findProductById(productId);
  if (!product) {
    throw createHttpError(404, 'Không tìm thấy sản phẩm');
  }

  const already = await favoritesRepository.exists(userId, productId);
  if (already) {
    await favoritesRepository.remove(userId, productId);
  } else {
    await favoritesRepository.add(userId, productId);
  }

  const items = await favoritesRepository.listByUser(userId);
  return {
    productId,
    isFavorite: !already,
    items,
  };
}

module.exports = {
  getFavorites,
  addFavorite,
  removeFavorite,
  toggleFavorite,
};
