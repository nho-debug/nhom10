const pool = require('../../config/db');

/**
 * Find user record by normalized email including lock status computed in DB time.
 * @param {string} email
 * @returns {Promise<object|null>}
 */
async function findByEmail(email) {
  const [rows] = await pool.query(
    `SELECT id, full_name, email, phone, password_hash, role, gender, address,
            is_active, failed_login_attempts, locked_until,
            TIMESTAMPDIFF(SECOND, NOW(), locked_until) AS lock_remaining_seconds
     FROM users
     WHERE email = ?
     LIMIT 1`,
    [email]
  );
  return rows[0] || null;
}

/**
 * Find public user profile by user ID.
 * @param {number} userId
 * @returns {Promise<object|null>}
 */
async function findPublicById(userId) {
  const [rows] = await pool.query(
    `SELECT id, full_name, email, phone, role, gender, address, is_active, created_at
     FROM users
     WHERE id = ?
     LIMIT 1`,
    [userId]
  );
  return rows[0] || null;
}

async function updateProfile(userId, { fullName, email, phone, address, gender }) {
  const [result] = await pool.query(
    `UPDATE users SET full_name = ?, email = ?, phone = ?, address = ?, gender = ?
     WHERE id = ? AND is_active = 1`,
    [fullName, email, phone, address, gender, userId]
  );
  return result.affectedRows;
}

async function findPasswordHashById(userId) {
  const [rows] = await pool.query(
    'SELECT password_hash, is_active FROM users WHERE id = ? LIMIT 1',
    [userId]
  );
  return rows[0] || null;
}

async function updatePasswordHash(userId, passwordHash) {
  const [result] = await pool.query(
    'UPDATE users SET password_hash = ? WHERE id = ? AND is_active = 1',
    [passwordHash, userId]
  );
  return result.affectedRows;
}

async function emailExistsForAnotherUser(email, userId) {
  const [rows] = await pool.query(
    'SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1',
    [email, userId]
  );
  return rows.length > 0;
}

/**
 * Check whether an email is already registered.
 * @param {string} email
 * @returns {Promise<boolean>}
 */
async function existsByEmail(email) {
  const [rows] = await pool.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
  return rows.length > 0;
}

/**
 * Insert a new customer user account.
 * @param {object} userData
 * @returns {Promise<number>} Inserted user ID
 */
async function createCustomer({ fullName, email, phone, passwordHash, gender, address }) {
  const [result] = await pool.query(
    `INSERT INTO users (full_name, email, phone, password_hash, role, gender, address, is_active)
     VALUES (?, ?, ?, ?, 'CUSTOMER', ?, ?, 1)`,
    [fullName, email, phone, passwordHash, gender, address]
  );
  return result.insertId;
}

/**
 * Update failed login attempts and optional temporary lock timestamp using DB clock.
 * @param {number} userId
 * @param {number} attempts
 * @param {number} lockMinutes
 * @returns {Promise<void>}
 */
async function recordFailedAttempt(userId, attempts, lockMinutes = 0) {
  if (lockMinutes > 0) {
    await pool.query(
      'UPDATE users SET failed_login_attempts = ?, locked_until = DATE_ADD(NOW(), INTERVAL ? MINUTE) WHERE id = ?',
      [attempts, lockMinutes, userId]
    );
    return;
  }

  await pool.query(
    'UPDATE users SET failed_login_attempts = ?, locked_until = NULL WHERE id = ?',
    [attempts, userId]
  );
}

/**
 * Reset failed login attempts and lock state after successful login.
 * @param {number} userId
 * @returns {Promise<void>}
 */
async function resetLoginAttempts(userId) {
  await pool.query(
    'UPDATE users SET failed_login_attempts = 0, locked_until = NULL WHERE id = ?',
    [userId]
  );
}

module.exports = {
  findByEmail,
  findPublicById,
  updateProfile,
  findPasswordHashById,
  updatePasswordHash,
  emailExistsForAnotherUser,
  existsByEmail,
  createCustomer,
  recordFailedAttempt,
  resetLoginAttempts,
};
