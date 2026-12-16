const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const env = require('../../config/env');
const { client: redisClient, getCache, setCache } = require('../../config/redis');
const authRepository = require('./auth.repository');

const MAX_LOGIN_ATTEMPTS = 5;
const LOCK_DURATION_MINUTES = 5;
const LOCK_DURATION_SECONDS = LOCK_DURATION_MINUTES * 60;
const ATTEMPT_WINDOW_SECONDS = 15 * 60;
const BCRYPT_SALT_ROUNDS = 10;

// In-memory fallback used only when Redis is unavailable for unknown-email throttling
const memoryAttempts = new Map();

function createHttpError(status, message, errors = []) {
  const err = new Error(message);
  err.status = status;
  err.errors = errors;
  return err;
}

function formatPublicUser(user) {
  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    gender: user.gender ?? 0,
    address: user.address ?? null,
  };
}

function formatLockDuration(seconds) {
  const safeSeconds = Math.max(1, Math.ceil(Number(seconds) || 0));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  if (mins > 0 && secs > 0) {
    return `${mins} phút ${secs} giây`;
  }
  if (mins > 0) {
    return `${mins} phút`;
  }
  return `${secs} giây`;
}

function isRedisReady() {
  return Boolean(redisClient && redisClient.isOpen && redisClient.isReady);
}

function getAttemptKey(email) {
  return `auth:login:attempts:${email}`;
}

function getLockKey(email) {
  return `auth:login:lock:${email}`;
}

async function setRedisLoginState(email, attempts, isLocked) {
  if (isRedisReady()) {
    try {
      if (isLocked) {
        const unlockAt = Date.now() + LOCK_DURATION_SECONDS * 1000;
        await setCache(getLockKey(email), { unlockAt }, LOCK_DURATION_SECONDS);
        await setCache(getAttemptKey(email), { attempts }, LOCK_DURATION_SECONDS);
      } else {
        await setCache(getAttemptKey(email), { attempts }, ATTEMPT_WINDOW_SECONDS);
      }
      return;
    } catch {
      // Fall back to in-memory map if Redis fails mid-request
    }
  }

  memoryAttempts.set(email, {
    attempts,
    unlockAt: isLocked ? Date.now() + LOCK_DURATION_SECONDS * 1000 : null,
    expiresAt: Date.now() + ATTEMPT_WINDOW_SECONDS * 1000,
  });
}

async function getRedisOrMemoryLockState(email) {
  if (isRedisReady()) {
    try {
      const lockData = await getCache(getLockKey(email));
      if (lockData && lockData.unlockAt > Date.now()) {
        return {
          isLocked: true,
          remainingSeconds: Math.ceil((lockData.unlockAt - Date.now()) / 1000),
          attempts: MAX_LOGIN_ATTEMPTS,
        };
      }
      const attemptData = await getCache(getAttemptKey(email));
      return {
        isLocked: false,
        remainingSeconds: 0,
        attempts: Number(attemptData?.attempts || 0),
      };
    } catch {
      // Fall through to memory map
    }
  }

  const entry = memoryAttempts.get(email);
  if (!entry) {
    return { isLocked: false, remainingSeconds: 0, attempts: 0 };
  }
  if (entry.unlockAt && entry.unlockAt > Date.now()) {
    return {
      isLocked: true,
      remainingSeconds: Math.ceil((entry.unlockAt - Date.now()) / 1000),
      attempts: MAX_LOGIN_ATTEMPTS,
    };
  }
  if (entry.expiresAt <= Date.now() || (entry.unlockAt && entry.unlockAt <= Date.now())) {
    memoryAttempts.delete(email);
    return { isLocked: false, remainingSeconds: 0, attempts: 0 };
  }
  return {
    isLocked: false,
    remainingSeconds: 0,
    attempts: Number(entry.attempts || 0),
  };
}

async function clearLoginState(email) {
  memoryAttempts.delete(email);
  if (isRedisReady()) {
    try {
      await redisClient.del([getAttemptKey(email), getLockKey(email)]);
    } catch {
      // Ignore Redis cleanup failure
    }
  }
}

