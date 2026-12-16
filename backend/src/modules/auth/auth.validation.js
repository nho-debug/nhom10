const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^(0|\+84)[0-9]{9,10}$/;
const ALLOWED_GENDERS = new Set([0, 1, 2]);
const MIN_PASSWORD_LENGTH = 6;
const MAX_PASSWORD_LENGTH = 100;

/**
 * Normalize phone number by removing spaces, dots, and hyphens.
 * @param {unknown} rawPhone
 * @returns {string}
 */
function normalizePhone(rawPhone) {
  return String(rawPhone ?? '')
    .trim()
    .replace(/[\s.-]+/g, '');
}

/**
 * Validate and sanitize user registration payload.
 * @param {object} body
 * @returns {{ isValid: boolean, errors: Array<{field: string, message: string}>, sanitized: object }}
 */
function validateRegisterInput(body = {}) {
  const errors = [];

  const fullName = String(body.fullName ?? '').trim();
  const email = String(body.email ?? '').trim().toLowerCase();
  const phone = normalizePhone(body.phone);
  const address = String(body.address ?? '').trim();
  const rawGender = body.gender === undefined || body.gender === null || body.gender === '' ? 0 : Number(body.gender);
  const password = body.password === undefined || body.password === null ? '' : String(body.password);
  const confirmPassword =
    body.confirmPassword === undefined || body.confirmPassword === null ? '' : String(body.confirmPassword);

  if (!fullName) {
    errors.push({ field: 'fullName', message: 'Họ và tên không được để trống' });
  } else if (fullName.length < 2 || fullName.length > 120) {
    errors.push({ field: 'fullName', message: 'Họ và tên phải từ 2 đến 120 ký tự' });
  }

  if (!email) {
    errors.push({ field: 'email', message: 'Email không được để trống' });
  } else if (!EMAIL_REGEX.test(email) || email.length > 150) {
    errors.push({ field: 'email', message: 'Email không đúng định dạng' });
  }

  if (!phone) {
    errors.push({ field: 'phone', message: 'Số điện thoại không được để trống' });
  } else if (!PHONE_REGEX.test(phone)) {
    errors.push({ field: 'phone', message: 'Số điện thoại phải bắt đầu bằng 0 hoặc +84 và gồm 10-11 chữ số' });
  }

  if (!address) {
    errors.push({ field: 'address', message: 'Địa chỉ không được để trống' });
  } else if (address.length < 2 || address.length > 255) {
    errors.push({ field: 'address', message: 'Địa chỉ phải từ 2 đến 255 ký tự' });
  }

  if (!Number.isInteger(rawGender) || !ALLOWED_GENDERS.has(rawGender)) {
    errors.push({ field: 'gender', message: 'Giới tính không hợp lệ (0: Khác, 1: Nam, 2: Nữ)' });
  }

  if (!password || !password.trim()) {
    errors.push({ field: 'password', message: 'Mật khẩu không được để trống' });
  } else if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    errors.push({
      field: 'password',
      message: `Mật khẩu phải có từ ${MIN_PASSWORD_LENGTH} đến ${MAX_PASSWORD_LENGTH} ký tự`,
    });
  }

  if (!confirmPassword) {
    errors.push({ field: 'confirmPassword', message: 'Vui lòng nhập xác nhận mật khẩu' });
  } else if (password !== confirmPassword) {
    errors.push({ field: 'confirmPassword', message: 'Mật khẩu xác nhận không khớp' });
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitized: {
      fullName,
      email,
      phone,
      address,
      gender: Number.isInteger(rawGender) && ALLOWED_GENDERS.has(rawGender) ? rawGender : 0,
      password,
    },
  };
}

/**
 * Validate and sanitize user login payload.
 * @param {object} body
 * @returns {{ isValid: boolean, errors: Array<{field: string, message: string}>, sanitized: object }}
 */
function validateLoginInput(body = {}) {
  const errors = [];

  const email = String(body.email ?? '').trim().toLowerCase();
  const password = body.password === undefined || body.password === null ? '' : String(body.password);
  const rememberMe = Boolean(body.rememberMe);

  if (!email) {
    errors.push({ field: 'email', message: 'Email không được để trống' });
  } else if (!EMAIL_REGEX.test(email)) {
    errors.push({ field: 'email', message: 'Email không đúng định dạng' });
  }

  if (!password) {
    errors.push({ field: 'password', message: 'Mật khẩu không được để trống' });
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitized: {
      email,
      password,
      rememberMe,
    },
  };
}

function validateProfileInput(body = {}) {
  const errors = [];
  const fullName = String(body.fullName ?? '').trim();
  const email = String(body.email ?? '').trim().toLowerCase();
  const phone = normalizePhone(body.phone);
  const address = String(body.address ?? '').trim();
  const gender = body.gender === '' || body.gender === null || body.gender === undefined ? 0 : Number(body.gender);

  if (fullName.length < 2 || fullName.length > 120) {
    errors.push({ field: 'fullName', message: 'Họ tên phải có từ 2 đến 120 ký tự.' });
  }
  if (!EMAIL_REGEX.test(email) || email.length > 150) {
    errors.push({ field: 'email', message: 'Email không đúng định dạng hoặc vượt quá 150 ký tự.' });
  }
  if (phone && !PHONE_REGEX.test(phone)) {
    errors.push({ field: 'phone', message: 'Số điện thoại cần bắt đầu bằng 0 hoặc +84 và gồm 10–11 chữ số.' });
  }
  if (address.length > 255) {
    errors.push({ field: 'address', message: 'Địa chỉ tối đa 255 ký tự.' });
  }
  if (!Number.isInteger(gender) || !ALLOWED_GENDERS.has(gender)) {
    errors.push({ field: 'gender', message: 'Vui lòng chọn giới tính hợp lệ.' });
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitized: { fullName, email, phone: phone || null, address: address || null, gender },
  };
}

function validateChangePasswordInput(body = {}) {
  const errors = [];
  const currentPassword = String(body.currentPassword ?? '');
  const newPassword = String(body.newPassword ?? '');
  const confirmPassword = String(body.confirmPassword ?? '');

  if (!currentPassword) errors.push({ field: 'currentPassword', message: 'Vui lòng nhập mật khẩu hiện tại.' });
  if (newPassword.length < 8 || newPassword.length > MAX_PASSWORD_LENGTH) {
    errors.push({ field: 'newPassword', message: 'Mật khẩu mới phải có từ 8 đến 100 ký tự.' });
  } else if (!/[a-z]/.test(newPassword) || !/[A-Z]/.test(newPassword) || !/[0-9]/.test(newPassword)) {
    errors.push({ field: 'newPassword', message: 'Mật khẩu mới cần có chữ hoa, chữ thường và chữ số.' });
  }
  if (newPassword !== confirmPassword) {
    errors.push({ field: 'confirmPassword', message: 'Mật khẩu xác nhận không khớp.' });
  }

  return {
    isValid: errors.length === 0,
    errors,
    sanitized: { currentPassword, newPassword },
  };
}

module.exports = {
  validateRegisterInput,
  validateLoginInput,
  validateProfileInput,
  validateChangePasswordInput,
  normalizePhone,
};
