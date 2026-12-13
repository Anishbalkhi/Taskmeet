import Workspace from '../models/Workspace.js';
import Meeting from '../models/Meeting.js';
import Task from '../models/Task.js';
import asyncHandler from '../middleware/asyncHandler.js';
import ErrorResponse from '../utils/ErrorResponse.js';
import { extractTasksFromNotes } from '../services/meetingNotesService.js';
import { canTranscribe, transcribeAudio, logAiError, NOTE_LANGUAGES } from '../services/aiService.js';
import { sendTaskRecapEmail, emailIsConfigured, appUrl } from '../services/emailService.js';

const MAX_NOTES_LENGTH = 60000;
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

  const { tasks, method, summary, decisions } = await extractTasksFromNotes({ notes, members, today });

  // Members can only assign tasks to themselves, so don't propose anything they can't create
  const canAssignOthers = MANAGER_ROLES.includes(requester.role);
  const proposed = canAssignOthers
    ? tasks
    : tasks.map(t => (t.assignedTo && t.assignedTo !== String(req.user._id) ? { ...t, assignedTo: null } : t));

  res.json({ success: true, data: { tasks: proposed, method, summary, decisions } });
});

/* ---------- recordings ---------- */

// What the browser calls each kind of file, and what the AI expects it to be called
const AUDIO_TYPES = {
  'audio/mpeg': 'audio/mp3',
  'audio/mp3': 'audio/mp3',
  'audio/wav': 'audio/wav',
  'audio/x-wav': 'audio/wav',
  'audio/wave': 'audio/wav',
  'audio/ogg': 'audio/ogg',
  'audio/webm': 'audio/webm',
  'video/webm': 'audio/webm',
  'audio/mp4': 'audio/mp4',
  'audio/x-m4a': 'audio/mp4',
  'audio/m4a': 'audio/mp4',
  'video/mp4': 'audio/mp4',
  'audio/aac': 'audio/aac',
  'audio/flac': 'audio/flac',
  'audio/x-flac': 'audio/flac',
};

// Turns an uploaded recording into text. Nothing is saved: the text goes back to the notes box,
// where the user reads it and then runs the normal "find tasks" step.
// The language the person wants the words written in
const readLanguage = (req) => {
  const asked = String(req.headers['x-notes-language'] || '').toLowerCase();
  return NOTE_LANGUAGES.includes(asked) ? asked : 'spoken';
};

