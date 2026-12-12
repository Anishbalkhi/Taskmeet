import Workspace from '../models/Workspace.js';
import User from '../models/User.js';
import Notification from '../models/Notification.js';
import Task from '../models/Task.js';
import Meeting from '../models/Meeting.js';
import asyncHandler from '../middleware/asyncHandler.js';
import ErrorResponse from '../utils/ErrorResponse.js';
import { sendWorkspaceInviteEmail } from '../services/emailService.js';

export const createWorkspace = asyncHandler(async (req, res, next) => {
  const { name, description } = req.body;
  if (typeof name !== 'string' || !name.trim()) {
    return next(new ErrorResponse('Workspace name is required', 400));
  }

  const workspace = await Workspace.create({
    name: name.trim(),
    description: description || '',
    owner: req.user._id,
    members: [{ user: req.user._id, role: 'owner' }],
  });

  res.status(201).json({
    success: true,
    ...formatWorkspace(workspace, req.user._id),
  });
});

export const getAllWorkspaces = asyncHandler(async (req, res) => {
  const workspaces = await Workspace.find({ 'members.user': req.user._id });

  const result = workspaces.map(ws => {
    const member = ws.members.find(m => String(m.user) === String(req.user._id));
    return {
      id: ws._id,
      name: ws.name,
      description: ws.description,
      role: member?.role || 'member',
      memberCount: ws.members.length,
      created_at: ws.created_at,
    };
  });

  res.json({ success: true, data: result });
});

export const getWorkspaceMembers = asyncHandler(async (req, res, next) => {
  const workspace = await Workspace.findById(req.params.id).populate('members.user', 'name email');
  if (!workspace) return next(new ErrorResponse('Workspace not found', 404));

  // m.user is null when a member's account has been deleted
  const isMember = workspace.members.some(m => m.user && String(m.user._id) === String(req.user._id));
  if (!isMember) return next(new ErrorResponse('Not a member of this workspace', 403));

  const members = workspace.members.filter(m => m.user).map(m => ({
    id: m.user._id,
    name: m.user.name,
    email: m.user.email,
    role: m.role,
    joinedAt: m.joinedAt,
  }));

  res.json({ success: true, data: members });
});

export const inviteMember = asyncHandler(async (req, res, next) => {
  const { role: inviteRole } = req.body;
  const email = typeof req.body.email === 'string' ? req.body.email.trim() : '';
  if (!email) return next(new ErrorResponse('Email is required', 400));

  const allowed = ['member', 'manager', 'admin'];
  const memberRole = allowed.includes(inviteRole) ? inviteRole : 'member';

  const workspace = await Workspace.findById(req.params.id);
  if (!workspace) return next(new ErrorResponse('Workspace not found', 404));

  const requester = workspace.members.find(m => String(m.user) === String(req.user._id));
  // Anyone in the workspace can invite, but nobody can hand out a role above their own
  if (!requester) {
    return next(new ErrorResponse('Not authorized to invite members', 403));
  }
  if (memberRole !== 'member' && !['owner', 'admin', 'manager'].includes(requester.role)) {
    return next(new ErrorResponse('Members can only invite other members', 403));
  }
  if (memberRole === 'admin' && requester.role === 'manager') {
    return next(new ErrorResponse('Only owners and admins can invite admins', 403));
  }

  const invitee = await User.findOne({ email: email.toLowerCase() });
  if (!invitee) return next(new ErrorResponse('No user found with that email. They must register first.', 404));

  const alreadyMember = workspace.members.some(m => String(m.user) === String(invitee._id));
  if (alreadyMember) return next(new ErrorResponse('User is already a member', 400));

  const existingInvite = await Notification.findOne({
    recipient: invitee._id,
    type: 'workspace_invite',
    workspace: workspace._id,
    inviteStatus: 'pending',
  });
  if (existingInvite) return next(new ErrorResponse('An invitation is already pending for this user', 400));

  await Notification.create({
    recipient: invitee._id,
    type: 'workspace_invite',
    workspace: workspace._id,
    invitedBy: req.user._id,
    inviteRole: memberRole,
    message: `${req.user.name || req.user.email} invited you to join "${workspace.name}" as ${memberRole}.`,
  });

  // Also send email notification
  sendWorkspaceInviteEmail(
    invitee.email,
    invitee.name || invitee.email,
    req.user.name || req.user.email,
    workspace.name,
    memberRole
  ).catch(err => console.error('Invite email failed:', err.message));

  res.json({
    success: true,
    message: `Invitation sent to ${invitee.name || invitee.email}. They'll see it in their notifications.`,
  });
});

