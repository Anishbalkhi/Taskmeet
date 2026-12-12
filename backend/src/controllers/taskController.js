import Task from '../models/Task.js';
import Workspace from '../models/Workspace.js';
import Notification from '../models/Notification.js';
import Meeting from '../models/Meeting.js';
import asyncHandler from '../middleware/asyncHandler.js';
import ErrorResponse from '../utils/ErrorResponse.js';

const MANAGER_ROLES = ['owner', 'admin', 'manager'];

const findMember = (workspace, userId) =>
  workspace?.members.find(m => String(m.user) === String(userId));

// Owners, admins and managers can edit any task; members only the tasks they created.
const canEditTaskDetails = (task, member, userId) =>
  !!member && (
    MANAGER_ROLES.includes(member.role) ||
    String(task.createdBy) === String(userId)
  );

// Changing the status is also open to the person the task is assigned to.
const canManageTask = (task, member, userId) =>
  !!member && (
    MANAGER_ROLES.includes(member.role) ||
    String(task.createdBy) === String(userId) ||
    String(task.assignedTo) === String(userId)
  );

const STALE_AFTER_MS = 7 * 24 * 60 * 60 * 1000;

// An open task is worth asking about when it is past its due date or nobody has touched it for a
// week, unless someone confirmed within the last week that it is still being worked on.
// `day` is the calendar day where the person is ("2026-12-13"); without it the server's own day is used.
export const needsCheck = (task, now = Date.now(), day = '') => {
  if (task.status === 'Completed') return false;
  if (task.checkedAt && now - new Date(task.checkedAt).getTime() < STALE_AFTER_MS) return false;
  // Due dates are stored as midnight UTC of the chosen day, so "today" is compared the same way
  const today = day ? new Date(`${day}T00:00:00Z`) : new Date(now);
  today.setUTCHours(0, 0, 0, 0);
  const overdue = !!task.dueDate && new Date(task.dueDate) < today;
  const untouched = now - new Date(task.updated_at || task.created_at).getTime() >= STALE_AFTER_MS;
  return overdue || untouched;
};

const idOf = (value) => String(value?._id || value || '');

// One reminder a week per workspace, for the person whose tasks have gone quiet. Never blocks the request.
const reminding = new Set();   // two page loads at once must not both write the reminder
const remindAboutStaleTasks = async (user, workspace, tasks, day) => {
  const key = `${user._id}|${workspace._id}`;
  if (reminding.has(key)) return;
  reminding.add(key);
  try {
    const me = String(user._id);
    const mine = tasks.filter(t => needsCheck(t, Date.now(), day) && (t.assignedTo ? idOf(t.assignedTo) === me : idOf(t.createdBy) === me));
    if (!mine.length) return;
    const recent = await Notification.exists({
      recipient: user._id,
      type: 'task_stale',
      workspace: workspace._id,
      created_at: { $gte: new Date(Date.now() - STALE_AFTER_MS) },
    });
    if (recent) return;
    const one = mine.length === 1;
    await Notification.create({
      recipient: user._id,
      type: 'task_stale',
      workspace: workspace._id,
      message: `${mine.length} of your tasks in ${workspace.name} ${one ? 'is overdue or has' : 'are overdue or have'} not moved for a week. Open My Tasks to mark ${one ? 'it' : 'them'} done or confirm you are still on ${one ? 'it' : 'them'}.`,
    });
  } catch (err) {
    console.warn('Could not create stale-task reminder:', err.message);
  } finally {
    reminding.delete(key);
  }
};

const populateTask = (query) =>
  query.populate('assignedTo', 'name email').populate('createdBy', 'name email').populate('meeting', 'title');

// Tells a user they were given a task. Never blocks the request if it fails.
const notifyAssignee = async (task, workspace, actor, recipientId) => {
  try {
    await Notification.create({
      recipient: recipientId,
      type: 'task_assigned',
      task: task._id,
      workspace: workspace._id,
      invitedBy: actor._id,
      message: `${actor.name || actor.email} assigned you a task: "${task.title}" in ${workspace.name}.`,
    });
  } catch (err) {
    console.warn('Could not create task notification:', err.message);
  }
};

