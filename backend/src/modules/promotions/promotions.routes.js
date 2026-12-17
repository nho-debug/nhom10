const express = require('express');
const { authMiddleware, adminMiddleware } = require('../../middlewares/authMiddleware');
const { sendSuccess, sendError } = require('../../utils/response');
const promotionsService = require('./promotions.service');
const productsService = require('../products/products.service');

const router = express.Router();

router.get('/public', async (req, res, next) => {
  try {
    const data = await promotionsService.getPublicPromotions();
    return sendSuccess(res, { data });
  } catch (err) {
    return next(err);
  }
});

router.get('/admin', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const data = await promotionsService.getAdminPromotions();
    return sendSuccess(res, { data });
  } catch (err) {
    return next(err);
  }
});

router.put('/admin/flash-sale', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const { enabled, title, endAt, productDiscounts } = req.body || {};
    if (endAt) {
      const parsed = new Date(endAt);
      if (Number.isNaN(parsed.getTime())) {
        return sendError(res, { status: 422, message: 'Thời gian kết thúc Săn sale không hợp lệ.' });
      }
    }
    const data = await promotionsService.updateFlashSaleConfig({
      enabled: Boolean(enabled),
      title,
      endAt: endAt || null,
      productDiscounts,
    });
    await productsService.invalidateCatalogCaches();
    return sendSuccess(res, { message: 'Cập nhật cấu hình Săn sale thành công.', data });
  } catch (err) {
    return next(err);
  }
});

router.post('/admin/banners', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const { title, subtitle, imageUrl, linkUrl, sortOrder, isActive } = req.body || {};
    if (!imageUrl || !String(imageUrl).trim() || String(imageUrl).trim().length > 500) {
      return sendError(res, { status: 422, message: 'Vui lòng nhập URL ảnh banner hợp lệ (tối đa 500 ký tự).' });
    }
    const created = await promotionsService.createBannerSlide({
      title,
      subtitle,
      imageUrl,
      linkUrl,
      sortOrder,
      isActive: isActive !== undefined ? Boolean(isActive) : true,
    });
    return sendSuccess(res, { status: 201, message: 'Thêm ảnh banner thành công.', data: created });
  } catch (err) {
    return next(err);
  }
});

router.put('/admin/banners/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return sendError(res, { status: 400, message: 'Mã banner không hợp lệ.' });
    }
    const { title, subtitle, imageUrl, linkUrl, sortOrder, isActive } = req.body || {};
    if (!imageUrl || !String(imageUrl).trim() || String(imageUrl).trim().length > 500) {
      return sendError(res, { status: 422, message: 'Vui lòng nhập URL ảnh banner hợp lệ (tối đa 500 ký tự).' });
    }
    const updated = await promotionsService.updateBannerSlide(id, {
      title,
      subtitle,
      imageUrl,
      linkUrl,
      sortOrder,
      isActive: isActive !== undefined ? Boolean(isActive) : true,
    });
    if (!updated) {
      return sendError(res, { status: 404, message: 'Không tìm thấy banner.' });
    }
    return sendSuccess(res, { message: 'Cập nhật banner thành công.', data: { id } });
  } catch (err) {
    return next(err);
  }
});

router.delete('/admin/banners/:id', authMiddleware, adminMiddleware, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return sendError(res, { status: 400, message: 'Mã banner không hợp lệ.' });
    }
    const deleted = await promotionsService.deleteBannerSlide(id);
    if (!deleted) {
      return sendError(res, { status: 404, message: 'Không tìm thấy banner.' });
    }
    return sendSuccess(res, { message: 'Đã xóa banner.' });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
