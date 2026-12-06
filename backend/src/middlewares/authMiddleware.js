const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { getCache } = require('../config/redis');
const pool = require('../config/db');
const { sendError } = require('../utils/response');

async function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

  if (!token) {
    return sendError(res, { status: 401, message: 'Vui lòng đăng nhập để tiếp tục' });
  }

  try {
    const decoded = jwt.verify(token, env.jwt.secret);
    const revoked = await getCache(`auth:revoked:${token}`);
    if (revoked) {
      return sendError(res, { status: 401, message: 'Phiên đăng nhập đã đăng xuất, vui lòng đăng nhập lại' });
    }

    req.user = decoded;
    return next();
  } catch {
    return sendError(res, { status: 401, message: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn' });
  }
}

async function adminMiddleware(req, res, next) {
  if (!req.user || req.user.role !== 'ADMIN' || !Number.isInteger(Number(req.user.id)) || Number(req.user.id) <= 0) {
    return sendError(res, { status: 403, message: 'Bạn không có quyền truy cập chức năng quản trị' });
  }
  try {
    const [users] = await pool.query('SELECT role, is_active FROM users WHERE id = ? LIMIT 1', [Number(req.user.id)]);
    if (!users.length || users[0].role !== 'ADMIN' || Number(users[0].is_active) !== 1) {
      return sendError(res, { status: 403, message: 'Tài khoản hiện không có quyền quản trị hoặc đã bị vô hiệu hóa.' });
    }
    return next();
  } catch (err) {
    return next(err);
  }
}

async function optionalAuthMiddleware(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  if (!token) {
    return next();
  }

  try {
    const decoded = jwt.verify(token, env.jwt.secret);
    const revoked = await getCache(`auth:revoked:${token}`);
    if (!revoked) {
      req.user = decoded;
    }
  } catch {
    // Guest checkout remains allowed if optional token is expired/invalid
  }
  return next();
}

module.exports = {
  authMiddleware,
  adminMiddleware,
  optionalAuthMiddleware,
};