function buildLockedError(remainingSeconds, justLocked = false) {
  const durationText = formatLockDuration(remainingSeconds);
  const message = justLocked
    ? `Bạn đã nhập sai mật khẩu liên tiếp ${MAX_LOGIN_ATTEMPTS} lần. Tài khoản đã bị tạm khóa đăng nhập trong ${LOCK_DURATION_MINUTES} phút.`
    : `Tài khoản đang bị tạm khóa do nhập sai mật khẩu quá ${MAX_LOGIN_ATTEMPTS} lần. Vui lòng thử lại sau ${durationText}.`;

  return createHttpError(429, message, [
    {
      field: 'password',
      code: 'ACCOUNT_LOCKED',
      message,
      failedAttempts: MAX_LOGIN_ATTEMPTS,
      remainingAttempts: 0,
      maxAttempts: MAX_LOGIN_ATTEMPTS,
      lockRemainingSeconds: Math.max(1, Math.ceil(remainingSeconds)),
    },
  ]);
}

function buildInvalidCredentialsError(nextAttempts) {
  const remainingAttempts = Math.max(0, MAX_LOGIN_ATTEMPTS - nextAttempts);
  const message =
    `Email hoặc mật khẩu không chính xác. Cảnh báo: Bạn đã nhập sai ${nextAttempts}/${MAX_LOGIN_ATTEMPTS} lần, ` +
    `còn ${remainingAttempts} lần thử trước khi bị tạm khóa ${LOCK_DURATION_MINUTES} phút.`;

  return createHttpError(401, message, [
    {
      field: 'password',
      code: 'INVALID_CREDENTIALS',
      message,
      failedAttempts: nextAttempts,
      remainingAttempts,
      maxAttempts: MAX_LOGIN_ATTEMPTS,
    },
  ]);
}

/**
 * Register a new customer account with securely hashed password.
 * @param {object} input
 * @returns {Promise<object>}
 */
async function register({ fullName, email, phone, address, gender, password }) {
  const exists = await authRepository.existsByEmail(email);
  if (exists) {
    throw createHttpError(409, 'Email đã tồn tại trong hệ thống', [
      { field: 'email', message: 'Email đã được đăng ký, vui lòng sử dụng email khác' },
    ]);
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
  const insertedId = await authRepository.createCustomer({
    fullName,
    email,
    phone,
    passwordHash,
    gender,
    address,
  });

  return {
    id: insertedId,
    fullName,
    email,
    phone,
    address,
    gender,
    role: 'CUSTOMER',
  };
}

/**
 * Authenticate user credentials, enforce 5-attempt / 5-minute lockout, and issue JWT.
 * @param {object} input
 * @returns {Promise<object>}
 */
async function login({ email, password, rememberMe = false }) {
  const user = await authRepository.findByEmail(email);

  if (!user) {
    const state = await getRedisOrMemoryLockState(email);
    if (state.isLocked) {
      throw buildLockedError(state.remainingSeconds, false);
    }

    const nextAttempts = state.attempts + 1;
    const shouldLock = nextAttempts >= MAX_LOGIN_ATTEMPTS;
    await setRedisLoginState(email, shouldLock ? MAX_LOGIN_ATTEMPTS : nextAttempts, shouldLock);

    if (shouldLock) {
      throw buildLockedError(LOCK_DURATION_SECONDS, true);
    }
    throw buildInvalidCredentialsError(nextAttempts);
  }

  if (!user.is_active) {
    throw createHttpError(403, 'Tài khoản của bạn đã bị khóa hoặc vô hiệu hóa', [
      { field: 'email', code: 'ACCOUNT_DISABLED', message: 'Tài khoản đã bị khóa' },
    ]);
  }

  const dbLockRemaining = Number(user.lock_remaining_seconds || 0);
  const isDbLocked = Boolean(user.locked_until) && dbLockRemaining > 0;
  if (isDbLocked) {
    throw buildLockedError(dbLockRemaining, false);
  }

  const isPasswordMatch = await bcrypt.compare(password, user.password_hash);
  if (!isPasswordMatch) {
    // Reset expired lock counter cleanly before counting a new cycle
    const lockExpired = Boolean(user.locked_until) && dbLockRemaining <= 0;
    const currentAttempts = lockExpired ? 0 : Number(user.failed_login_attempts || 0);
    const nextAttempts = currentAttempts + 1;
    const shouldLock = nextAttempts >= MAX_LOGIN_ATTEMPTS;

    await authRepository.recordFailedAttempt(
      user.id,
      shouldLock ? MAX_LOGIN_ATTEMPTS : nextAttempts,
      shouldLock ? LOCK_DURATION_MINUTES : 0
    );
    await setRedisLoginState(email, shouldLock ? MAX_LOGIN_ATTEMPTS : nextAttempts, shouldLock);

    if (shouldLock) {
      throw buildLockedError(LOCK_DURATION_SECONDS, true);
    }
    throw buildInvalidCredentialsError(nextAttempts);
  }

  await authRepository.resetLoginAttempts(user.id);
  await clearLoginState(email);

  const expiresIn = rememberMe ? '30d' : '1d';
  const token = jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      fullName: user.full_name,
    },
    env.jwt.secret,
    { expiresIn }
  );

  return {
    token,
    expiresIn,
    rememberMe: Boolean(rememberMe),
    user: formatPublicUser(user),
  };
}

