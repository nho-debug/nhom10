const express = require('express');
const cors = require('cors');
const env = require('./config/env');
const apiRoutes = require('./routes');
const errorHandler = require('./middlewares/errorHandler');

const app = express();

app.use(cors({ origin: env.clientUrl, credentials: true }));
app.use(express.json({ limit: '6mb' }));
app.use(express.urlencoded({ extended: true, limit: '6mb' }));

app.get('/api/v1/health', (req, res) => {
  res.json({ success: true, message: 'NamThanh Laptop API is running' });
});

app.use('/api/v1', apiRoutes);

// Serve images saved by the validated admin upload endpoint.
app.use('/uploads', express.static(require('path').join(__dirname, '..', 'uploads'), { fallthrough: false }));

app.use(errorHandler);

module.exports = app;
