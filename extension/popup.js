const API = 'https://meettask-backend.onrender.com/api';
const APP = 'https://taskmeet-kappa.vercel.app';
const $ = (id) => document.getElementById(id);
const send = (type, extra = {}) => chrome.runtime.sendMessage({ target: 'background', type, ...extra });

let state = { phase: 'idle' };
let tabId = null;
let tabOk = false;

const clock = (ms) => {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = String(total % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};

const showTime = () => {
  if (state.phase !== 'listening' && state.phase !== 'paused') return;
  const until = state.phase === 'paused' ? state.pausedAt : Date.now();
  $('timer').textContent = clock(until - state.startedAt - (state.pausedTotal || 0));
};

// One line on how the last meeting went, so a missing side is easy to spot
const lastMeeting = (last) => {
  if (!last?.call) return '';
  const side = (name, s) => (s ? `${name}: ${s.written} written, ${s.quiet} quiet, ${s.lost} lost` : `${name}: microphone not captured`);
  const named = last.call.named ? ` Names were put on ${last.call.named} of the call's parts.` : last.call.written ? ' The speakers in the call were not recognised.' : '';
  return `Last meeting, in parts. ${side('The call', last.call)}. ${side('You', last.you)}.${named}`;
};

// The shortcuts as Chrome really set them: it leaves one out when another extension already uses the keys
chrome.commands.getAll().then((commands) => {
  const key = (name) => commands.find((c) => c.name === name)?.shortcut || '';
  const open = key('_execute_action');
  const pauseKey = key('toggle-pause');
  const parts = [];
  if (open) parts.push(`${open} opens this`);
  if (pauseKey) parts.push(`${pauseKey} pauses`);
  $('keys').textContent = parts.length === 2 ? `Shortcuts: ${parts.join(', ')}.`
    : `${parts.length ? `Shortcut: ${parts[0]}. ` : ''}Set ${open ? 'a pause shortcut' : 'shortcuts'} at chrome://extensions/shortcuts.`;
  $('keys').hidden = false;
}).catch(() => {});

// Transcripts of the last few meetings, kept in this browser so none is lost
const showRecent = (history) => {
  const list = Array.isArray(history) ? history : [];
  const key = list.map((h) => h.id).join(',');
  $('recent').hidden = !list.length;
  if ($('recentList').dataset.shown === key) return;
  $('recentList').dataset.shown = key;
  $('recentList').textContent = '';
  list.forEach((h) => {
    const item = document.createElement('li');
    const text = document.createElement('span');
    text.textContent = h.title || 'Meeting';
    const when = document.createElement('small');
    when.textContent = new Date(h.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    text.append(when);
    const open = document.createElement('button');
    open.type = 'button';
    open.className = 'quiet';
    open.textContent = 'Open';
    open.setAttribute('aria-label', `Open ${h.title || 'meeting'} in MeetTask`);
    open.addEventListener('click', () => send('ui-reopen', { id: h.id }));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'quiet';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', `Remove ${h.title || 'meeting'} from this list`);
    // This list holds the only copy until the meeting is saved in MeetTask, so removing takes a second press
    let sure = false;
    remove.addEventListener('click', () => {
      if (sure) { send('ui-forget', { id: h.id }); return; }
      sure = true;
      remove.textContent = 'Really remove?';
      remove.classList.add('late');
      setTimeout(() => { sure = false; remove.textContent = 'Remove'; remove.classList.remove('late'); }, 4000);
    });
    const sum = document.createElement('button');
    sum.type = 'button';
    sum.className = 'quiet';
    sum.textContent = 'Summary';
    sum.setAttribute('aria-label', `Show the summary and tasks of ${h.title || 'meeting'}`);
    const box = document.createElement('li');
    box.hidden = true;
    sum.addEventListener('click', () => showSummary(h, box, sum));
    item.append(text, sum, open, remove);
    $('recentList').append(item, box);
  });
};

const render = async () => {
  const stored = await chrome.storage.local.get(['state', 'problem', 'token', 'workspaceId', 'saveTo', 'last', 'history']);
  showRecent(stored.history);
  state = stored.state || { phase: 'idle' };
  const connected = Boolean(stored.token && (stored.saveTo || stored.workspaceId));
  const active = state.phase === 'listening' || state.phase === 'paused';

  $('problem').textContent = stored.problem || '';
  $('problem').hidden = !stored.problem || state.phase !== 'idle';
  isConnected = connected;
  $('tabs').hidden = !connected;
  if (!connected && tab !== 'meeting') pick('meeting');
  $('connect').hidden = connected || state.phase !== 'idle';
  $('idle').hidden = !connected || state.phase !== 'idle';
  $('live').hidden = !active;
  $('finishing').hidden = state.phase !== 'finishing';
  $('saveBox').hidden = !connected || state.phase === 'finishing';
  $('end').hidden = !active;

  $('last').textContent = lastMeeting(stored.last);
  $('last').hidden = !$('last').textContent;
  $('start').disabled = !tabOk;
  $('wrongTab').hidden = tabOk;
  $('state').textContent = state.phase === 'paused' ? 'Paused. Nothing is being heard.' : 'Listening';
  $('state').className = state.phase === 'paused' ? 'state' : 'state on';
  $('pause').textContent = state.phase === 'paused' ? 'Resume' : 'Pause';
  showTime();
};

// The language the notes are written in, remembered between meetings
chrome.storage.local.get('language').then(({ language }) => { if (language) $('language').value = language; });
$('language').addEventListener('change', () => chrome.storage.local.set({ language: $('language').value }));

const loadWorkspaces = async () => {
  const { token, workspaceId, saveTo } = await chrome.storage.local.get(['token', 'workspaceId', 'saveTo']);
  const select = $('saveTo');
  const fill = (list, chosen) => {
    select.textContent = '';
    list.forEach((w) => {
      const option = document.createElement('option');
      option.value = w.id;
      option.textContent = w.name;
      select.append(option);
    });
    if (list.some((w) => w.id === chosen)) select.value = chosen;
  };
  const current = saveTo || workspaceId;
  if (!token || !current) return;
  fill([{ id: current, name: 'The workspace open in MeetTask' }], current);
  try {
    const res = await fetch(`${API}/workspaces`, { headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) {
      await chrome.storage.local.remove('token');
      return;
    }
    if (!res.ok) return;
    const list = ((await res.json())?.data || []).filter((w) => w && w.id && w.name).map((w) => ({ id: String(w.id), name: String(w.name) }));
    if (!list.length) return;
    const chosen = list.some((w) => w.id === current) ? current : list[0].id;
    fill(list, chosen);
    if (chosen !== saveTo) await chrome.storage.local.set({ saveTo: chosen });
  } catch {
    // the server is waking up or offline: the open workspace stays selected
  }
};

$('saveTo').addEventListener('change', () => chrome.storage.local.set({ saveTo: $('saveTo').value }));
$('openSetup').addEventListener('click', () => chrome.tabs.create({ url: chrome.runtime.getURL('setup.html') }));

$('copy').addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText($('say').textContent);
    $('copy').textContent = 'Copied. Paste it in the meeting chat.';
  } catch {
    $('copy').textContent = 'Could not copy. Select the text above.';
  }
});

