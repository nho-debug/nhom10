import React, { useEffect, useState } from 'react';
import { authApi } from '../services/shopApi';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^(0|\+84)[0-9]{9,10}$/;

function formatCountdown(totalSeconds) {
  const safe = Math.max(0, Number(totalSeconds) || 0);
  const mins = String(Math.floor(safe / 60)).padStart(2, '0');
  const secs = String(safe % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

export default function AuthModal({ isOpen, onClose, onLoginSuccess }) {
  const [mode, setMode] = useState('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [gender, setGender] = useState(0);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [fieldErrors, setFieldErrors] = useState({});
  const [errorMsg, setErrorMsg] = useState('');
  const [warningMsg, setWarningMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [lockSeconds, setLockSeconds] = useState(0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (lockSeconds <= 0) return undefined;
    const timer = setInterval(() => {
      setLockSeconds((prev) => {
        if (prev <= 1) {
          setErrorMsg('');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [lockSeconds]);

  if (!isOpen) return null;

  const clearFeedback = () => {
    setFieldErrors({});
    setErrorMsg('');
    setWarningMsg('');
    setSuccessMsg('');
  };

  const clearFieldError = (field) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    clearFeedback();
    setPassword('');
    setConfirmPassword('');
    setShowPassword(false);
    setShowConfirmPassword(false);
  };

  const validateClientForm = () => {
    const errors = {};
    const trimmedEmail = email.trim();

    if (!trimmedEmail) {
      errors.email = 'Vui lòng nhập email.';
    } else if (!EMAIL_REGEX.test(trimmedEmail)) {
      errors.email = 'Email không đúng định dạng (VD: ten@domain.com).';
    }

    if (!password) {
      errors.password = 'Vui lòng nhập mật khẩu.';
    } else if (mode === 'register') {
      if (!password.trim() || password.length < 6) {
        errors.password = 'Mật khẩu phải có ít nhất 6 ký tự.';
      } else if (password.length > 100) {
        errors.password = 'Mật khẩu tối đa 100 ký tự.';
      }
    }

    if (mode === 'register') {
      const trimmedName = fullName.trim();
      const normalizedPhone = phone.trim().replace(/[\s.-]+/g, '');
      const trimmedAddress = address.trim();

      if (!trimmedName) {
        errors.fullName = 'Vui lòng nhập họ và tên.';
      } else if (trimmedName.length < 2 || trimmedName.length > 120) {
        errors.fullName = 'Họ và tên phải từ 2 đến 120 ký tự.';
      }

      if (!normalizedPhone) {
        errors.phone = 'Vui lòng nhập số điện thoại.';
      } else if (!PHONE_REGEX.test(normalizedPhone)) {
        errors.phone = 'Số điện thoại phải bắt đầu bằng 0 hoặc +84 (10-11 chữ số).';
      }

      if (!trimmedAddress) {
        errors.address = 'Vui lòng nhập địa chỉ.';
      } else if (trimmedAddress.length < 2 || trimmedAddress.length > 255) {
        errors.address = 'Địa chỉ phải từ 2 đến 255 ký tự.';
      }

      if (![0, 1, 2].includes(Number(gender))) {
        errors.gender = 'Vui lòng chọn giới tính hợp lệ.';
      }

      if (!confirmPassword) {
        errors.confirmPassword = 'Vui lòng nhập xác nhận mật khẩu.';
      } else if (password !== confirmPassword) {
        errors.confirmPassword = 'Mật khẩu xác nhận không khớp.';
      }
    }

    return errors;
  };

  const handleConfirmPasswordChange = (val) => {
    setConfirmPassword(val);
    setErrorMsg('');
    if (val && password && val !== password) {
      setFieldErrors((prev) => ({ ...prev, confirmPassword: 'Mật khẩu xác nhận không khớp.' }));
    } else {
      clearFieldError('confirmPassword');
    }
  };

  const handlePasswordChange = (val) => {
    setPassword(val);
    setErrorMsg('');
    clearFieldError('password');
    if (mode === 'register' && confirmPassword) {
      if (val !== confirmPassword) {
        setFieldErrors((prev) => ({ ...prev, confirmPassword: 'Mật khẩu xác nhận không khớp.' }));
      } else {
        clearFieldError('confirmPassword');
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    clearFeedback();

    if (mode === 'login' && lockSeconds > 0) {
      setErrorMsg(`Tài khoản đang bị tạm khóa. Vui lòng thử lại sau ${formatCountdown(lockSeconds)}.`);
      return;
    }

    const clientErrors = validateClientForm();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      const firstError = Object.values(clientErrors)[0];
      setErrorMsg(firstError);
      return;
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await authApi.login({
          email: email.trim(),
          password,
          rememberMe,
        });
        const payload = res?.data?.data;
        if (!payload?.token || !payload?.user) {
          setErrorMsg('Phản hồi đăng nhập không hợp lệ từ máy chủ. Vui lòng thử lại.');
          return;
        }
        setLockSeconds(0);
        setPassword('');
        onLoginSuccess({
          token: payload.token,
          user: payload.user,
          rememberMe: Boolean(payload.rememberMe ?? rememberMe),
        });
        onClose();
      } else {
        await authApi.register({
          fullName: fullName.trim(),
          email: email.trim(),
          phone: phone.trim().replace(/[\s.-]+/g, ''),
          address: address.trim(),
          gender: Number(gender),
          password,
          confirmPassword,
        });
        setMode('login');
        setFieldErrors({});
        setPassword('');
        setConfirmPassword('');
        setShowPassword(false);
        setShowConfirmPassword(false);
        setSuccessMsg('Đăng ký tài khoản thành công! Vui lòng đăng nhập.');
      }
    } catch (err) {
      const responseData = err.response?.data;
      const apiErrors = Array.isArray(responseData?.errors) ? responseData.errors : [];

      if (apiErrors.length > 0) {
        const mappedFields = {};
        for (const item of apiErrors) {
          if (item?.field && item?.message && !mappedFields[item.field]) {
            mappedFields[item.field] = item.message;
          }
        }
        if (Object.keys(mappedFields).length > 0) {
          setFieldErrors(mappedFields);
        }

        const lockItem = apiErrors.find((item) => item?.code === 'ACCOUNT_LOCKED');
        const attemptItem = apiErrors.find((item) => item?.code === 'INVALID_CREDENTIALS');

        if (err.response?.status === 429 || lockItem) {
          const remaining = Number(lockItem?.lockRemainingSeconds || 300);
          setLockSeconds(remaining);
          setErrorMsg(
            responseData?.message ||
              'Bạn đã nhập sai mật khẩu quá 5 lần. Tài khoản tạm khóa 5 phút.'
          );
          return;
        }

        if (attemptItem && typeof attemptItem.remainingAttempts === 'number') {
          setWarningMsg(
            responseData?.message ||
              `Cảnh báo: Sai mật khẩu ${attemptItem.failedAttempts}/${attemptItem.maxAttempts} lần. Còn ${attemptItem.remainingAttempts} lần thử trước khi bị khóa 5 phút.`
          );
          return;
        }
      }

      if (!err.response) {
        setErrorMsg('Không thể kết nối tới máy chủ. Vui lòng kiểm tra kết nối và thử lại.');
      } else {
        setErrorMsg(responseData?.message || 'Thao tác thất bại, vui lòng kiểm tra lại thông tin.');
      }
    } finally {
      setLoading(false);
    }
  };

  const inputClass = (field) =>
    `w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 ${
      fieldErrors[field]
        ? 'border-red-500 focus:ring-red-200 bg-red-50/40'
        : 'border-slate-300 focus:ring-blue-200 focus:border-blue-500'
    }`;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-md w-full max-h-[92vh] overflow-y-auto p-6 shadow-xl">
        <div className="flex items-center justify-between border-b pb-3">
          <div className="flex gap-4 font-bold text-sm">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`pb-1 border-b-2 transition ${
                mode === 'login' ? 'text-blue-600 border-blue-600' : 'text-slate-400 border-transparent hover:text-slate-600'
              }`}
            >
              Đăng nhập
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`pb-1 border-b-2 transition ${
                mode === 'register' ? 'text-blue-600 border-blue-600' : 'text-slate-400 border-transparent hover:text-slate-600'
              }`}
            >
              Đăng ký
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-800 text-sm font-medium"
          >
            Đóng
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-3">
          {successMsg && (
            <div
              role="status"
              className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 font-medium"
            >
              {successMsg}
            </div>
          )}

          {lockSeconds > 0 && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-300 text-xs text-red-800 space-y-1"
            >
              <div className="font-semibold">Tài khoản đang bị tạm khóa đăng nhập</div>
              <div>{errorMsg || 'Bạn đã nhập sai mật khẩu 5 lần liên tiếp.'}</div>
              <div className="font-mono font-bold text-red-700">
                Thời gian mở khóa còn lại: {formatCountdown(lockSeconds)}
              </div>
            </div>
          )}

          {lockSeconds <= 0 && warningMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-amber-50 border border-amber-300 text-xs text-amber-900 font-medium"
            >
              {warningMsg}
            </div>
          )}

          {lockSeconds <= 0 && errorMsg && (
            <div
              role="alert"
              className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium"
            >
              {errorMsg}
            </div>
          )}

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Họ và tên <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                name="fullName"
                placeholder="Nguyễn Văn A"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  setErrorMsg('');
                  clearFieldError('fullName');
                }}
                className={inputClass('fullName')}
              />
              {fieldErrors.fullName && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.fullName}</p>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Email <span className="text-red-500">*</span>
            </label>
            <input
              type="email"
              name="email"
              placeholder="email@example.com"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setErrorMsg('');
                setWarningMsg('');
                clearFieldError('email');
              }}
              className={inputClass('email')}
            />
            {fieldErrors.email && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>
            )}
          </div>

          {mode === 'register' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Số điện thoại <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="tel"
                    name="phone"
                    placeholder="0912345678"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      setErrorMsg('');
                      clearFieldError('phone');
                    }}
                    className={inputClass('phone')}
                  />
                  {fieldErrors.phone && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.phone}</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Giới tính <span className="text-red-500">*</span>
                  </label>
                  <select
                    name="gender"
                    value={gender}
                    onChange={(e) => {
                      setGender(Number(e.target.value));
                      setErrorMsg('');
                      clearFieldError('gender');
                    }}
                    className={inputClass('gender')}
                  >
                    <option value={1}>Nam</option>
                    <option value={2}>Nữ</option>
                    <option value={0}>Khác</option>
                  </select>
                  {fieldErrors.gender && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.gender}</p>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Địa chỉ <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  name="address"
                  placeholder="Số nhà, đường, quận/huyện, tỉnh/thành"
                  value={address}
                  onChange={(e) => {
                    setAddress(e.target.value);
                    setErrorMsg('');
                    clearFieldError('address');
                  }}
                  className={inputClass('address')}
                />
                {fieldErrors.address && (
                  <p className="mt-1 text-xs text-red-600">{fieldErrors.address}</p>
                )}
              </div>
            </>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Mật khẩu <span className="text-red-500">*</span>
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                name="password"
                placeholder={mode === 'register' ? 'Ít nhất 6 ký tự' : 'Nhập mật khẩu'}
                value={password}
                onChange={(e) => handlePasswordChange(e.target.value)}
                className={`${inputClass('password')} pr-14`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-500 hover:text-slate-800"
              >
                {showPassword ? 'Ẩn' : 'Hiện'}
              </button>
            </div>
            {fieldErrors.password && (
              <p className="mt-1 text-xs text-red-600">{fieldErrors.password}</p>
            )}
          </div>

          {mode === 'register' && (
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Xác nhận mật khẩu <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  name="confirmPassword"
                  placeholder="Nhập lại mật khẩu"
                  value={confirmPassword}
                  onChange={(e) => handleConfirmPasswordChange(e.target.value)}
                  className={`${inputClass('confirmPassword')} pr-14`}
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-500 hover:text-slate-800"
                >
                  {showConfirmPassword ? 'Ẩn' : 'Hiện'}
                </button>
              </div>
              {fieldErrors.confirmPassword && (
                <p className="mt-1 text-xs text-red-600">{fieldErrors.confirmPassword}</p>
              )}
            </div>
          )}

          {mode === 'login' && (
            <div className="flex items-center justify-between pt-1">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Ghi nhớ phiên đăng nhập</span>
              </label>
              <span className="text-[11px] text-slate-400">Hỗ trợ Khách hàng &amp; Admin</span>
            </div>
          )}

          <button
            type="submit"
            disabled={loading || (mode === 'login' && lockSeconds > 0)}
            className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition"
          >
            {loading
              ? 'Đang xử lý...'
              : mode === 'login'
              ? lockSeconds > 0
                ? `Tạm khóa (${formatCountdown(lockSeconds)})`
                : 'Đăng nhập ngay'
              : 'Tạo tài khoản'}
          </button>
        </form>
      </div>
    </div>
  );
}
