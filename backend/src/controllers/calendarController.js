import User from '../models/User.js';
import asyncHandler from '../middleware/asyncHandler.js';
import ErrorResponse from '../utils/ErrorResponse.js';
import { CalendarError, cleanCalendarUrl, loadCalendarEvents, DAYS_BACK, DAYS_AHEAD } from '../services/calendarService.js';

// The calendar link is a secret that opens the person's whole calendar, so it is saved on their
// own account, never sent back to the browser, and only event names and times are returned.

const savedUrl = async (userId) => (await User.findById(userId).select('+calendar_url'))?.calendar_url || '';

const range = { daysBack: DAYS_BACK, daysAhead: DAYS_AHEAD };

export const getCalendar = asyncHandler(async (req, res) => {
  const url = await savedUrl(req.user._id);
  if (!url) return res.json({ success: true, data: { connected: false, events: [], ...range } });
  try {
    const events = await loadCalendarEvents(url);
    res.json({ success: true, data: { connected: true, events, ...range } });
  } catch (error) {
    if (!(error instanceof CalendarError)) console.error(`Calendar read failed: ${error?.message || error}`);
    res.json({
      success: true,
      data: { connected: true, events: [], ...range, problem: error instanceof CalendarError ? error.message : 'The calendar could not be read just now. Please try again.' },
    });
  }
});

export const connectCalendar = asyncHandler(async (req, res, next) => {
  let url;
  let events;
  try {
    url = cleanCalendarUrl(req.body.url);
    // Read it once before saving, so a wrong link is caught now
    events = await loadCalendarEvents(url);
  } catch (error) {
    if (error instanceof CalendarError) return next(new ErrorResponse(error.message, 400));
    throw error;
  }
  await User.updateOne({ _id: req.user._id }, { calendar_url: url });
  res.json({ success: true, data: { connected: true, events, ...range } });
});

export const disconnectCalendar = asyncHandler(async (req, res) => {
  await User.updateOne({ _id: req.user._id }, { calendar_url: '' });
  res.json({ success: true, data: { connected: false, events: [], ...range } });
});
