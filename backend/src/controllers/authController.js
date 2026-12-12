import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { validationResult } from 'express-validator';
import User from '../models/User.js';
import { generateToken } from '../utils/tokenGenerator.js';
import { sendVerificationEmail, sendPasswordResetEmail } from '../services/emailService.js';
import asyncHandler from '../middleware/asyncHandler.js';
import ErrorResponse from '../utils/ErrorResponse.js';

const formatUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  bio: user.bio,
  roleName: user.roleName,
  phone: user.phone,
  location: user.location,
  website: user.website,
  isEmailVerified: user.is_email_verified,
});

const signToken = (email) => jwt.sign(
  { sub: email },
  process.env.JWT_SECRET,
  { expiresIn: process.env.JWT_EXPIRATION || '7d' }
);

// Waits a few seconds for an email to go out so the caller can tell the user when it clearly failed.
// A slow send counts as sent: it carries on in the background.
const emailWentOut = (sending) => Promise.race([
  sending.then(() => true, (err) => {
    console.error(`Email failed: ${err.message}`);
    return false;
  }),
  new Promise((resolve) => setTimeout(() => resolve(true), 9000)),
]);

const register = asyncHandler(async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return next(new ErrorResponse(errors.array()[0].msg, 400));
  }

  const { name, email, password } = req.body;

  const existing = await User.findOne({ email });
  if (existing && existing.is_email_verified) {
    return next(new ErrorResponse('User already exists with this email', 400));
  }

  const verificationToken = generateToken();
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const hashedPassword = await bcrypt.hash(password, 10);

  if (existing) {
    // Nobody has proved they own this address yet, so an earlier sign-up must not block this one.
    // The newest sign-up replaces it and only its verification link works.
    existing.name = name;
    existing.password = hashedPassword;
    existing.email_verification_token = verificationToken;
    existing.email_verification_expires = expiresAt;
    // Two sign-ups for one unproven address: nobody can tell whose password this is.
    // Whoever opens the emailed link will choose the password instead (see verifyEmail).
    existing.signup_contested = true;
    existing.reset_password_token = undefined;
    existing.reset_password_expires = undefined;
    await existing.save();
  } else {
    await User.create({
      name,
      email,
      password: hashedPassword,
      email_verification_token: verificationToken,
      email_verification_expires: expiresAt,
    });
  }

  const emailSent = await emailWentOut(sendVerificationEmail(email, verificationToken));

  res.status(201).json({
    success: true,
    emailSent,
    message: emailSent
      ? 'Registration successful. Please check your email to verify your account.'
      : 'Your account was created, but we could not send the verification email. Please ask for a new link.',
  });
});

const login = asyncHandler(async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return next(new ErrorResponse(errors.array()[0].msg, 400));
  }

  const { email, password } = req.body;
  if (typeof password !== 'string') {
    return next(new ErrorResponse('Invalid credentials', 401));
  }
  const user = await User.findOne({ email }).select('+password');

  if (!user ||!(await bcrypt.compare(password, user.password))) {
    return next(new ErrorResponse('Invalid credentials', 401));
  }

  if (!user.is_email_verified) {
    return res.status(403).json({
      success: false,
      code: 'EMAIL_NOT_VERIFIED',
      message: 'Please verify your email before signing in. Check your inbox for the verification link.',
    });
  }

  res.json({
    success: true,
    token: signToken(user.email),
    user: formatUser(user),
  });
});

const resendVerification = asyncHandler(async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return next(new ErrorResponse(errors.array()[0].msg, 400));
  }

  const user = await User.findOne({ email: req.body.email });
  if (user && !user.is_email_verified) {
    user.email_verification_token = generateToken();
    user.email_verification_expires = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await user.save();

    sendVerificationEmail(user.email, user.email_verification_token).catch(err =>
      console.error(`Email failed: ${err.message}`)
    );
  }

  res.json({
    success: true,
    message: 'If the account exists and is unverified, a new verification link has been sent.',
  });
});

let auth0Jwks = null;

// Exchanges an Auth0 ID token for a MeetTask JWT so Auth0 users go through the same API auth as everyone else.
const auth0Login = asyncHandler(async (req, res, next) => {
  const { idToken } = req.body;
  const domain = process.env.AUTH0_DOMAIN;
  const clientId = process.env.AUTH0_CLIENT_ID;

  if (!domain || !clientId) {
    return next(new ErrorResponse('Auth0 login is not configured on the server', 500));
  }
  if (!idToken) {
    return next(new ErrorResponse('ID token is required', 400));
  }

  auth0Jwks ||= createRemoteJWKSet(new URL(`https://${domain}/.well-known/jwks.json`));

  let claims;
  try {
    ({ payload: claims } = await jwtVerify(idToken, auth0Jwks, {
      issuer: `https://${domain}/`,
      audience: clientId,
    }));
  } catch {
    return next(new ErrorResponse('Invalid Auth0 token', 401));
  }

  if (!claims.email) {
    return next(new ErrorResponse('Your Auth0 account has no email address', 400));
  }
  if (!claims.email_verified) {
    return res.status(403).json({
      success: false,
      code: 'EMAIL_NOT_VERIFIED',
      message: 'Please verify your email using the link Auth0 sent you, then sign in again.',
    });
  }

  const email = claims.email.toLowerCase();
  let user = await User.findOne({ email });
  if (!user) {
    user = await User.create({
      name: claims.name || email.split('@')[0],
      email,
      password: await bcrypt.hash(generateToken(), 10),
      is_email_verified: true,
    });
  } else if (!user.is_email_verified) {
    // Nobody ever proved they own this email with the existing password, so it may have been
    // set by someone else. Discard it (and any pending tokens) before trusting the account.
    user.password = await bcrypt.hash(generateToken(), 10);
    user.email_verification_token = undefined;
    user.email_verification_expires = undefined;
    user.reset_password_token = undefined;
    user.reset_password_expires = undefined;
    user.signup_contested = false;
    user.is_email_verified = true;
    await user.save();
  }

  res.json({ success: true, token: signToken(user.email), user: formatUser(user) });
});

