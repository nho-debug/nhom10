const { sendError } = require('../utils/response');

function errorHandler(err, req, res, next) {
  if (err.type === 'entity.too.large' || err.status === 413) {
    return sendError(res, { status: 413, message: 'Ảnh vượt quá giới hạn 15 MB. Vui lòng chọn ảnh nhỏ hơn.' });
  }
  if (err.type === 'entity.parse.failed') {
    return sendError(res, { status: 400, message: 'Dữ liệu gửi lên không hợp lệ.' });
  }
  const status = err.status || 500;
  const message = err.message || 'Loi he thong may chu';
  if (status >= 500) {
    console.error('[ServerError]', err);
  }
  return sendError(res, {
    status,
    message,
    errors: err.errors || [],
  });
}

module.exports = errorHandler;
