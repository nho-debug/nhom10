const express = require('express');
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const { authMiddleware, adminMiddleware } = require('../../middlewares/authMiddleware');
const { sendSuccess, sendError } = require('../../utils/response');

const router = express.Router();
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MIME_EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const imageBody = express.raw({ type: ['image/jpeg', 'image/png', 'image/webp'], limit: MAX_IMAGE_BYTES });

function matchesImageSignature(buffer, mime) {
  if (mime === 'image/jpeg') return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (mime === 'image/png') return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (mime === 'image/webp') return buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
  return false;
}

router.post('/product-image', authMiddleware, adminMiddleware, imageBody, async (req, res, next) => {
  try {
    const mime = req.headers['content-type'];
    if (!MIME_EXTENSIONS[mime]) {
      return sendError(res, { status: 415, message: 'Định dạng ảnh không được hỗ trợ. Vui lòng chọn JPG, PNG hoặc WEBP.' });
    }
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      return sendError(res, { status: 422, message: 'Tệp ảnh trống hoặc không hợp lệ.' });
    }
    if (!matchesImageSignature(req.body, mime)) {
      return sendError(res, { status: 422, message: 'Nội dung tệp không khớp định dạng ảnh đã chọn.' });
    }

    const filename = `${crypto.randomUUID()}.${MIME_EXTENSIONS[mime]}`;
    const uploadDir = path.join(__dirname, '..', '..', '..', 'uploads');
    await fs.mkdir(uploadDir, { recursive: true });
    await fs.writeFile(path.join(uploadDir, filename), req.body, { flag: 'wx' });
    return sendSuccess(res, { status: 201, message: 'Tải ảnh lên thành công.', data: { url: `/uploads/${filename}` } });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
