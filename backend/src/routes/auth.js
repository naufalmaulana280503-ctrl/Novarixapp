const express = require('express');
const rateLimit = require('../middleware/rateLimit');
const router = express.Router();
const authController = require('../controllers/authController');
const { authenticate } = require('../middleware/auth');

const authAttemptLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Terlalu banyak percobaan autentikasi. Coba lagi nanti.' },
});

const phoneVerificationLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Terlalu banyak permintaan kode verifikasi. Coba lagi nanti.' },
});

router.post('/register', authController.register);
router.post('/login', authAttemptLimit, authController.login);
router.post('/oauth', authController.oauthLogin);
router.get('/confirm/:token', authController.confirmEmail);
router.get('/confirm-email/:token', authController.confirmEmail);
router.post('/confirm-email', authController.confirmEmail);
router.get('/me', authenticate, authController.getCurrentUser);
router.put('/profile', authenticate, authController.updateProfile);
router.post('/forgot-password', authController.forgotPassword);
router.post('/reset-password/:token', authController.resetPassword);
router.post('/phone-verification', phoneVerificationLimit, authController.sendPhoneVerification);
router.post('/verify-phone', phoneVerificationLimit, authController.verifyPhone);
router.post('/accept-terms', authenticate, authController.acceptTerms);
router.post('/assign-verified-badge', authenticate, authController.assignVerifiedBadge);

module.exports = router;
