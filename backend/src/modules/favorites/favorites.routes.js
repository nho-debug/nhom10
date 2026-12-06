const express = require('express');
const { authMiddleware } = require('../../middlewares/authMiddleware');
const { sendSuccess } = require('../../utils/response');
const favoritesService = require('./favorites.service');

const router = express.Router();

router.use(authMiddleware);

router.get('/', async (req, res, next) => {
  try {
    const items = await favoritesService.getFavorites(req.user.id);
    return sendSuccess(res, {
      message: 'Lấy danh sách yêu thích thành công',
      data: items,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/', async (req, res, next) => {
  try {
    const result = await favoritesService.addFavorite(req.user.id, req.body.productId);
    return sendSuccess(res, {
      status: 201,
      message: 'Đã thêm sản phẩm vào danh sách yêu thích',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/toggle', async (req, res, next) => {
  try {
    const result = await favoritesService.toggleFavorite(req.user.id, req.body.productId);
    return sendSuccess(res, {
      message: result.isFavorite
        ? 'Đã thêm sản phẩm vào danh sách yêu thích'
        : 'Đã bỏ sản phẩm khỏi danh sách yêu thích',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
});

router.delete('/:productId', async (req, res, next) => {
  try {
    const result = await favoritesService.removeFavorite(req.user.id, req.params.productId);
    return sendSuccess(res, {
      message: 'Đã xóa sản phẩm khỏi danh sách yêu thích',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
