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

const render = async () => {
  const stored = await chrome.storage.local.get(['state', 'problem', 'token', 'workspaceId', 'saveTo']);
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

  $('start').disabled = !tabOk;
  $('wrongTab').hidden = tabOk;
  $('state').textContent = state.phase === 'paused' ? 'Paused. Nothing is being heard.' : 'Listening';
  $('state').className = state.phase === 'paused' ? 'state' : 'state on';
  $('pause').textContent = state.phase === 'paused' ? 'Resume' : 'Pause';
  showTime();
};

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