// Who the meeting screen showed as speaking, second by second: "0-12=Asha Verma;12-30=Asha Verma|Rohan Mehta".
// It comes from a web page, so only plain names get through, and no more than ten people.
const SPEAKER_NAME = /^[\p{L}\p{M}][\p{L}\p{M}\p{N} .'’-]{0,59}$/u;
const MAX_SPEAKERS = 10;
const readSpeakers = (req) => {
  const raw = String(req.headers['x-speakers'] || '');
  if (!raw || raw.length > 8000) return [];
  let text = '';
  try { text = decodeURIComponent(raw); } catch { return []; }
  const known = new Set();
  const out = [];
  for (const piece of text.split(';').slice(0, 150)) {
    const match = piece.match(/^(\d{1,4})-(\d{1,4})=(.+)$/s);
    if (!match) continue;
    const from = Number(match[1]);
    const to = Number(match[2]);
    if (to <= from || to > 1200) continue;
    const names = match[3].split('|').map((n) => n.trim()).filter((n) => SPEAKER_NAME.test(n)).filter((n) => {
      if (known.has(n)) return true;
      if (known.size >= MAX_SPEAKERS) return false;
      known.add(n);
      return true;
    });
    if (names.length) out.push({ from, to, names });
  }
  return out;
};

export const transcribeRecording = asyncHandler(async (req, res, next) => {
  const workspace = await Workspace.findById(req.params.id);
  if (!workspace) return next(new ErrorResponse('Workspace not found', 404));
  if (!workspace.members.some(m => String(m.user) === String(req.user._id))) {
    return next(new ErrorResponse('Not a member of this workspace', 403));
  }

  const kind = String(req.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
  const mimeType = AUDIO_TYPES[kind];
  if (!mimeType) return next(new ErrorResponse('That file type is not supported. Use MP3, M4A, WAV, OGG, WEBM, AAC or FLAC.', 415));
  if (!Buffer.isBuffer(req.body) || req.body.length === 0) return next(new ErrorResponse('The recording arrived empty. Please choose the file again.', 400));
  if (!canTranscribe()) return next(new ErrorResponse('Recordings cannot be read on this server yet, because it has no Gemini key. Paste your notes instead.', 503));

  try {
    const speakers = req.livePart ? readSpeakers(req) : [];
    const { text, cutOff, untranslated, why } = await transcribeAudio({ buffer: req.body, mimeType, language: readLanguage(req), speakers, live: !!req.livePart });
    // A quiet minute in a live meeting is normal, not a mistake
    if (!text && req.livePart) return res.json({ success: true, data: { transcript: '', cutOff: false } });
    if (!text) return next(new ErrorResponse('No speech was found in that recording.', 422));
    res.json({ success: true, data: { transcript: text, cutOff, named: speakers.length > 0, ...(untranslated ? { untranslated, why } : {}) } });
  } catch (error) {
    logAiError('Transcription AI', error);
    const timedOut = error?.name === 'TimeoutError' || error?.name === 'AbortError';
    next(new ErrorResponse(
      error?.status === 429 ? 'The AI is busy right now. Try again in a minute.'
        : timedOut ? 'That recording took too long to read. Try a shorter one.'
        : 'The recording could not be read. Try again, or use a shorter recording.',
      502,
    ));
  }
});

/* ---------- saved meetings ---------- */

const findRequester = (workspace, userId) =>
  workspace?.members.find(m => String(m.user) === String(userId));

// The longer description of a meeting, written on request
export const formatReport = (report) => (report?.overview ? {
  overview: report.overview,
  topics: (report.topics || []).map((t) => ({ title: t.title, points: t.points || [] })),
  people: (report.people || []).map((p) => ({ name: p.name, points: p.points || [] })),
  questions: report.questions || [],
  language: report.language || 'english',
  written_at: report.written_at || null,
} : null);

const formatMeeting = (meeting, withNotes = false) => ({
  id: meeting._id.toString(),
  title: meeting.title,
  series: meeting.series || '',
  summary: meeting.summary || '',
  decisions: meeting.decisions || [],
  createdBy: meeting.createdBy?._id
    ? { id: meeting.createdBy._id.toString(), name: meeting.createdBy.name, email: meeting.createdBy.email }
    : null,
  created_at: meeting.created_at,
  ...(withNotes ? { notes: meeting.notes, report: formatReport(meeting.report) } : {}),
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

  if (req.body.series !== undefined && typeof req.body.series !== 'string') {
    return next(new ErrorResponse('Repeating meeting name must be text', 400));
  }
  const series = (req.body.series || '').trim().replace(/\s+/g, ' ');
  if (series.length > 120) return next(new ErrorResponse('Repeating meeting name is too long (120 characters at most)', 400));

  const summary = typeof req.body.summary === 'string' ? req.body.summary.trim().slice(0, 1000) : '';
  const decisions = (Array.isArray(req.body.decisions) ? req.body.decisions : [])
    .filter((d) => typeof d === 'string' && d.trim())
    .slice(0, 12)
    .map((d) => d.trim().slice(0, 300));

  const meeting = await Meeting.create({ title, notes, series, summary, decisions, workspace: workspace._id, createdBy: req.user._id });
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

// Emails each person the open tasks they own from this meeting. Only on a person's click, and not twice in a row.
const RECAP_WAIT_MS = 10 * 60 * 1000;
const MAX_RECAP_PEOPLE = 30;

export const emailRecap = asyncHandler(async (req, res, next) => {
  const { meeting, requester } = await loadMeeting(req, next);
  if (!meeting) return;
  const workspace = await Workspace.findById(req.params.id);
  if (!workspace) return next(new ErrorResponse('Workspace not found', 404));
  const isCreator = String(meeting.createdBy?._id || meeting.createdBy) === String(req.user._id);
  if (!isCreator && !MANAGER_ROLES.includes(requester.role)) {
    return next(new ErrorResponse('Only the person who added this meeting, or a manager, can email its tasks', 403));
  }
  if (meeting.recapSentAt && Date.now() - meeting.recapSentAt.getTime() < RECAP_WAIT_MS) {
    return next(new ErrorResponse('These tasks were emailed a few minutes ago. Wait ten minutes before sending again.', 429));
  }

  const members = new Set(workspace.members.map((m) => String(m.user)));
  const tasks = await Task.find({ meeting: meeting._id, status: { $ne: 'Completed' }, assignedTo: { $ne: null } })
    .populate('assignedTo', 'name email').sort({ created_at: 1 });
  const byPerson = new Map();
  tasks.forEach((task) => {
    const person = task.assignedTo;
    // Not to yourself, and not to someone who has left the workspace
    if (!person?.email || String(person._id) === String(req.user._id) || !members.has(String(person._id))) return;
    const entry = byPerson.get(String(person._id)) || { person, tasks: [] };
    entry.tasks.push({
      title: task.title,
      due: task.dueDate ? new Date(task.dueDate).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }) : '',
    });
    byPerson.set(String(person._id), entry);
  });
  const people = [...byPerson.values()].slice(0, MAX_RECAP_PEOPLE);
  if (!people.length) return next(new ErrorResponse('Nobody else has open tasks from this meeting.', 400));
  if (!emailIsConfigured()) return next(new ErrorResponse('Email is not set up on this server, so nothing was sent.', 503));

  // Marked before sending, in one step, so two clicks at the same moment cannot send two rounds
  const mark = new Date();
  const claimed = await Meeting.findOneAndUpdate(
    { _id: meeting._id, $or: [{ recapSentAt: null }, { recapSentAt: { $exists: false } }, { recapSentAt: { $lte: new Date(mark.getTime() - RECAP_WAIT_MS) } }] },
    { recapSentAt: mark },
  );
  if (!claimed) return next(new ErrorResponse('These tasks were emailed a few minutes ago. Wait ten minutes before sending again.', 429));

  let sent = 0;
  for (const { person, tasks: own } of people) {
    try {
      await sendTaskRecapEmail(person.email, person.name || 'there', {
        meetingTitle: meeting.title,
        senderName: req.user.name || 'A teammate',
        workspaceName: workspace.name,
        tasks: own.slice(0, 30),
        url: `${appUrl()}/dashboard/meetings/${meeting._id}?ws=${workspace._id}`,
      });
      sent += 1;
    } catch (error) {
      console.error(`Recap email: ${error?.message || error}`);
    }
  }
  if (!sent) {
    // Only this attempt's own mark is taken back
    await Meeting.updateOne({ _id: meeting._id, recapSentAt: mark }, { recapSentAt: null });
    return next(new ErrorResponse('The emails could not be sent. Please try again later.', 502));
  }
  res.json({ success: true, data: { sent, failed: people.length - sent } });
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

// Removes only the notes text (for example a live meeting's transcript). The meeting, its summary,
// its decisions and its tasks stay.
export const deleteMeetingNotes = asyncHandler(async (req, res, next) => {
  const { meeting, requester } = await loadMeeting(req, next);
  if (!meeting) return;

  const isCreator = String(meeting.createdBy?._id) === String(req.user._id);
  if (!isCreator && !MANAGER_ROLES.includes(requester.role)) {
    return next(new ErrorResponse('Only the person who added this meeting, admins and managers can delete its notes', 403));
  }

  meeting.notes = '';
  await meeting.save();
  res.json({ success: true, message: 'Notes deleted.' });
});

/* ---------- repeating meetings and their verdict ---------- */

const MIN_MEETINGS = 3;     // a series needs this many meetings before it gets a verdict
const KEEP_AT = 70;         // % of action items finished
const CANCEL_BELOW = 30;
const CARRIED_LIMIT = 3;    // this many items open across 2+ later meetings means "fix"

const cleanSeries = (value) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '');

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Works out keep / fix / cancel for one series. `meetings` is oldest first, each with total and done.
// The newest meeting is left out of the score because its tasks have not had time to get done.
export const judgeSeries = (meetings) => {
  const count = meetings.length;
  const scored = meetings.slice(0, -1);
  const total = scored.reduce((sum, m) => sum + m.total, 0);
  const done = scored.reduce((sum, m) => sum + m.done, 0);
  const percent = total ? Math.round((done / total) * 100) : null;
  // Open items from meetings that have had at least two meetings after them
  const carried = meetings.slice(0, -2).reduce((sum, m) => sum + (m.total - m.done), 0);
  const base = { count, total, done, percent, carried };

  if (count < MIN_MEETINGS) {
    const missing = MIN_MEETINGS - count;
    return { ...base, verdict: 'pending', reason: `${plural(count, 'meeting')} so far. ${missing === 1 ? 'One more is' : `${missing} more are`} needed before this can be scored.` };
  }

  const summary = `${plural(count, 'meeting')}. Not counting the latest: ${plural(total, 'action item')}, ${done} finished.`;
  const carriedNote = carried > 0 ? ` ${plural(carried, 'item')} ${carried === 1 ? 'has' : 'have'} stayed open for 2 or more meetings.` : '';

  if (meetings.slice(-3).every((m) => m.total === 0)) {
    return { ...base, verdict: 'cancel', reason: 'The last 3 meetings produced no action items.' };
  }
  if (total === 0) {
    return { ...base, verdict: 'cancel', reason: `${plural(count, 'meeting')}, and none before the latest produced an action item.` };
  }
  if (percent < CANCEL_BELOW) return { ...base, verdict: 'cancel', reason: summary + carriedNote };
  if (percent >= KEEP_AT && carried < CARRIED_LIMIT) return { ...base, verdict: 'keep', reason: summary + carriedNote };
  return { ...base, verdict: 'fix', reason: summary + carriedNote };
};

// One entry per repeating meeting, with its verdict. Managers and up only: a "cancel" label
// on someone's meeting is not something to show the whole team by default.
export const getMeetingSeries = asyncHandler(async (req, res, next) => {
  const workspace = await Workspace.findById(req.params.id);
  if (!workspace) return next(new ErrorResponse('Workspace not found', 404));
  const requester = findRequester(workspace, req.user._id);
  if (!requester) return next(new ErrorResponse('Not a member of this workspace', 403));
  if (!MANAGER_ROLES.includes(requester.role)) {
    return next(new ErrorResponse('Only owners, admins and managers can see meeting verdicts', 403));
  }

  const meetings = await Meeting.find({ workspace: workspace._id, series: { $nin: ['', null] } })
    .select('title series created_at')
    .sort({ created_at: 1 });
  const tasks = await Task.find({ meeting: { $in: meetings.map(m => m._id) } }).select('meeting status');

  const counts = new Map();
  tasks.forEach((task) => {
    const key = String(task.meeting);
    const entry = counts.get(key) || { total: 0, done: 0 };
    entry.total += 1;
    if (task.status === 'Completed') entry.done += 1;
    counts.set(key, entry);
  });

  // "Weekly Sync" and "weekly sync" are the same series
  const groups = new Map();
  meetings.forEach((meeting) => {
    const key = meeting.series.toLowerCase();
    if (!groups.has(key)) groups.set(key, { name: meeting.series, meetings: [] });
    const { total = 0, done = 0 } = counts.get(String(meeting._id)) || {};
    groups.get(key).meetings.push({ id: meeting._id.toString(), title: meeting.title, created_at: meeting.created_at, total, done });
  });

  const order = { cancel: 0, fix: 1, keep: 2, pending: 3 };
  const data = [...groups.values()]
    .map((group) => ({ name: group.name, ...judgeSeries(group.meetings), meetings: group.meetings }))
    .sort((a, b) => order[a.verdict] - order[b.verdict] || a.name.localeCompare(b.name));

  res.json({ success: true, data });
});

// Puts a meeting into a repeating series, or takes it out when the name is empty
export const updateMeetingSeries = asyncHandler(async (req, res, next) => {
  const { meeting, requester } = await loadMeeting(req, next);
  if (!meeting) return;

  const isCreator = String(meeting.createdBy?._id) === String(req.user._id);
  if (!isCreator && !MANAGER_ROLES.includes(requester.role)) {
    return next(new ErrorResponse('Only the person who added this meeting, admins and managers can change it', 403));
  }
  // Left out entirely (an empty or mistyped request) must not quietly take the meeting out of its series
  if (typeof req.body.series !== 'string') {
    return next(new ErrorResponse('Repeating meeting name must be text', 400));
  }
  const series = cleanSeries(req.body.series);
  if (series.length > 120) return next(new ErrorResponse('Repeating meeting name is too long (120 characters at most)', 400));

  meeting.series = series;
  await meeting.save();
  res.json({ success: true, data: formatMeeting(meeting, true) });
});
