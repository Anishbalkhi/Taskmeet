// MeetTask Live: the toolbar pop-up starts, pauses and ends listening; this file does the work behind it.
const APP = 'https://taskmeet-kappa.vercel.app';
const API = 'https://meettask-backend.onrender.com/api';
const IDLE = { phase: 'idle' };

const badge = (text, color = '#d93025') => {
  chrome.action.setBadgeText({ text });
  if (text) chrome.action.setBadgeBackgroundColor({ color });
};

const hasOffscreen = async () => {
  const contexts = await chrome.runtime.getContexts({});
  return contexts.some((c) => c.contextType === 'OFFSCREEN_DOCUMENT');
};

const getState = async () => (await chrome.storage.local.get('state')).state || IDLE;
const setState = (state) => chrome.storage.local.set({ state });
const toOffscreen = (message) => chrome.runtime.sendMessage({ target: 'offscreen', ...message }).catch(() => {});

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') chrome.tabs.create({ url: chrome.runtime.getURL('setup.html') });
});

const reset = async (problem = '') => {
  await chrome.storage.local.set({ state: IDLE, problem });
  badge(problem ? '!' : '');
  if (await hasOffscreen()) await chrome.offscreen.closeDocument().catch(() => {});
};

// The state can be left over if Chrome was closed in the middle of a meeting
const sync = async () => {
  const state = await getState();
  if (state.phase !== 'idle' && !(await hasOffscreen())) await reset();
};

const start = async (tabId) => {
  const { token, workspaceId, saveTo } = await chrome.storage.local.get(['token', 'workspaceId', 'saveTo']);
  const workspace = saveTo || workspaceId;
  if (!token || !workspace) throw new Error('Connect your MeetTask account first.');
  if ((await getState()).phase !== 'idle') return;

  if (!(await hasOffscreen())) {
    await chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['USER_MEDIA'],
      justification: 'Listens to the meeting tab so it can be written down',
    });
  }
  // Only allowed right after the person opened the pop-up on this tab
  const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tabId });
  await chrome.storage.local.set({ state: { phase: 'listening', startedAt: Date.now(), pausedTotal: 0, pausedAt: 0 }, problem: '' });
  badge('REC');
  toOffscreen({ type: 'start', streamId, token, workspaceId: workspace, api: API });
};

const pause = async () => {
  const state = await getState();
  if (state.phase !== 'listening') return;
  await setState({ ...state, phase: 'paused', pausedAt: Date.now() });
  badge('II', '#5f6368');
  toOffscreen({ type: 'pause' });
};

const resume = async () => {
  const state = await getState();
  if (state.phase !== 'paused') return;
  await setState({ ...state, phase: 'listening', pausedTotal: state.pausedTotal + (Date.now() - state.pausedAt), pausedAt: 0 });
  badge('REC');
  toOffscreen({ type: 'resume' });
};

const stop = async () => {
  const state = await getState();
  if (state.phase === 'idle' || state.phase === 'finishing') return;
  if (!(await hasOffscreen())) return reset();
  await setState({ ...state, phase: 'finishing' });
  badge('...', '#5f6368');
  toOffscreen({ type: 'stop' });
  return undefined;
};

const fromPopup = { 'ui-sync': sync, 'ui-start': (m) => start(m.tabId), 'ui-pause': pause, 'ui-resume': resume, 'ui-stop': stop };

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.target !== 'background') return undefined;

  if (fromPopup[message.type]) {
    if (sender.id !== chrome.runtime.id || sender.tab) return undefined;   // the pop-up only, never a web page
    fromPopup[message.type](message)
      .then(() => sendResponse({ ok: true }))
      .catch(async (error) => {
        const problem = error?.message || 'Something went wrong.';
        if (message.type === 'ui-start') await reset(problem);
        sendResponse({ ok: false, problem });
      });
    return true;
  }

  // From the MeetTask website: who is signed in and which workspace is open
  if (message.type === 'connect') {
    if (sender.origin !== APP && !(sender.url || '').startsWith(`${APP}/`)) return undefined;
    if (!message.token) chrome.storage.local.remove('token');   // signed out
    else chrome.storage.local.set({ token: message.token, ...(message.workspaceId ? { workspaceId: message.workspaceId } : {}) });
    return undefined;
  }

  // From the MeetTask website, once its Meetings page is ready: hand over a finished transcript
  if (message.type === 'take-handoff') {
    if (sender.origin !== APP && !(sender.url || '').startsWith(`${APP}/`)) return undefined;
    chrome.storage.local.get('handoff').then(({ handoff }) => {
      if (handoff) chrome.storage.local.remove('handoff');
      sendResponse(handoff || null);
    });
    return true;
  }

  // From the listener, when the meeting has ended (by hand, or by itself)
  if (message.type === 'finished') {
    if (sender.id !== chrome.runtime.id) return undefined;
    (async () => {
      await reset(message.notes ? '' : (message.problem || ''));
      if (message.signIn) await chrome.storage.local.remove('token');
      if (!message.notes) return;
      const { saveTo, workspaceId } = await chrome.storage.local.get(['saveTo', 'workspaceId']);
      const workspace = saveTo || workspaceId || '';
      await chrome.storage.local.set({ handoff: { title: message.title, notes: message.notes, at: Date.now() } });
      // The website opens this workspace before it shows the notes
      chrome.tabs.create({ url: `${APP}/dashboard/meetings${/^[a-f0-9]{24}$/.test(workspace) ? `?workspace=${workspace}` : ''}` });
    })();
  }
  return undefined;
});