export const createTask = asyncHandler(async (req, res, next) => {
  const workspace = await Workspace.findById(req.params.id);
  if (!workspace) return next(new ErrorResponse('Workspace not found', 404));

  const requester = findMember(workspace, req.user._id);
  if (!requester) return next(new ErrorResponse('Not a member of this workspace', 403));

  const { title, description, status, priority, dueDate, assignedTo, meeting } = req.body;
  if (typeof title !== 'string' || !title.trim()) return next(new ErrorResponse('Task title is required', 400));

  if (meeting) {
    const found = typeof meeting === 'string' && /^[a-f\d]{24}$/i.test(meeting)
      ? await Meeting.exists({ _id: meeting, workspace: workspace._id })
      : null;
    if (!found) return next(new ErrorResponse('That meeting does not belong to this workspace', 400));
  }

  if (assignedTo) {
    if (!findMember(workspace, assignedTo)) {
      return next(new ErrorResponse('Assignee is not a member of this workspace', 400));
    }
    const isSelf = String(assignedTo) === String(req.user._id);
    if (!isSelf && !MANAGER_ROLES.includes(requester.role)) {
      return next(new ErrorResponse('Only admins and managers can assign tasks to others', 403));
    }
  }

  const task = await Task.create({
    title: title.trim(),
    description: description || '',
    status: status || 'Todo',
    priority: priority || 'Medium',
    dueDate: dueDate || null,
    workspace: req.params.id,
    assignedTo: assignedTo || null,
    createdBy: req.user._id,
    meeting: meeting || null,
  });

  if (assignedTo && String(assignedTo) !== String(req.user._id)) {
    await notifyAssignee(task, workspace, req.user, assignedTo);
  }

  const populated = await populateTask(Task.findById(task._id));
  res.status(201).json({ success: true, data: formatTask(populated) });
});

export const getWorkspaceTasks = asyncHandler(async (req, res, next) => {
  const workspace = await Workspace.findById(req.params.id);
  if (!workspace) return next(new ErrorResponse('Workspace not found', 404));

  const isMember = workspace.members.some(m => String(m.user) === String(req.user._id));
  if (!isMember) return next(new ErrorResponse('Not a member of this workspace', 403));

  const tasks = await Task.find({ workspace: req.params.id })
    .populate('assignedTo', 'name email')
    .populate('createdBy', 'name email')
    .populate('meeting', 'title')
    .sort({ created_at: -1 });

  // The person's own calendar day, so "overdue" matches what their screen shows
  const day = typeof req.query.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.query.today) && !Number.isNaN(Date.parse(req.query.today)) ? req.query.today : '';
  remindAboutStaleTasks(req.user, workspace, tasks, day);

  res.json({ success: true, data: tasks.map((task) => formatTask(task, day)) });
});

export const getUserTasks = asyncHandler(async (req, res) => {
  // Only workspaces the user still belongs to: removed members must not keep reading its tasks
  const workspaceIds = await Workspace.distinct('_id', { 'members.user': req.user._id });

  const tasks = await Task.find({
    workspace: { $in: workspaceIds },
    $or: [{ assignedTo: req.user._id }, { createdBy: req.user._id }],
  })
    .populate('workspace', 'name')
    .populate('assignedTo', 'name email')
    .populate('createdBy', 'name email')
    .populate('meeting', 'title')
    .sort({ created_at: -1 });

  res.json({ success: true, data: tasks.map(formatTask) });
});

export const updateTaskStatus = asyncHandler(async (req, res, next) => {
  const { status } = req.body;
  const allowed = ['Todo', 'InProgress', 'Completed', 'Blocked'];
  if (!allowed.includes(status)) {
    return next(new ErrorResponse(`Status must be one of: ${allowed.join(', ')}`, 400));
  }

  const task = await Task.findById(req.params.id);
  if (!task) return next(new ErrorResponse('Task not found', 404));

  const workspace = await Workspace.findById(task.workspace);
  if (!canManageTask(task, findMember(workspace, req.user._id), req.user._id)) {
    return next(new ErrorResponse('Not authorized to update this task', 403));
  }

  task.status = status;
  await task.save();

  const populated = await populateTask(Task.findById(task._id));
  res.json({ success: true, data: formatTask(populated) });
});

// "Still working on it": records that an open task was looked at, so it is not asked about again for a week
export const confirmTaskOpen = asyncHandler(async (req, res, next) => {
  if (!/^[a-f\d]{24}$/i.test(req.params.id)) return next(new ErrorResponse('Task not found', 404));
  const task = await Task.findById(req.params.id);
  if (!task) return next(new ErrorResponse('Task not found', 404));

  const workspace = await Workspace.findById(task.workspace);
  if (!canManageTask(task, findMember(workspace, req.user._id), req.user._id)) {
    return next(new ErrorResponse('Not authorized to update this task', 403));
  }

  task.checkedAt = new Date();
  await task.save();

  const populated = await populateTask(Task.findById(task._id));
  res.json({ success: true, data: formatTask(populated) });
});

