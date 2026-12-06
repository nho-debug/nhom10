function sendSuccess(res, { status = 200, message = 'Thanh cong', data = null, meta = undefined } = {}) {
  const payload = {
    success: true,
    message,
    data,
  };
  if (meta !== undefined) {
    payload.meta = meta;
  }
  return res.status(status).json(payload);
}

function sendError(res, { status = 400, message = 'Du lieu khong hop le', errors = [] } = {}) {
  return res.status(status).json({
    success: false,
    message,
    errors,
  });
}

module.exports = {
  sendSuccess,
  sendError,
};
