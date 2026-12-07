import Workspace from '../models/Workspace.js';
import asyncHandler from '../middleware/asyncHandler.js';
import ErrorResponse from '../utils/ErrorResponse.js';
import { extractTasksFromNotes } from '../services/meetingNotesService.js';

const MAX_NOTES_LENGTH = 20000;
const MANAGER_ROLES = ['owner', 'admin', 'manager'];

// Reads pasted meeting notes and proposes tasks. Nothing is saved here: the user reviews the
// list in the app and creates the ones they want through the normal task endpoint.
export const extractMeetingTasks = asyncHandler(async (req, res, next) => {
  const notes = typeof req.body.notes === 'string' ? req.body.notes.trim() : '';
  if (!notes) return next(new ErrorResponse('Paste your meeting notes first', 400));
  if (notes.length > MAX_NOTES_LENGTH) {
    return next(new ErrorResponse(`Notes are too long (${notes.length} characters). The limit is ${MAX_NOTES_LENGTH}; split them into two parts.`, 400));
  }

  const workspace = await Workspace.findById(req.params.id).populate('members.user', 'name email');
  if (!workspace) return next(new ErrorResponse('Workspace not found', 404));

  const present = workspace.members.filter(m => m.user);
  const requester = present.find(m => String(m.user._id) === String(req.user._id));
  if (!requester) return next(new ErrorResponse('Not a member of this workspace', 403));

  const members = present.map(m => ({ id: m.user._id, name: m.user.name || m.user.email, email: m.user.email }));

  // The browser sends its own date so "tomorrow" means the user's tomorrow, not the server's
  const today = typeof req.body.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.today) && !Number.isNaN(Date.parse(req.body.today))
    ? req.body.today
    : new Date().toISOString().slice(0, 10);

  const { tasks, method } = await extractTasksFromNotes({ notes, members, today });

  // Members can only assign tasks to themselves, so don't propose anything they can't create
  const canAssignOthers = MANAGER_ROLES.includes(requester.role);
  const proposed = canAssignOthers
    ? tasks
    : tasks.map(t => (t.assignedTo && t.assignedTo !== String(req.user._id) ? { ...t, assignedTo: null } : t));

  res.json({ success: true, data: { tasks: proposed, method } });
});