export const updateTask = asyncHandler(async (req, res, next) => {
  const { title, description, priority, dueDate, assignedTo, status } = req.body;

  const task = await Task.findById(req.params.id);
  if (!task) return next(new ErrorResponse('Task not found', 404));

  const workspace = await Workspace.findById(task.workspace);
  const member = findMember(workspace, req.user._id);
  if (!canManageTask(task, member, req.user._id)) {
    return next(new ErrorResponse('Not authorized to edit this task', 403));
  }
  // Someone who is only the assignee may move the task along, but not rewrite or hand it off
  const editsDetails = [title, description, priority, dueDate, assignedTo].some(v => v !== undefined);
  if (editsDetails && !canEditTaskDetails(task, member, req.user._id)) {
    return next(new ErrorResponse('Only the task creator, admins and managers can edit this task. You can still change its status.', 403));
  }

  if (title !== undefined && (typeof title !== 'string' || !title.trim())) {
    return next(new ErrorResponse('Task title is required', 400));
  }

  const assigneeChanged = assignedTo !== undefined && String(assignedTo || '') !== String(task.assignedTo || '');
  // Taking someone else off a task is assigning too: only managers, or the person themselves
  if (assigneeChanged && !assignedTo && String(task.assignedTo) !== String(req.user._id) && !MANAGER_ROLES.includes(member.role)) {
    return next(new ErrorResponse('Only admins and managers can take a task away from someone else', 403));
  }
  if (assigneeChanged && assignedTo) {
    if (!findMember(workspace, assignedTo)) {
      return next(new ErrorResponse('Assignee is not a member of this workspace', 400));
    }
    if (String(assignedTo) !== String(req.user._id) && !MANAGER_ROLES.includes(member.role)) {
      return next(new ErrorResponse('Only admins and managers can assign tasks to others', 403));
    }
  }

  if (title !== undefined) task.title = title.trim();
  if (description !== undefined) task.description = description;
  if (priority !== undefined) task.priority = priority;
  if (dueDate !== undefined) task.dueDate = dueDate || null;
  if (assignedTo !== undefined) task.assignedTo = assignedTo || null;
  if (status !== undefined) task.status = status;
  await task.save();

  if (assigneeChanged && assignedTo && String(assignedTo) !== String(req.user._id)) {
    await notifyAssignee(task, workspace, req.user, assignedTo);
  }

  const populated = await populateTask(Task.findById(task._id));
  res.json({ success: true, data: formatTask(populated) });
});

export const deleteTask = asyncHandler(async (req, res, next) => {
  const task = await Task.findById(req.params.id);
  if (!task) return next(new ErrorResponse('Task not found', 404));

  const workspace = await Workspace.findById(task.workspace);
  const member = findMember(workspace, req.user._id);
  const canDelete = !!member && (
    String(task.createdBy) === String(req.user._id) ||
    MANAGER_ROLES.includes(member.role)
  );

  if (!canDelete) return next(new ErrorResponse('Not authorized to delete this task', 403));

  await task.deleteOne();
  // Don't leave "you were assigned ..." notifications pointing at a task that is gone
  await Notification.deleteMany({ task: task._id });
  res.json({ success: true, message: 'Task deleted' });
});

function formatTask(task, day = '') {
  return {
    id: task._id.toString(),
    title: task.title,
    description: task.description,
    status: task.status,
    priority: task.priority,
    dueDate: task.dueDate,
    workspace: task.workspace?._id
      ? { id: task.workspace._id.toString(), name: task.workspace.name }
      : task.workspace?.toString() || null,
    assignedTo: task.assignedTo?._id
      ? { id: task.assignedTo._id.toString(), name: task.assignedTo.name, email: task.assignedTo.email }
      : null,
    createdBy: task.createdBy?._id
      ? { id: task.createdBy._id.toString(), name: task.createdBy.name, email: task.createdBy.email }
      : null,
    meeting: task.meeting?._id
      ? { id: task.meeting._id.toString(), title: task.meeting.title }
      : null,
    created_at: task.created_at,
    updated_at: task.updated_at,
    needsCheck: needsCheck(task, Date.now(), day),
  };
}