export const updateWorkspace = asyncHandler(async (req, res, next) => {
  const workspace = await Workspace.findById(req.params.id);
  if (!workspace) return next(new ErrorResponse('Workspace not found', 404));

  const requester = workspace.members.find(m => String(m.user) === String(req.user._id));
  if (!requester || !['owner', 'admin'].includes(requester.role)) {
    return next(new ErrorResponse('Not authorized to update this workspace', 403));
  }

  const { name, description } = req.body;
  if (name !== undefined) {
    if (typeof name !== 'string' || !name.trim()) {
      return next(new ErrorResponse('Workspace name is required', 400));
    }
    workspace.name = name.trim();
  }
  if (description !== undefined) workspace.description = String(description);
  await workspace.save();

  res.json({ success: true, data: formatWorkspace(workspace, req.user._id) });
});

export const deleteWorkspace = asyncHandler(async (req, res, next) => {
  const workspace = await Workspace.findById(req.params.id);
  if (!workspace) return next(new ErrorResponse('Workspace not found', 404));

  const requester = workspace.members.find(m => String(m.user) === String(req.user._id));
  if (!requester || requester.role !== 'owner') {
    return next(new ErrorResponse('Only the workspace owner can delete it', 403));
  }

  // Everything that only exists inside this workspace goes with it
  const taskIds = await Task.find({ workspace: workspace._id }).distinct('_id');
  await Notification.deleteMany({ $or: [{ workspace: workspace._id }, { task: { $in: taskIds } }] });
  await Task.deleteMany({ workspace: workspace._id });
  await Meeting.deleteMany({ workspace: workspace._id });
  await workspace.deleteOne();

  res.json({ success: true, message: 'Workspace deleted' });
});

export const removeMember = asyncHandler(async (req, res, next) => {
  const workspace = await Workspace.findById(req.params.id);
  if (!workspace) return next(new ErrorResponse('Workspace not found', 404));

  const requester = workspace.members.find(m => String(m.user) === String(req.user._id));
  // Anyone except the owner may remove themselves, which is how a member leaves a workspace
  const leaving = String(req.params.memberId) === String(req.user._id);
  if (!requester || (!leaving && !['owner', 'admin'].includes(requester.role))) {
    return next(new ErrorResponse('Not authorized to remove members', 403));
  }

  const target = workspace.members.find(m => String(m.user) === String(req.params.memberId));
  if (!target) return next(new ErrorResponse('Member not found in workspace', 404));

  if (target.role === 'owner') {
    return next(new ErrorResponse(leaving ? 'The owner cannot leave the workspace' : 'Cannot remove the workspace owner', 400));
  }
  if (!leaving && target.role === 'admin' && requester.role !== 'owner') {
    return next(new ErrorResponse('Only the workspace owner can remove an admin', 403));
  }

  // Taken out in one step, so someone accepting an invite at the same moment is not dropped
  await Workspace.updateOne({ _id: workspace._id }, { $pull: { members: { user: target.user } } });

  // Their tasks stay in the workspace but go back to unassigned
  await Task.updateMany({ workspace: workspace._id, assignedTo: target.user }, { assignedTo: null });
  // They no longer see this workspace, so its task notices go too
  await Notification.deleteMany({ recipient: target.user, workspace: workspace._id, type: { $in: ['task_assigned', 'task_stale'] } });

  res.json({ success: true, message: leaving ? 'You left the workspace' : 'Member removed' });
});

function formatWorkspace(ws, userId) {
  const member = ws.members.find(m => String(m.user) === String(userId));
  return {
    id: ws._id,
    name: ws.name,
    description: ws.description,
    role: member?.role || 'owner',
    memberCount: ws.members.length,
    created_at: ws.created_at,
  };
}
