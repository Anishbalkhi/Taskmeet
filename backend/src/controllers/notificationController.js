import Notification from '../models/Notification.js';
import Workspace from '../models/Workspace.js';
import asyncHandler from '../middleware/asyncHandler.js';
import ErrorResponse from '../utils/ErrorResponse.js';

const withDetails = (query) => query
  .populate('task', 'title workspace')
  .populate('workspace', 'name')
  .populate('invitedBy', 'name email')
  .sort({ created_at: -1 });

export const getNotifications = asyncHandler(async (req, res) => {
  const latest = await withDetails(Notification.find({ recipient: req.user._id })).limit(50);

  // An invite that still needs an answer must stay reachable even when it is older than the newest 50
  const olderPendingInvites = await withDetails(Notification.find({
    recipient: req.user._id,
    type: 'workspace_invite',
    inviteStatus: 'pending',
    _id: { $nin: latest.map(n => n._id) },
  }));
  const notifications = [...latest, ...olderPendingInvites];

  // Counted from what is listed, so the badge never points at something the list does not show
  const unreadCount = notifications.filter((n) => !n.read).length;

  res.json({
    success: true,
    data: notifications.map(formatNotification),
    unreadCount,
  });
});

export const markAsRead = asyncHandler(async (req, res, next) => {
  const notif = await Notification.findOneAndUpdate(
    { _id: req.params.id, recipient: req.user._id },
    { read: true },
    { new: true }
  );
  if (!notif) return next(new ErrorResponse('Notification not found', 404));
  res.json({ success: true });
});

export const markAllAsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany({ recipient: req.user._id, read: false }, { read: true });
  res.json({ success: true });
});

export const acceptInvite = asyncHandler(async (req, res, next) => {
  const notif = await Notification.findOne({
    _id: req.params.id,
    recipient: req.user._id,
    type: 'workspace_invite',
    inviteStatus: 'pending',
  });
  if (!notif) return next(new ErrorResponse('Invite not found or already handled', 404));

  const workspace = await Workspace.findById(notif.workspace);
  if (!workspace) return next(new ErrorResponse('Workspace no longer exists', 404));

  const alreadyMember = workspace.members.some(m => String(m.user) === String(req.user._id));
  const role = notif.inviteRole || 'member';

  // The invite is only good while the person who sent it could still send it today
  const inviter = workspace.members.find(m => String(m.user) === String(notif.invitedBy));
  const inviterCanStillInvite = !!inviter && (
    ['owner', 'admin'].includes(inviter.role) ||
    (inviter.role === 'manager' && role !== 'admin') ||
    role === 'member'
  );
  if (!alreadyMember && !inviterCanStillInvite) {
    notif.inviteStatus = 'declined';
    notif.read = true;
    await notif.save();
    return next(new ErrorResponse('This invitation is no longer valid. Ask a workspace admin to invite you again.', 400));
  }

  if (!alreadyMember) {
    // One atomic update, so two accepts arriving together cannot add the same person twice
    await Workspace.updateOne(
      { _id: workspace._id, 'members.user': { $ne: req.user._id } },
      { $push: { members: { user: req.user._id, role, joinedAt: new Date() } } }
    );
  }

  notif.inviteStatus = 'accepted';
  notif.read = true;
  await notif.save();

  res.json({ success: true, message: `You joined ${workspace.name}!`, workspaceId: workspace._id });
});

export const declineInvite = asyncHandler(async (req, res, next) => {
  const notif = await Notification.findOne({
    _id: req.params.id,
    recipient: req.user._id,
    type: 'workspace_invite',
    inviteStatus: 'pending',
  });
  if (!notif) return next(new ErrorResponse('Invite not found or already handled', 404));

  notif.inviteStatus = 'declined';
  notif.read = true;
  await notif.save();

  res.json({ success: true, message: 'Invitation declined.' });
});

function formatNotification(n) {
  return {
    id: n._id.toString(),
    type: n.type,
    read: n.read,
    message: n.message,
    inviteStatus: n.inviteStatus,
    inviteRole: n.inviteRole,
    task: n.task ? { id: n.task._id.toString(), title: n.task.title } : null,
    workspace: n.workspace ? { id: n.workspace._id.toString(), name: n.workspace.name } : null,
    invitedBy: n.invitedBy ? { id: n.invitedBy._id.toString(), name: n.invitedBy.name, email: n.invitedBy.email } : null,
    created_at: n.created_at,
  };
}
