const express = require('express');
const authRoutes = require('./modules/auth/auth.routes');
const categoriesRoutes = require('./modules/categories/categories.routes');
const productsRoutes = require('./modules/products/products.routes');
const ordersRoutes = require('./modules/orders/orders.routes');
const paymentsRoutes = require('./modules/payments/payments.routes');
const couponsRoutes = require('./modules/coupons/coupons.routes');
const warrantiesRoutes = require('./modules/warranties/warranties.routes');
const statisticsRoutes = require('./modules/statistics/statistics.routes');
const favoritesRoutes = require('./modules/favorites/favorites.routes');
const cartRoutes = require('./modules/cart/cart.routes');
const uploadsRoutes = require('./modules/uploads/uploads.routes');
const promotionsRoutes = require('./modules/promotions/promotions.routes');

const router = express.Router();

router.use('/auth', authRoutes);
router.use('/categories', categoriesRoutes);
router.use('/products', productsRoutes);
router.use('/orders', ordersRoutes);
router.use('/payments', paymentsRoutes);
router.use('/coupons', couponsRoutes);
router.use('/warranties', warrantiesRoutes);
router.use('/statistics', statisticsRoutes);
router.use('/favorites', favoritesRoutes);
router.use('/cart', cartRoutes);
router.use('/uploads', uploadsRoutes);
router.use('/promotions', promotionsRoutes);

module.exports = router;
