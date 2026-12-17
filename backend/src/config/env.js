require('dotenv').config();

module.exports = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'namthanh_laptop',
    allowPublicKeyRetrieval: process.env.DB_ALLOW_PUBLIC_KEY_RETRIEVAL !== 'false',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  },
  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
  jwt: {
    secret: process.env.JWT_SECRET || 'dev-secret-key',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  },
  vietqr: {
    bankBin: process.env.VIETQR_BANK_BIN || '970422',
    accountNo: process.env.VIETQR_ACCOUNT_NO || '0123456789',
    accountName: process.env.VIETQR_ACCOUNT_NAME || 'CUA HANG NAM THANH',
  },
};
