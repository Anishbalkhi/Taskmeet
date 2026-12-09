// MeetTask Live: one click on the icon starts listening to the tab you are on, the next click ends it.
const APP = 'https://taskmeet-kappa.vercel.app';
const API = 'https://meettask-backend.onrender.com/api';

const badge = (text, color = '#d93025') => {
  chrome.action.setBadgeText({ text });
  if (text) chrome.action.setBadgeBackgroundColor({ color });
};
const setTitle = (title) => chrome.action.setTitle({ title });

const hasOffscreen = async () => {
  const contexts = await chrome.runtime.getContexts({});
  return contexts.some((c) => c.contextType === 'OFFSCREEN_DOCUMENT');
};

const openSetup = (why) => chrome.tabs.create({ url: chrome.runtime.getURL(`setup.html${why ? `?why=${why}` : ''}`) });

chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') openSetup('');
});

const start = async (tab) => {
  const { token, workspaceId } = await chrome.storage.local.get(['token', 'workspaceId']);
  if (!token || !workspaceId) return openSetup('connect');
  if (!tab?.id || !/^https?:/.test(tab.url || '')) {
    badge('!');
    setTitle('MeetTask: open your meeting tab first, then click here');
    return;
  }

  if (!(await hasOffscreen())) {
    await chrome.offscreen.createDocument({
      url: 'offscreen.html',
      reasons: ['USER_MEDIA'],
      justification: 'Listens to the meeting tab so it can be written down',
    });
  }
  // Only works right after the click, and only for the tab that was clicked on
  const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
  await chrome.storage.local.set({ listening: true, startedAt: Date.now() });
  badge('REC');
  setTitle('MeetTask is listening. Click to end the meeting and find tasks.');
  chrome.runtime.sendMessage({ target: 'offscreen', type: 'start', streamId, token, workspaceId, api: API });
};

const stop = async () => {
  badge('...', '#5f6368');
  setTitle('MeetTask is writing down the last part...');
  if (await hasOffscreen()) chrome.runtime.sendMessage({ target: 'offscreen', type: 'stop' });
  else await reset();
};

const reset = async () => {
  await chrome.storage.local.set({ listening: false });
  badge('');
  setTitle('MeetTask: listen to this meeting');
  if (await hasOffscreen()) await chrome.offscreen.closeDocument().catch(() => {});
};

chrome.action.onClicked.addListener(async (tab) => {
  try {
    const { listening } = await chrome.storage.local.get('listening');
    // The flag can be left over if Chrome was closed mid-meeting
    if (listening && (await hasOffscreen())) await stop();
    else await start(tab);
  } catch (error) {
    await reset();
    badge('!');
    setTitle(`MeetTask could not start: ${error?.message || 'unknown problem'}. Click to try again.`);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.target !== 'background') return undefined;

  // From the MeetTask website: who is signed in and which workspace is open
  if (message.type === 'connect') {
    if (sender.origin !== APP && !(sender.url || '').startsWith(`${APP}/`)) return undefined;
    if (!message.token) chrome.storage.local.remove('token');   // signed out
    else chrome.storage.local.set({ token: message.token, ...(message.workspaceId ? { workspaceId: message.workspaceId } : {}) });
    return undefined;
  }

  // From the MeetTask website, once its Meetings page is ready: hand over a finished transcript
  if (message.type === 'take-handoff') {
    chrome.storage.local.get('handoff').then(({ handoff }) => {
      if (handoff) chrome.storage.local.remove('handoff');
      sendResponse(handoff || null);
    });
    return true;
  }

  // From the listener, when the meeting has ended
  if (message.type === 'finished') {
    (async () => {
      await reset();
      if (message.problem) {
        badge('!');
        setTitle(`MeetTask: ${message.problem}`);
      }
      if (message.notes) {
        await chrome.storage.local.set({ handoff: { title: message.title, notes: message.notes, at: Date.now() } });
        chrome.tabs.create({ url: `${APP}/dashboard/meetings` });
      } else if (message.signIn) {
        openSetup('connect');
      }
    })();
  }
  return undefined;
});
