import express from 'express';
import { body } from 'express-validator';
import authMiddleware from '../middleware/authMiddleware.js';
import rateLimit from '../middleware/rateLimit.js';
import {
  register,
  login,
  resendVerification,
  auth0Login,
  verifyEmail,
  forgotPassword,
  resetPassword,
  getCurrentUser,
  updateProfile,
  changePassword
} from '../controllers/authController.js';

const router = express.Router();

const MINUTE = 60 * 1000;
const loginLimit = rateLimit({ windowMs: 15 * MINUTE, max: 10, failuresOnly: true, message: 'Too many sign-in attempts. Please wait 15 minutes and try again.' });
const registerLimit = rateLimit({ windowMs: 60 * MINUTE, max: 5, message: 'Too many sign-up attempts for this email. Please try again in an hour.' });
const emailLimit = rateLimit({ windowMs: 60 * MINUTE, max: 5, message: 'Too many emails requested. Please try again in an hour.' });

router.post('/register', registerLimit, [
  body('name').notEmpty().withMessage('Name is required'),
  body('email').isEmail().withMessage('Please provide a valid email'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
], register);

router.post('/login', loginLimit, [
  body('email').isEmail().withMessage('Please provide a valid email'),
  body('password').notEmpty().withMessage('Password is required')
], login);

router.post('/resend-verification', emailLimit, [
  body('email').isEmail().withMessage('Please provide a valid email')
], resendVerification);

router.post('/auth0', auth0Login);

router.get('/verify-email', verifyEmail);

router.post('/forgot-password', emailLimit, [
  body('email').isEmail().withMessage('Please provide a valid email')
], forgotPassword);

router.post('/reset-password', [
  body('token').notEmpty().withMessage('Token is required'),
  body('password').isLength({ min: 8 }).withMessage('Password must be at least 8 characters')
], resetPassword);

router.get('/me', authMiddleware, getCurrentUser);
router.put('/me', authMiddleware, updateProfile);
router.post('/change-password', authMiddleware, changePassword);

export default router;
