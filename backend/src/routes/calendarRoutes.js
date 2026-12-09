import express from 'express';
import authMiddleware from '../middleware/authMiddleware.js';
import rateLimit from '../middleware/rateLimit.js';
import { getCalendar, connectCalendar, disconnectCalendar } from '../controllers/calendarController.js';

const router = express.Router();

router.use(authMiddleware);

// Each call makes the server download the calendar, so cap it per signed-in user
const calendarLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 120,
  message: 'Your calendar has been refreshed a lot this hour. Please try again later.',
  keyBy: (req) => String(req.user._id),
});

router.get('/', calendarLimit, getCalendar);
router.put('/', calendarLimit, connectCalendar);
router.delete('/', disconnectCalendar);

export default router;