$('start').addEventListener('click', async () => {
  $('start').disabled = true;
  await send('ui-start', { tabId });
  render();
});
$('pause').addEventListener('click', async () => {
  await send(state.phase === 'paused' ? 'ui-resume' : 'ui-pause');
  render();
});
$('end').addEventListener('click', async () => {
  $('end').disabled = true;
  await chrome.storage.local.set({ saveTo: $('saveTo').value || undefined });
  await send('ui-stop', { tabId });
  render();
});

// While listening: live sound bars for each side, and the last things written down
const barWidth = (level) => `${Math.min(100, Math.round(Math.sqrt(level || 0) * 140))}%`;
const poll = async () => {
  if (state.phase !== 'listening' && state.phase !== 'paused') return;
  let status = null;
  try {
    status = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'status' });
  } catch {
    return;
  }
  if (!status) return;
  const paused = state.phase === 'paused';
  $('callBar').style.width = paused ? '0' : barWidth(status.call);
  $('youBar').style.width = paused || status.you === null ? '0' : barWidth(status.you);
  $('noMic').hidden = status.you !== null;
  $('echo').hidden = paused || !status.echo;
  $('unnamed').hidden = paused || !status.unnamed;
  const speaking = Array.isArray(status.speaking) ? status.speaking : [];
  $('speaking').textContent = speaking.length ? `Speaking now: ${speaking.join(', ')}` : '';
  $('speaking').hidden = paused || !speaking.length;
  const heard = $('heard');
  const lines = Array.isArray(status.tail) ? status.tail : [];
  if (heard.dataset.shown !== lines.join('\n')) {
    heard.dataset.shown = lines.join('\n');
    heard.textContent = '';
    lines.forEach((line) => {
      const p = document.createElement('p');
      p.textContent = line;
      heard.append(p);
    });
    heard.scrollTop = heard.scrollHeight;
  }
  heard.hidden = !lines.length;
};
setInterval(poll, 600);

