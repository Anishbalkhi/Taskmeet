import Workspace from '../models/Workspace.js';
import Meeting from '../models/Meeting.js';
import Task from '../models/Task.js';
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

/* ---------- saved meetings ---------- */

const findRequester = (workspace, userId) =>
  workspace?.members.find(m => String(m.user) === String(userId));

const formatMeeting = (meeting, withNotes = false) => ({
  id: meeting._id.toString(),
  title: meeting.title,
  createdBy: meeting.createdBy?._id
    ? { id: meeting.createdBy._id.toString(), name: meeting.createdBy.name, email: meeting.createdBy.email }
    : null,
  created_at: meeting.created_at,
  ...(withNotes ? { notes: meeting.notes } : {}),
});

// Saves the meeting the tasks came from, so each task can point back to it
export const createMeeting = asyncHandler(async (req, res, next) => {
  const workspace = await Workspace.findById(req.params.id);
  if (!workspace) return next(new ErrorResponse('Workspace not found', 404));
  if (!findRequester(workspace, req.user._id)) return next(new ErrorResponse('Not a member of this workspace', 403));

  const title = typeof req.body.title === 'string' ? req.body.title.trim() : '';
  if (!title) return next(new ErrorResponse('Give the meeting a name', 400));
  if (title.length > 120) return next(new ErrorResponse('Meeting name is too long (120 characters at most)', 400));

  const notes = typeof req.body.notes === 'string' ? req.body.notes : '';
  if (notes.length > MAX_NOTES_LENGTH) return next(new ErrorResponse('Notes are too long', 400));

  const meeting = await Meeting.create({ title, notes, workspace: workspace._id, createdBy: req.user._id });
  await meeting.populate('createdBy', 'name email');
  res.status(201).json({ success: true, data: formatMeeting(meeting) });
});

export const getMeetings = asyncHandler(async (req, res, next) => {
  const workspace = await Workspace.findById(req.params.id);
  if (!workspace) return next(new ErrorResponse('Workspace not found', 404));
  if (!findRequester(workspace, req.user._id)) return next(new ErrorResponse('Not a member of this workspace', 403));

  const meetings = await Meeting.find({ workspace: workspace._id })
    .select('-notes')
    .populate('createdBy', 'name email')
    .sort({ created_at: -1 });

  res.json({ success: true, data: meetings.map(m => formatMeeting(m)) });
});

const loadMeeting = async (req, next) => {
  const validId = /^[a-f\d]{24}$/i;
  if (!validId.test(req.params.id) || !validId.test(req.params.meetingId)) {
    next(new ErrorResponse('Meeting not found', 404));
    return {};
  }
  const workspace = await Workspace.findById(req.params.id);
  const requester = findRequester(workspace, req.user._id);
  if (!workspace || !requester) {
    next(new ErrorResponse(workspace ? 'Not a member of this workspace' : 'Workspace not found', workspace ? 403 : 404));
    return {};
  }
  const meeting = await Meeting.findOne({ _id: req.params.meetingId, workspace: workspace._id }).populate('createdBy', 'name email');
  if (!meeting) {
    next(new ErrorResponse('Meeting not found', 404));
    return {};
  }
  return { meeting, requester };
};

export const getMeeting = asyncHandler(async (req, res, next) => {
  const { meeting } = await loadMeeting(req, next);
  if (!meeting) return;
  res.json({ success: true, data: formatMeeting(meeting, true) });
});

// Removes the meeting record only. Its tasks stay in the workspace, no longer linked to a meeting.
export const deleteMeeting = asyncHandler(async (req, res, next) => {
  const { meeting, requester } = await loadMeeting(req, next);
  if (!meeting) return;

  const isCreator = String(meeting.createdBy?._id) === String(req.user._id);
  if (!isCreator && !MANAGER_ROLES.includes(requester.role)) {
    return next(new ErrorResponse('Only the person who added this meeting, admins and managers can delete it', 403));
  }

  await Task.updateMany({ meeting: meeting._id }, { meeting: null });
  await meeting.deleteOne();
  res.json({ success: true, message: 'Meeting deleted. Its tasks were kept.' });
});
