const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const { validateRegisterInput, validateLoginInput } = require('../src/modules/auth/auth.validation');
const authRepository = require('../src/modules/auth/auth.repository');
const authService = require('../src/modules/auth/auth.service');
const authController = require('../src/modules/auth/auth.controller');
const { authMiddleware, adminMiddleware } = require('../src/middlewares/authMiddleware');
const env = require('../src/config/env');

const express = require('express');
const authRoutes = require('../src/modules/auth/auth.routes');
const errorHandler = require('../src/middlewares/errorHandler');

function createMockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

test('validateRegisterInput accepts valid full registration data', () => {
  const result = validateRegisterInput({
    fullName: 'Nguyen Van A',
    email: 'UserA@Example.com ',
    phone: '0987-654-321',
    address: '299 Cau Giay, Ha Noi',
    gender: 1,
    password: 'Password@123',
    confirmPassword: 'Password@123',
  });

  assert.equal(result.isValid, true);
  assert.equal(result.errors.length, 0);
  assert.deepEqual(result.sanitized, {
    fullName: 'Nguyen Van A',
    email: 'usera@example.com',
    phone: '0987654321',
    address: '299 Cau Giay, Ha Noi',
    gender: 1,
    password: 'Password@123',
  });
});

test('validateRegisterInput rejects empty fields, invalid formats, and password mismatch', () => {
  const emptyRes = validateRegisterInput({});
  assert.equal(emptyRes.isValid, false);
  const emptyFields = emptyRes.errors.map((e) => e.field);
  assert.ok(emptyFields.includes('fullName'));
  assert.ok(emptyFields.includes('email'));
  assert.ok(emptyFields.includes('phone'));
  assert.ok(emptyFields.includes('address'));
  assert.ok(emptyFields.includes('password'));
  assert.ok(emptyFields.includes('confirmPassword'));

  const mismatchRes = validateRegisterInput({
    fullName: 'Nguyen Van B',
    email: 'bad-email',
    phone: '12345',
    address: 'Ha Noi',
    gender: 9,
    password: 'Password@123',
    confirmPassword: 'Password@999',
  });
  assert.equal(mismatchRes.isValid, false);
  assert.ok(mismatchRes.errors.some((e) => e.field === 'email'));
  assert.ok(mismatchRes.errors.some((e) => e.field === 'phone'));
  assert.ok(mismatchRes.errors.some((e) => e.field === 'gender'));
  assert.ok(mismatchRes.errors.some((e) => e.field === 'confirmPassword' && e.message.includes('không khớp')));
});

test('validateLoginInput validates email, password, and rememberMe boolean', () => {
  const invalid = validateLoginInput({ email: 'not-an-email', password: '' });
  assert.equal(invalid.isValid, false);
  assert.equal(invalid.errors.length, 2);

  const valid = validateLoginInput({ email: 'ADMIN@namthanh.vn', password: 'secret', rememberMe: true });
  assert.equal(valid.isValid, true);
  assert.equal(valid.sanitized.email, 'admin@namthanh.vn');
  assert.equal(valid.sanitized.rememberMe, true);
});

test('authService.register hashes password with bcrypt and rejects duplicate email', async (t) => {
  const origExists = authRepository.existsByEmail;
  const origCreate = authRepository.createCustomer;
  t.after(() => {
    authRepository.existsByEmail = origExists;
    authRepository.createCustomer = origCreate;
  });

  let createdPayload = null;
  authRepository.existsByEmail = async () => false;
  authRepository.createCustomer = async (payload) => {
    createdPayload = payload;
    return 42;
  };

  const user = await authService.register({
    fullName: 'Tran Thi C',
    email: 'tranc@namthanh.vn',
    phone: '0912345678',
    address: 'Ha Noi',
    gender: 2,
    password: 'Password@123',
  });

  assert.equal(user.id, 42);
  assert.equal(user.role, 'CUSTOMER');
  assert.notEqual(createdPayload.passwordHash, 'Password@123');
  assert.equal(await bcrypt.compare('Password@123', createdPayload.passwordHash), true);

  authRepository.existsByEmail = async () => true;
  await assert.rejects(
    () =>
      authService.register({
        fullName: 'Tran Thi C',
        email: 'tranc@namthanh.vn',
        phone: '0912345678',
        address: 'Ha Noi',
        gender: 2,
        password: 'Password@123',
      }),
    (err) => err.status === 409 && err.errors[0]?.field === 'email'
  );
});