// Tasks MeetTask has heard so far in this meeting
$('spot').addEventListener('click', async () => {
  $('spot').disabled = true;
  $('spot').textContent = 'Looking...';
  let result = null;
  try {
    result = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'tasks' });
  } catch {
    result = { problem: 'MeetTask is not listening.' };
  }
  $('spot').disabled = false;
  $('spot').textContent = 'Tasks heard so far';
  const tasks = Array.isArray(result?.tasks) ? result.tasks : [];
  $('spotNote').textContent = result?.problem || result?.note || '';
  $('spotNote').hidden = !$('spotNote').textContent;
  $('spotList').textContent = '';
  tasks.forEach((t) => {
    const item = document.createElement('li');
    const text = document.createElement('span');
    text.textContent = t.title;
    const detail = document.createElement('small');
    detail.textContent = [t.owner || 'No owner yet', t.due ? `due ${t.due}` : 'no date'].join(', ');
    text.append(detail);
    item.append(text);
    $('spotList').append(item);
  });
  $('spotList').hidden = !tasks.length;
});

$('noteForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const text = $('note').value.trim();
  if (!text) return;
  $('note').value = '';
  try {
    await chrome.runtime.sendMessage({ target: 'offscreen', type: 'note', text });
  } catch {
    // listening has already ended
  }
  poll();
});

// ---- the other two tabs: my tasks, and today's meetings and notifications ----
let tab = 'meeting';
let isConnected = false;
const pad = (n) => String(n).padStart(2, '0');
const localDay = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const openSite = (path) => chrome.tabs.create({ url: `${APP}${path}` });