/**
 * Retrieve active authenticated user profile.
 * @param {number} userId
 * @returns {Promise<object>}
 */
async function getProfile(userId) {
  const user = await authRepository.findPublicById(userId);
  if (!user) {
    throw createHttpError(404, 'Không tìm thấy người dùng');
  }
  if (!user.is_active) {
    throw createHttpError(403, 'Tài khoản của bạn đã bị khóa hoặc vô hiệu hóa');
  }
  return formatPublicUser(user);
}

async function updateProfile(userId, profile) {
  const current = await authRepository.findPublicById(userId);
  if (!current || !current.is_active) throw createHttpError(403, 'Tài khoản không khả dụng.');
  if (await authRepository.emailExistsForAnotherUser(profile.email, userId)) {
    throw createHttpError(409, 'Email này đã được sử dụng bởi tài khoản khác.', [
      { field: 'email', message: 'Vui lòng sử dụng email khác.' },
    ]);
  }
  try {
    const updated = await authRepository.updateProfile(userId, profile);
    if (!updated) throw createHttpError(404, 'Không tìm thấy tài khoản để cập nhật.');
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') throw createHttpError(409, 'Email này đã được sử dụng bởi tài khoản khác.');
    throw error;
  }
  return getProfile(userId);
}

async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await authRepository.findPasswordHashById(userId);
  if (!user || !user.is_active) throw createHttpError(403, 'Tài khoản không khả dụng.');
  if (!(await bcrypt.compare(currentPassword, user.password_hash))) {
    throw createHttpError(400, 'Mật khẩu hiện tại không chính xác.', [
      { field: 'currentPassword', message: 'Kiểm tra lại mật khẩu hiện tại.' },
    ]);
  }
  if (await bcrypt.compare(newPassword, user.password_hash)) {
    throw createHttpError(422, 'Mật khẩu mới phải khác mật khẩu hiện tại.', [
      { field: 'newPassword', message: 'Hãy chọn mật khẩu mới khác mật khẩu hiện tại.' },
    ]);
  }
  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
  const updated = await authRepository.updatePasswordHash(userId, passwordHash);
  if (!updated) throw createHttpError(404, 'Không tìm thấy tài khoản để cập nhật mật khẩu.');
}

/**
 * Revoke current JWT token in Redis until expiration (best-effort when Redis is available).
 * @param {string|null} token
 * @returns {Promise<void>}
 */
async function logout(token) {
  if (!token || !isRedisReady()) return;
  try {
    const decoded = jwt.decode(token);
    const nowSec = Math.floor(Date.now() / 1000);
    const ttl = decoded?.exp ? Math.max(1, decoded.exp - nowSec) : 86400;
    await setCache(`auth:revoked:${token}`, { revokedAt: Date.now() }, ttl);
  } catch {
    // Ignore revoke errors on logout
  }
}

module.exports = {
  register,
  login,
  getProfile,
  updateProfile,
  changePassword,
  logout,
  MAX_LOGIN_ATTEMPTS,
  LOCK_DURATION_MINUTES,
  LOCK_DURATION_SECONDS,
};