test('authService.login warns on attempts 1-4, locks for 5 minutes on 5th wrong attempt, and blocks during lock', async (t) => {
  const origFind = authRepository.findByEmail;
  const origRecord = authRepository.recordFailedAttempt;
  const origReset = authRepository.resetLoginAttempts;
  t.after(() => {
    authRepository.findByEmail = origFind;
    authRepository.recordFailedAttempt = origRecord;
    authRepository.resetLoginAttempts = origReset;
  });

  const passwordHash = await bcrypt.hash('CorrectPass@123', 6);
  const dbUser = {
    id: 10,
    full_name: 'Test Customer',
    email: 'locktest@namthanh.vn',
    phone: '0987654321',
    password_hash: passwordHash,
    role: 'CUSTOMER',
    gender: 1,
    address: 'Ha Noi',
    is_active: 1,
    failed_login_attempts: 0,
    locked_until: null,
    lock_remaining_seconds: null,
  };

  authRepository.findByEmail = async () => ({ ...dbUser });
  authRepository.recordFailedAttempt = async (_id, attempts, lockMinutes) => {
    dbUser.failed_login_attempts = attempts;
    if (lockMinutes > 0) {
      dbUser.locked_until = new Date(Date.now() + lockMinutes * 60 * 1000);
      dbUser.lock_remaining_seconds = lockMinutes * 60;
    } else {
      dbUser.locked_until = null;
      dbUser.lock_remaining_seconds = null;
    }
  };
  authRepository.resetLoginAttempts = async () => {
    dbUser.failed_login_attempts = 0;
    dbUser.locked_until = null;
    dbUser.lock_remaining_seconds = null;
  };

  // Attempts 1 to 4 return 401 with explicit remaining attempt warnings
  for (let i = 1; i <= 4; i += 1) {
    await assert.rejects(
      () => authService.login({ email: dbUser.email, password: 'WrongPassword', rememberMe: false }),
      (err) =>
        err.status === 401 &&
        err.errors[0]?.failedAttempts === i &&
        err.errors[0]?.remainingAttempts === 5 - i &&
        err.message.includes(`${i}/5`)
    );
  }

  // Attempt 5 returns 429 and locks for 5 minutes
  await assert.rejects(
    () => authService.login({ email: dbUser.email, password: 'WrongPassword', rememberMe: false }),
    (err) =>
      err.status === 429 &&
      err.errors[0]?.code === 'ACCOUNT_LOCKED' &&
      err.errors[0]?.lockRemainingSeconds === 300
  );

  // Subsequent attempt even with CORRECT password is still blocked with 429 while locked
  await assert.rejects(
    () => authService.login({ email: dbUser.email, password: 'CorrectPass@123', rememberMe: false }),
    (err) => err.status === 429 && err.errors[0]?.code === 'ACCOUNT_LOCKED'
  );

  // Once lock expires (lock_remaining_seconds <= 0), valid login succeeds and resets counters
  dbUser.lock_remaining_seconds = 0;
  const loginRes = await authService.login({
    email: dbUser.email,
    password: 'CorrectPass@123',
    rememberMe: true,
  });
  assert.ok(loginRes.token);
  assert.equal(loginRes.rememberMe, true);
  assert.equal(loginRes.expiresIn, '30d');
  assert.equal(dbUser.failed_login_attempts, 0);
  assert.equal(dbUser.locked_until, null);
});

