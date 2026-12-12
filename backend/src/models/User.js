import mongoose from 'mongoose';

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please add a name'],
    trim: true
  },
  email: {
    type: String,
    required: [true, 'Please add an email'],
    unique: true,
    lowercase: true,
    match: [
      /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/,
      'Please add a valid email'
    ]
  },
  password: {
    type: String,
    required: [true, 'Please add a password'],
    minlength: 6,
    select: false
  },
  is_email_verified: {
    type: Boolean,
    default: false
  },
  email_verification_token: String,
  email_verification_expires: Date,
  // Set when a second sign-up arrived for this address before anyone verified it: the password
  // may be someone else's, so the person who opens the emailed link chooses it (see verifyEmail)
  signup_contested: { type: Boolean, default: false },
  reset_password_token: String,
  reset_password_expires: Date,
  // Login tokens issued before this moment are rejected (see authMiddleware)
  password_changed_at: Date,
  bio: { type: String, default: '' },
  roleName: { type: String, default: '' },
  phone: { type: String, default: '' },
  location: { type: String, default: '' },
  website: { type: String, default: '' },
  // Private iCal link to the person's calendar. It opens the whole calendar, so it is never sent to the browser.
  calendar_url: { type: String, default: '', select: false },
 
}, {
  timestamps: {
    createdAt: 'created_at',
    updatedAt: 'updated_at'
  },
  collection: 'users'
});

export default mongoose.model('User', userSchema);
