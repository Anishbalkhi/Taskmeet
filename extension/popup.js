const API = 'https://meettask-backend.onrender.com/api';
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
    remove.addEventListener('click', () => send('ui-forget', { id: h.id }));
    item.append(text, open, remove);
    $('recentList').append(item);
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
})();
