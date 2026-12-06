const { sendSuccess, sendError } = require('../../utils/response');
const { validateRegisterInput, validateLoginInput } = require('./auth.validation');
const authService = require('./auth.service');

async function register(req, res, next) {
  try {
    const { isValid, errors, sanitized } = validateRegisterInput(req.body);
    if (!isValid) {
      return sendError(res, {
        status: 422,
        message: errors[0]?.message || 'Thông tin đăng ký chưa hợp lệ',
        errors,
      });
    }

    const user = await authService.register(sanitized);
    return sendSuccess(res, {
      status: 201,
      message: 'Đăng ký tài khoản thành công',
      data: user,
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const { isValid, errors, sanitized } = validateLoginInput(req.body);
    if (!isValid) {
      return sendError(res, {
        status: 422,
        message: errors[0]?.message || 'Vui lòng nhập đầy đủ email và mật khẩu hợp lệ',
        errors,
      });
    }

    const result = await authService.login(sanitized);
    return sendSuccess(res, {
      status: 200,
      message: 'Đăng nhập thành công',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

async function me(req, res, next) {
  try {
    const profile = await authService.getProfile(req.user.id);
    return sendSuccess(res, {
      status: 200,
      message: 'Lấy thông tin tài khoản thành công',
      data: profile,
    });
  } catch (err) {
    return next(err);
  }
}

async function logout(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
    await authService.logout(token);
    return sendSuccess(res, {
      status: 200,
      message: 'Đăng xuất thành công',
      data: null,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  login,
  me,
  logout,
};