test('authService.login issues role-aware JWT and respects rememberMe expiry & inactive status', async (t) => {
  const origFind = authRepository.findByEmail;
  const origReset = authRepository.resetLoginAttempts;
  t.after(() => {
    authRepository.findByEmail = origFind;
    authRepository.resetLoginAttempts = origReset;
  });

  const passwordHash = await bcrypt.hash('AdminPass@123', 6);
  authRepository.resetLoginAttempts = async () => {};

  authRepository.findByEmail = async () => ({
    id: 1,
    full_name: 'Admin NamThanh',
    email: 'admin@namthanh.vn',
    phone: '0900000001',
    password_hash: passwordHash,
    role: 'ADMIN',
    gender: 1,
    address: 'Ha Noi',
    is_active: 1,
    failed_login_attempts: 0,
    locked_until: null,
    lock_remaining_seconds: null,
  });

  const shortSession = await authService.login({
    email: 'admin@namthanh.vn',
    password: 'AdminPass@123',
    rememberMe: false,
  });
  assert.equal(shortSession.expiresIn, '1d');
  assert.equal(shortSession.user.role, 'ADMIN');
  const decoded = jwt.verify(shortSession.token, env.jwt.secret);
  assert.equal(decoded.role, 'ADMIN');
  assert.equal(decoded.exp - decoded.iat, 86400);

  // Disabled account must be rejected with 403
  authRepository.findByEmail = async () => ({
    id: 2,
    email: 'disabled@namthanh.vn',
    password_hash: passwordHash,
    is_active: 0,
  });
  await assert.rejects(
    () => authService.login({ email: 'disabled@namthanh.vn', password: 'AdminPass@123' }),
    (err) => err.status === 403
  );
});

test('authController returns 422 with field errors on confirmPassword mismatch', async () => {
  const req = {
    body: {
      fullName: 'Nguyen Van D',
      email: 'd@namthanh.vn',
      phone: '0911223344',
      address: 'Ha Noi',
      gender: 1,
      password: 'Password@123',
      confirmPassword: 'WrongConfirm',
    },
  };
  const res = createMockRes();
  let nextCalledWith = null;

  await authController.register(req, res, (err) => {
    nextCalledWith = err;
  });

  assert.equal(nextCalledWith, null);
  assert.equal(res.statusCode, 422);
  assert.equal(res.body.success, false);
  assert.ok(res.body.errors.some((e) => e.field === 'confirmPassword'));
});

test('authMiddleware and adminMiddleware enforce authentication and ADMIN role', async () => {
  const noTokenRes = createMockRes();
  await authMiddleware({ headers: {} }, noTokenRes, () => {});
  assert.equal(noTokenRes.statusCode, 401);

  const customerToken = jwt.sign({ id: 2, role: 'CUSTOMER', email: 'c@namthanh.vn' }, env.jwt.secret);
  const custReq = { headers: { authorization: `Bearer ${customerToken}` } };
  const custRes = createMockRes();
  let authNext = false;
  await authMiddleware(custReq, custRes, () => {
    authNext = true;
  });
  assert.equal(authNext, true);

  const forbiddenRes = createMockRes();
  adminMiddleware(custReq, forbiddenRes, () => {});
  assert.equal(forbiddenRes.statusCode, 403);

  const adminReq = { user: { id: 1, role: 'ADMIN' } };
  const adminRes = createMockRes();
  let adminNext = false;
  adminMiddleware(adminReq, adminRes, () => {
    adminNext = true;
  });
  assert.equal(adminNext, true);
});

