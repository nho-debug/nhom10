const express = require('express');
const { authMiddleware } = require('../../middlewares/authMiddleware');
const authController = require('./auth.controller');

const router = express.Router();

router.post('/register', authController.register);
router.post('/login', authController.login);
router.post('/logout', authController.logout);
router.get('/me', authMiddleware, authController.me);
router.patch('/me', authMiddleware, authController.updateProfile);
router.patch('/password', authMiddleware, authController.changePassword);

module.exports = router;
