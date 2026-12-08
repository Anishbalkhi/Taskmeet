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
import { extractMeetingTasks, createMeeting, getMeetings, getMeeting, deleteMeeting, getMeetingSeries, updateMeetingSeries } from '../controllers/meetingController.js';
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

router.post('/:id/meetings', createMeeting);
router.get('/:id/meetings', getMeetings);
router.get('/:id/meeting-series', getMeetingSeries);
router.get('/:id/meetings/:meetingId', getMeeting);
router.patch('/:id/meetings/:meetingId', updateMeetingSeries);
router.delete('/:id/meetings/:meetingId', deleteMeeting);

export default router;