const verifyEmail = asyncHandler(async (req, res, next) => {
  const { token } = req.query;

  // Must be a plain string: ?token[$ne]=x would otherwise reach the query as an operator and match any pending account
  if (typeof token !== 'string' || !token) {
    return next(new ErrorResponse('Invalid or expired verification token', 400));
  }

  const user = await User.findOne({ email_verification_token: token });

  if (!user) {
    return next(new ErrorResponse('Invalid or expired verification token', 400));
  }

  // Opening the same link again (double click, mail scanner) is a success, not a failure.
  // The token is kept until it expires so that second visit can still be recognised.
  if (user.is_email_verified) {
    // Still waiting for the password to be chosen (see below): the same link keeps leading there
    const setPassword = user.reset_password_token === token && !!user.reset_password_expires && user.reset_password_expires.getTime() > Date.now();
    return res.json({ success: true, message: 'Email already verified', ...(setPassword ? { setPassword: true } : {}) });
  }

  if (!user.email_verification_expires || user.email_verification_expires.getTime() <= Date.now()) {
    return next(new ErrorResponse('Invalid or expired verification token', 400));
  }

  user.is_email_verified = true;
  if (user.signup_contested) {
    // More than one sign-up used this address, so the stored password may belong to someone who
    // does not own it. Throw it away: the emailed link, which only the owner has, now sets the password.
    user.password = await bcrypt.hash(generateToken(), 10);
    user.signup_contested = false;
    user.reset_password_token = token;
    user.reset_password_expires = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();
    return res.json({ success: true, setPassword: true, message: 'Email verified. Choose your password to finish.' });
  }
  await user.save();

  res.json({ success: true, message: 'Email verified successfully' });
});

const forgotPassword = asyncHandler(async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return next(new ErrorResponse(errors.array()[0].msg, 400));
  }

  const { email } = req.body;
  const user = await User.findOne({ email });

  if (user) {
    const resetToken = generateToken();
    user.reset_password_token = resetToken;
    user.reset_password_expires = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();

    sendPasswordResetEmail(email, resetToken).catch(err =>
      console.error(`Reset email failed: ${err.message}`)
    );
  }

  res.json({
    success: true,
    message: 'If the email exists, a password reset link has been sent',
  });
});

const resetPassword = asyncHandler(async (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return next(new ErrorResponse(errors.array()[0].msg, 400));
  }

  const { token, password } = req.body;

  // Must be plain strings: a token like { "$ne": "" } would otherwise match any user with an active reset request
  if (typeof token !== 'string' || typeof password !== 'string') {
    return next(new ErrorResponse('Invalid or expired reset token', 400));
  }

  const user = await User.findOne({
    reset_password_token: token,
    reset_password_expires: { $gt: Date.now() },
  });

  if (!user) {
    return next(new ErrorResponse('Invalid or expired reset token', 400));
  }

  user.password = await bcrypt.hash(password, 10);
  user.password_changed_at = new Date(); // signs out every session opened with the old password
  user.reset_password_token = undefined;
  user.reset_password_expires = undefined;
  // Using the emailed reset link proves they own the address, so no separate verification is needed
  user.is_email_verified = true;
  // When the verification link itself was used to choose the password, it is kept until it
  // expires, so opening that email again says "already verified" instead of failing
  if (user.email_verification_token !== token) {
    user.email_verification_token = undefined;
    user.email_verification_expires = undefined;
  }
  await user.save();

  res.json({ success: true, message: 'Password reset successfully' });
});

const getCurrentUser = asyncHandler(async (req, res) => {
  res.json({ success: true, user: formatUser(req.user) });
});

const updateProfile = asyncHandler(async (req, res, next) => {
  const allowed = ['name', 'bio', 'roleName', 'phone', 'location', 'website'];
  const updates = {};
  for (const field of allowed) {
    if (req.body[field] === undefined) continue;
    if (typeof req.body[field] !== 'string') {
      return next(new ErrorResponse(`${field} must be text`, 400));
    }
    updates[field] = req.body[field].trim();
  }
  if (updates.name === '') {
    return next(new ErrorResponse('Name cannot be empty', 400));
  }

  const user = await User.findByIdAndUpdate(req.user._id, updates, { new: true, runValidators: true });

  res.json({ success: true, user: formatUser(user) });
});

const changePassword = asyncHandler(async (req, res, next) => {
  const { currentPassword, newPassword } = req.body;

  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || !currentPassword || !newPassword) {
    return next(new ErrorResponse('Current and new password are required', 400));
  }
  if (newPassword.length < 8) {
    return next(new ErrorResponse('New password must be at least 8 characters', 400));
  }

  const user = await User.findById(req.user._id).select('+password');
  const isMatch = await bcrypt.compare(currentPassword, user.password);
  if (!isMatch) {
    // 400, not 401: the frontend treats any 401 as an expired session and logs out
    return next(new ErrorResponse('Current password is incorrect', 400));
  }

  user.password = await bcrypt.hash(newPassword, 10);
  user.password_changed_at = new Date(); // signs out every other session
  await user.save();

  // A fresh token so the device that changed the password stays signed in
  res.json({ success: true, message: 'Password updated successfully', token: signToken(user.email) });
});

export { register, login, resendVerification, auth0Login, verifyEmail, forgotPassword, resetPassword, getCurrentUser, updateProfile, changePassword };
