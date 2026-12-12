import express from 'express';
import authMiddleware from '../middleware/authMiddleware.js';
import {
  createWorkspace,
  getAllWorkspaces,
  getWorkspaceMembers,
  updateWorkspace,
  deleteWorkspace,
  inviteMember,
  removeMember
} from '../controllers/workspaceController.js';
import { createTask, getWorkspaceTasks } from '../controllers/taskController.js';
import { extractMeetingTasks, transcribeRecording, createMeeting, getMeetings, getMeeting, deleteMeeting, deleteMeetingNotes, emailRecap, getMeetingSeries, updateMeetingSeries } from '../controllers/meetingController.js';
import { draftFollowUp, describeMeeting, seriesAdvice, askWorkspace } from '../controllers/aiController.js';
import rateLimit from '../middleware/rateLimit.js';

const router = express.Router();

router.use(authMiddleware);

router.post('/', createWorkspace);
router.get('/', getAllWorkspaces);
router.patch('/:id', updateWorkspace);
router.delete('/:id', deleteWorkspace);
router.get('/:id/members', getWorkspaceMembers);
router.post('/:id/invite', inviteMember);
router.delete('/:id/members/:memberId', removeMember);

// nested task routes under workspace
router.post('/:id/tasks', createTask);
router.get('/:id/tasks', getWorkspaceTasks);

// Each read of meeting notes costs an AI call, so cap it per signed-in user
const notesLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  message: 'You have read a lot of meeting notes this hour. Please try again later.',
  keyBy: (req) => String(req.user._id),
});
router.post('/:id/meeting-notes/extract', notesLimit, extractMeetingTasks);

// A recording is sent as the raw file. The AI takes at most 20 MB in one request and the file grows
// by a third when it is encoded for that, so 14 MB is the most that fits.
const MAX_RECORDING_MB = 14;
const readRecording = express.raw({ type: (req) => /^(audio|video)\//i.test(req.headers['content-type'] || ''), limit: `${MAX_RECORDING_MB}mb` });
const recordingBody = (req, res, next) => readRecording(req, res, (error) => {
  if (!error) return next();
  const tooLarge = error.type === 'entity.too.large';
  res.status(tooLarge ? 413 : 400).json({
    success: false,
    message: tooLarge ? `That recording is larger than ${MAX_RECORDING_MB} MB. Use a shorter or more compressed one.` : 'The recording could not be uploaded. Please try again.',
  });
});
const recordingLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: 'You have uploaded a lot of recordings this hour. Please try again later.',
  keyBy: (req) => String(req.user._id),
});
router.post('/:id/meeting-notes/transcribe', recordingLimit, recordingBody, transcribeRecording);

// A live meeting arrives as one short part a minute, so it gets its own, higher cap: about two hours' worth
const livePartLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 150,
  message: 'This account has listened to a lot of live meeting this hour. Please try again later.',
  keyBy: (req) => String(req.user._id),
});
const markLivePart = (req, res, next) => { req.livePart = true; next(); };
router.post('/:id/meeting-notes/live-part', livePartLimit, recordingBody, markLivePart, transcribeRecording);

// Follow-up drafts, verdict advice and questions each cost an AI call too
const aiLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 40,
  message: 'You have used the AI helpers a lot this hour. Please try again later.',
  keyBy: (req) => String(req.user._id),
});
router.post('/:id/ask', aiLimit, askWorkspace);
router.post('/:id/meeting-series/advice', aiLimit, seriesAdvice);
router.post('/:id/meetings/:meetingId/follow-up', aiLimit, draftFollowUp);
router.post('/:id/meetings/:meetingId/report', aiLimit, describeMeeting);

// Sends real email to teammates, so it is kept rare
const recapLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  message: 'You have emailed tasks a lot this hour. Please try again later.',
  keyBy: (req) => String(req.user._id),
});
router.post('/:id/meetings/:meetingId/email-recap', recapLimit, emailRecap);

router.post('/:id/meetings', createMeeting);
router.get('/:id/meetings', getMeetings);
router.get('/:id/meeting-series', getMeetingSeries);
router.get('/:id/meetings/:meetingId', getMeeting);
router.patch('/:id/meetings/:meetingId', updateMeetingSeries);
router.delete('/:id/meetings/:meetingId/notes', deleteMeetingNotes);
router.delete('/:id/meetings/:meetingId', deleteMeeting);

export default router;