const api = async (path, { method = 'GET', body, timeout = 25000 } = {}) => {
  const { token } = await chrome.storage.local.get('token');
  if (!token) throw new Error('Connect your MeetTask account first.');
  let res = null;
  try {
    res = await fetch(`${API}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(timeout),
    });
  } catch {
    throw new Error('MeetTask did not answer. It may be waking up: try again in a minute.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw new Error('You are signed out. Open MeetTask and sign in again.');
  if (!res.ok) throw new Error(typeof data.message === 'string' && data.message ? data.message : 'MeetTask could not do that. Try again.');
  return data;
};

// Who is signed in, asked once for each sign-in
const myId = async () => {
  const { token, me } = await chrome.storage.local.get(['token', 'me']);
  if (me && me.token === token && me.id) return me.id;
  const id = String((await api('/auth/me')).user?.id || '');
  if (!id) throw new Error('MeetTask could not tell who is signed in.');
  await chrome.storage.local.set({ me: { id, token } });
  return id;
};

const say = (id, text) => { $(id).textContent = text || ''; $(id).hidden = !text; };
const shortDay = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

const taskRow = (t, today) => {
  const day = (t.dueDate || '').slice(0, 10);
  const item = document.createElement('li');
  const text = document.createElement('span');
  text.textContent = t.title;
  const detail = document.createElement('small');
  const due = !day ? 'no date' : day === today ? 'due today' : day < today ? `was due ${shortDay(day)}` : `due ${shortDay(day)}`;
  detail.textContent = [t.workspace?.name, due].filter(Boolean).join(', ');
  if (day && day < today) detail.className = 'late';
  text.append(detail);
  const done = document.createElement('button');
  done.type = 'button';
  done.className = 'quiet';
  done.textContent = 'Done';
  done.setAttribute('aria-label', `Mark "${t.title}" as done`);
  done.addEventListener('click', async () => {
    done.disabled = true;
    try {
      await api(`/tasks/${t.id}/status`, { method: 'PATCH', body: { status: 'Completed' } });
      say('mineNote', `Marked done: ${t.title}`);
      loadMine(true);
    } catch (error) {
      done.disabled = false;
      say('mineNote', error.message);
    }
  });
  item.append(text, done);
  return item;
};

const MINE_MAX = 12;
const loadMine = async (quiet = false) => {
  if (!quiet) say('mineNote', 'Loading your tasks...');
  let open = [];
  try {
    const id = await myId();
    open = ((await api('/tasks')).data || []).filter((t) => t && t.assignedTo?.id === id && t.status !== 'Completed');
  } catch (error) {
    say('mineNote', error.message);
    return;
  }
  const today = localDay();
  const day = (t) => (t.dueDate || '').slice(0, 10);
  const byDay = (a, b) => (day(a) || '9999').localeCompare(day(b) || '9999');
  const groups = [
    ['Overdue', open.filter((t) => day(t) && day(t) < today).sort(byDay)],
    ['Due today', open.filter((t) => day(t) === today)],
    ['Coming up', open.filter((t) => !day(t) || day(t) > today).sort(byDay)],
  ];
  const lists = $('mineLists');
  lists.textContent = '';
  let room = MINE_MAX;
  groups.forEach(([name, tasks]) => {
    if (!tasks.length || room <= 0) return;
    const heading = document.createElement('h2');
    heading.textContent = `${name} (${tasks.length})`;
    const list = document.createElement('ul');
    list.className = 'list';
    tasks.slice(0, room).forEach((t) => list.append(taskRow(t, today)));
    room -= Math.min(room, tasks.length);
    lists.append(heading, list);
  });
  const hiddenCount = open.length - (MINE_MAX - room);
  if (!quiet || !open.length) say('mineNote', !open.length ? 'Nothing is waiting on you.' : hiddenCount > 0 ? `Showing ${MINE_MAX - room} of ${open.length}. Open all my tasks for the rest.` : '');
};

$('addForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const title = $('addTitle').value.trim();
  if (!title) return;
  const { saveTo, workspaceId } = await chrome.storage.local.get(['saveTo', 'workspaceId']);
  const workspace = $('saveTo').value || saveTo || workspaceId;
  const button = $('addForm').querySelector('button');
  button.disabled = true;
  try {
    await api(`/workspaces/${workspace}/tasks`, { method: 'POST', body: { title, assignedTo: await myId() } });
    $('addTitle').value = '';
    const name = $('saveTo').selectedOptions[0]?.textContent || 'your workspace';
    await loadMine(true);
    say('mineNote', `Added to ${name}.`);
  } catch (error) {
    say('mineNote', error.message);
  }
  button.disabled = false;
});

const loadNotifications = async () => {
  let data = null;
  try {
    data = await api('/notifications');
  } catch (error) {
    say('notifNote', error.message);
    return;
  }
  const unread = (data.data || []).filter((n) => n && !n.read);
  $('unread').textContent = String(unread.length);
  $('unread').hidden = !unread.length;
  $('tabToday').setAttribute('aria-label', unread.length ? `Today, ${unread.length} unread notifications` : 'Today');
  say('notifNote', unread.length ? '' : 'Nothing new.');
  $('notifList').textContent = '';
  unread.slice(0, 4).forEach((n) => {
    const item = document.createElement('li');
    const text = document.createElement('span');
    text.textContent = String(n.message || '').slice(0, 160);
    item.append(text);
    $('notifList').append(item);
  });
};

const loadCalendar = async () => {
  say('calNote', 'Loading your calendar...');
  $('calList').textContent = '';
  let calendar = null;
  try {
    calendar = (await api('/calendar')).data || {};
  } catch (error) {
    say('calNote', error.message);
    return;
  }
  $('openCal').hidden = calendar.connected !== false;
  if (calendar.connected === false) {
    say('calNote', 'Your calendar is not connected yet. Connect it once on the Meetings page.');
    return;
  }
  if (calendar.problem || calendar.error) {
    say('calNote', String(calendar.problem || calendar.error));
    return;
  }
  const today = localDay();
  const events = (Array.isArray(calendar.events) ? calendar.events : [])
    .filter((e) => e && e.start && localDay(new Date(e.start)) === today)
    .sort((a, b) => new Date(a.start) - new Date(b.start));
  say('calNote', events.length ? '' : 'No meetings today.');
  const now = Date.now();
  events.forEach((e) => {
    const item = document.createElement('li');
    const text = document.createElement('span');
    text.textContent = e.title || 'Meeting';
    const when = document.createElement('small');
    const start = new Date(e.start);
    const end = e.end ? new Date(e.end) : null;
    const time = start.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    when.textContent = end && end.getTime() < now ? `${time}, over` : start.getTime() <= now ? `${time}, on now` : time;
    text.append(when);
    item.append(text);
    // Only a meeting that is not over, and only a link the server passed as a known meeting service
    if (typeof e.join === 'string' && /^https:\/\//.test(e.join) && !(end && end.getTime() < now)) {
      const join = document.createElement('a');
      join.href = e.join;
      join.target = '_blank';
      join.rel = 'noopener noreferrer';
      join.className = 'join';
      join.textContent = 'Join';
      join.setAttribute('aria-label', `Join ${e.title || 'meeting'}`);
      item.append(join);
    }
    $('calList').append(item);
  });
};

const pick = (name) => {
  tab = name;
  ['meeting', 'mine', 'today'].forEach((t) => {
    const id = t[0].toUpperCase() + t.slice(1);
    $(`panel${id}`).hidden = t !== name;
    $(`tab${id}`).setAttribute('aria-selected', String(t === name));
  });
  if (name === 'mine') loadMine();
  if (name === 'today') { loadCalendar(); loadNotifications(); }
};
document.querySelectorAll('#tabs button').forEach((button) => button.addEventListener('click', () => pick(button.dataset.tab)));
$('openTasks').addEventListener('click', () => openSite('/dashboard/home'));
$('openCal').addEventListener('click', () => openSite('/dashboard/meetings'));
$('openNotifs').addEventListener('click', () => openSite('/dashboard/notifications'));

// ---- after a call: the summary and the tasks found, without leaving the pop-up ----
const showSummary = async (h, box, button) => {
  if (!box.hidden) { box.hidden = true; return; }
  box.hidden = false;
  box.textContent = '';
  const holder = document.createElement('div');
  holder.className = 'summary';
  holder.style.flex = '1';
  box.append(holder);
  const line = (text) => { const p = document.createElement('p'); p.textContent = text; holder.append(p); return p; };
  let found = h.found;
  if (!found) {
    line('Reading the meeting...');
    button.disabled = true;
    try {
      const { saveTo, workspaceId } = await chrome.storage.local.get(['saveTo', 'workspaceId']);
      const workspace = h.workspace || saveTo || workspaceId;
      const data = (await api(`/workspaces/${workspace}/meeting-notes/extract`, { method: 'POST', body: { notes: h.notes, today: localDay() }, timeout: 90000 })).data || {};
      found = {
        summary: String(data.summary || ''),
        decisions: (data.decisions || []).map(String),
        tasks: (data.tasks || []).map((t) => ({ title: String(t.title || ''), due: (t.dueDate || '').slice(0, 10) })),
      };
      // Kept with the meeting, so opening the summary again costs nothing
      const { history = [] } = await chrome.storage.local.get('history');
      h.found = found;
      await chrome.storage.local.set({ history: history.map((entry) => (entry.id === h.id ? { ...entry, found } : entry)) });
    } catch (error) {
      holder.textContent = '';
      line(error.message);
      button.disabled = false;
      return;
    }
    button.disabled = false;
    holder.textContent = '';
  }
  if (found.summary) line(found.summary);
  const bullets = (title, items) => {
    if (!items.length) return;
    const head = line(title);
    head.style.fontWeight = '600';
    const list = document.createElement('ul');
    items.forEach((text) => { const li = document.createElement('li'); li.textContent = text; list.append(li); });
    holder.append(list);
  };
  bullets('Decisions', found.decisions);
  bullets('Tasks found', found.tasks.map((t) => (t.due ? `${t.title} (due ${shortDay(t.due)})` : t.title)));
  if (!found.summary && !found.decisions.length && !found.tasks.length) line('Nothing to summarise was found in this meeting.');
  else line('This is only a preview. Press Open to review the tasks and save them in MeetTask.');
};

chrome.storage.onChanged.addListener(render);
setInterval(showTime, 500);

(async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  tabId = tab?.id ?? null;
  tabOk = tabId !== null && /^https?:/.test(tab?.url || '');
  await send('ui-sync');
  await render();
  await loadWorkspaces();
  render();
  if (isConnected) loadNotifications();
})();