test('HTTP integration: /api/v1/auth routes handle register validation, 5-attempt lock, me, and logout', async (t) => {
  const origFind = authRepository.findByEmail;
  const origFindById = authRepository.findPublicById;
  const origExists = authRepository.existsByEmail;
  const origCreate = authRepository.createCustomer;
  const origRecord = authRepository.recordFailedAttempt;
  const origReset = authRepository.resetLoginAttempts;

  t.after(() => {
    authRepository.findByEmail = origFind;
    authRepository.findPublicById = origFindById;
    authRepository.existsByEmail = origExists;
    authRepository.createCustomer = origCreate;
    authRepository.recordFailedAttempt = origRecord;
    authRepository.resetLoginAttempts = origReset;
  });

  const passwordHash = await bcrypt.hash('Secret@123', 6);
  const storedUser = {
    id: 99,
    full_name: 'HTTP Tester',
    email: 'http@namthanh.vn',
    phone: '0909123456',
    password_hash: passwordHash,
    role: 'CUSTOMER',
    gender: 2,
    address: 'Ha Noi',
    is_active: 1,
    failed_login_attempts: 0,
    locked_until: null,
    lock_remaining_seconds: null,
  };

  authRepository.existsByEmail = async (email) => email === storedUser.email;
  authRepository.createCustomer = async () => 100;
  authRepository.findByEmail = async (email) => (email === storedUser.email ? { ...storedUser } : null);
  authRepository.findPublicById = async (id) => (id === 99 ? { ...storedUser } : null);
  authRepository.recordFailedAttempt = async () => {};
  authRepository.resetLoginAttempts = async () => {};

  const app = express();
  app.use(express.json());
  app.use('/api/v1/auth', authRoutes);
  app.use(errorHandler);

  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  t.after(() => server.close());

  const baseUrl = `http://127.0.0.1:${server.address().port}/api/v1/auth`;

  // 1. Register with mismatched confirmPassword -> 422
  const regBad = await fetch(`${baseUrl}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'New User',
      email: 'new@namthanh.vn',
      phone: '0912345678',
      address: 'Ha Noi',
      gender: 1,
      password: 'Password@123',
      confirmPassword: 'Different@123',
    }),
  });
  assert.equal(regBad.status, 422);
  const regBadJson = await regBad.json();
  assert.equal(regBadJson.success, false);
  assert.ok(regBadJson.errors.some((e) => e.field === 'confirmPassword'));

  // 2. Register with valid full payload -> 201
  const regOk = await fetch(`${baseUrl}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: 'New User',
      email: 'new@namthanh.vn',
      phone: '0912345678',
      address: 'Ha Noi',
      gender: 1,
      password: 'Password@123',
      confirmPassword: 'Password@123',
    }),
  });
  assert.equal(regOk.status, 201);
  const regOkJson = await regOk.json();
  assert.equal(regOkJson.success, true);
  assert.equal(regOkJson.data.role, 'CUSTOMER');

  // 3. Unknown email 5 consecutive failures -> 429 lockout
  for (let i = 1; i <= 4; i += 1) {
    const res = await fetch(`${baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'ghost@namthanh.vn', password: 'wrong' }),
    });
    assert.equal(res.status, 401);
  }
  const lockedRes = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'ghost@namthanh.vn', password: 'wrong' }),
  });
  assert.equal(lockedRes.status, 429);

  // 4. Valid login -> 200, then /me -> 200, then /logout -> 200
  const loginRes = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'http@namthanh.vn', password: 'Secret@123', rememberMe: true }),
  });
  assert.equal(loginRes.status, 200);
  const loginJson = await loginRes.json();
  assert.equal(loginJson.success, true);
  assert.ok(loginJson.data.token);

  const meRes = await fetch(`${baseUrl}/me`, {
    headers: { Authorization: `Bearer ${loginJson.data.token}` },
  });
  assert.equal(meRes.status, 200);
  const meJson = await meRes.json();
  assert.equal(meJson.data.email, 'http@namthanh.vn');

  const logoutRes = await fetch(`${baseUrl}/logout`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${loginJson.data.token}` },
  });
  assert.equal(logoutRes.status, 200);
});
