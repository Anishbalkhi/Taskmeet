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

// Chrome was closed or crashed in the middle of a meeting: nothing is listening any more, so say so
chrome.runtime.onStartup.addListener(() => { sync().catch(() => {}); });

const reset = async (problem = '') => {
  await chrome.storage.local.set({ state: IDLE, problem });
  badge(problem ? '!' : '');
  if (await hasOffscreen()) await chrome.offscreen.closeDocument().catch(() => {});
};

// ---- recent meetings: a transcript is kept here so closing a tab never loses it ----
const HISTORY_MAX = 5;

const remember = async (entry) => {
  const { history = [] } = await chrome.storage.local.get('history');
  await chrome.storage.local.set({ history: [{ id: String(Date.now()), at: Date.now(), ...entry }, ...history].slice(0, HISTORY_MAX) });
};

const openInMeetTask = async (title, notes, workspace) => {
  await chrome.storage.local.set({ handoff: { title, notes, at: Date.now() } });
  // The website opens this workspace before it shows the notes
  await chrome.tabs.create({ url: `${APP}/dashboard/meetings${/^[a-f0-9]{24}$/.test(workspace || '') ? `?workspace=${workspace}` : ''}` });
};

const reopen = async (id) => {
  const { history = [] } = await chrome.storage.local.get('history');
  const entry = history.find((h) => h.id === id);
  if (entry) await openInMeetTask(entry.title, entry.notes, entry.workspace);
};

const forget = async (id) => {
  const { history = [] } = await chrome.storage.local.get('history');
  await chrome.storage.local.set({ history: history.filter((h) => h.id !== id) });
};

// The state can be left over if Chrome was closed in the middle of a meeting.
// Whatever had been written down by then is kept as a recent meeting.
const sync = async () => {
  const state = await getState();
  if (state.phase === 'idle' || (await hasOffscreen())) return;
  const { draft, saveTo, workspaceId } = await chrome.storage.local.get(['draft', 'saveTo', 'workspaceId']);
  if (draft?.notes) await remember({ title: state.title || 'Meeting that was cut short', notes: draft.notes, workspace: saveTo || workspaceId || '' });
  await chrome.storage.local.remove('draft');
  await reset(draft?.notes ? 'The last meeting was cut short. What was heard is under Recent meetings.' : '');
};

// Runs inside the meeting page. Best effort: reads the names shown on a Google Meet call.
const readPeople = () => {
  if (location.hostname !== 'meet.google.com') return [];
  const names = new Set();
  const add = (text) => {
    const name = String(text || '').replace(/\s+/g, ' ').trim();
    // Icons on the page are written as words like "more_vert" or "devices": a person's name is not all lower case
    if (/^[a-z0-9_ ]+$/.test(name)) return;
    if (name.length >= 2 && name.length <= 60 && !/[<>{}:]/.test(name) && !/^(you|me)$/i.test(name)) names.add(name);
  };
  const icon = 'i, [class*="material"], [class*="google-symbols"], [class*="icon"]';
  document.querySelectorAll('[data-participant-id] .notranslate').forEach((el) => { if (!el.matches(icon)) add(el.textContent); });
  document.querySelectorAll('[role="list"] [role="listitem"][aria-label]').forEach((el) => add(el.getAttribute('aria-label')));
  return [...names].slice(0, 30);
};

const notePeople = async (tabId) => {
  try {
    const [result] = await chrome.scripting.executeScript({ target: { tabId }, func: readPeople });
    const found = Array.isArray(result?.result) ? result.result.filter((n) => typeof n === 'string') : [];
    if (!found.length) return;
    const { people = [] } = await chrome.storage.local.get('people');
    await chrome.storage.local.set({ people: [...new Set([...people, ...found])].slice(0, 30) });
  } catch {
    // not allowed on this page, or the page has changed: the notes simply carry no name list
  }
};

// Runs inside the meeting page for as long as MeetTask is listening. Google Meet marks the tile of
// whoever is speaking: either the tile's own markings keep changing while they talk, or, with
// captions on, their name heads the newest caption. Once a second it reports those names.
const watchSpeakers = () => {
  if (location.hostname !== 'meet.google.com' || window.meetTaskWatching) return;
  window.meetTaskWatching = true;

  const valid = (text) => {
    const name = String(text || '').replace(/\s+/g, ' ').trim();
    return name.length >= 2 && name.length <= 60 && !/^[a-z0-9_ ]+$/.test(name) && !/[<>{}:]/.test(name) && !/^(you|me)$/i.test(name) ? name : '';
  };
  const nameOf = (tile) => {
    for (const el of tile.querySelectorAll('.notranslate')) {
      const name = valid(el.textContent);
      if (name) return name;
    }
    return '';
  };

  const changes = new Map();   // tile -> how many times its markings changed this second
  const observer = new MutationObserver((records) => {
    records.forEach((record) => {
      // Only a real change counts: pages often write the same value again
      if (record.oldValue === record.target.getAttribute(record.attributeName)) return;
      const tile = record.target.closest?.('[data-participant-id]');
      if (tile) changes.set(tile, (changes.get(tile) || 0) + 1);
    });
  });
  observer.observe(document.documentElement, { attributes: true, attributeOldValue: true, subtree: true, attributeFilter: ['class', 'style'] });

  // With captions on, the newest caption starts with the speaker's name
  const fromCaptions = (known) => {
    let found = '';
    document.querySelectorAll('[role="region"][aria-label*="aption"]').forEach((region) => {
      region.querySelectorAll('*').forEach((el) => {
        if (el.childElementCount) return;
        const name = valid(el.textContent);
        if (name && known.has(name)) found = name;   // the last one on the page is the newest
      });
    });
    return found;
  };

  let unanswered = 0;
  const timer = setInterval(async () => {
    const known = new Set();
    document.querySelectorAll('[data-participant-id]').forEach((tile) => { const name = nameOf(tile); if (name) known.add(name); });
    const names = new Set();
    changes.forEach((count, tile) => {
      if (count >= 2 && tile.isConnected) { const name = nameOf(tile); if (name) names.add(name); }
    });
    changes.clear();
    const captioned = fromCaptions(known);
    if (captioned) names.add(captioned);

    let listening = false;
    try {
      listening = (await chrome.runtime.sendMessage({ target: 'offscreen', type: 'speakers', names: [...names].slice(0, 10) })) === true;
    } catch {
      listening = false;
    }
    unanswered = listening ? 0 : unanswered + 1;
    if (unanswered >= 8) {   // the meeting has ended: stop watching the page
      clearInterval(timer);
      observer.disconnect();
      window.meetTaskWatching = false;
    }
  }, 1000);
};

// Whose microphone it is, so their lines carry their name
const learnName = async (token) => {
  try {
    const res = await fetch(`${API}/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) return;
    const name = (await res.json())?.user?.name;
    if (typeof name !== 'string' || !name.trim()) return;
    await chrome.storage.local.set({ me: name.trim().slice(0, 60) });
    toOffscreen({ type: 'me', name: name.trim() });
  } catch {
    // the lines are labelled "Me" instead
  }
};

// Google Meet puts the meeting's name in the tab title. A bare meeting code is not a name.
const meetingName = (title, url) => {
  if (!/^https:\/\/meet\.google\.com\//.test(url || '')) return '';
  const name = String(title || '').replace(/^Meet\s*[-\u2013:]\s*/i, '').replace(/\s+/g, ' ').trim();
  return !name || /^meet$/i.test(name) || /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/i.test(name) ? '' : name.slice(0, 120);
};

const start = async (tabId) => {
  const { token, workspaceId, saveTo, me, language } = await chrome.storage.local.get(['token', 'workspaceId', 'saveTo', 'me', 'language']);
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
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  await chrome.storage.local.set({ state: { phase: 'listening', startedAt: Date.now(), pausedTotal: 0, pausedAt: 0, tabId, title: meetingName(tab?.title, tab?.url) }, problem: '', people: [] });
  badge('REC');
  toOffscreen({ type: 'start', streamId, token, workspaceId: workspace, api: API, me: me || '', language: language || 'spoken' });
  learnName(token);
  notePeople(tabId);
  chrome.scripting.executeScript({ target: { tabId }, func: watchSpeakers }).catch(() => {});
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

const stop = async (fromTabId) => {
  const state = await getState();
  if (state.phase === 'idle' || state.phase === 'finishing') return;
  if (!(await hasOffscreen())) return reset();
  // People may have joined since the start. Only possible when End is pressed on the meeting tab itself.
  if (fromTabId === state.tabId) await notePeople(state.tabId);
  // The meeting may have ended by itself while this waited: do not mark it "finishing" again
  if ((await getState()).phase === 'idle') return undefined;
  await setState({ ...state, phase: 'finishing' });
  badge('...', '#5f6368');
  toOffscreen({ type: 'stop' });
  return undefined;
};

const fromPopup = {
  'ui-sync': sync, 'ui-start': (m) => start(m.tabId), 'ui-pause': pause, 'ui-resume': resume, 'ui-stop': (m) => stop(m.tabId),
  'ui-reopen': (m) => reopen(String(m.id)), 'ui-forget': (m) => forget(String(m.id)),
};

// Keyboard shortcut: pause or carry on without opening the pop-up
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-pause') return;
  await sync().catch(() => {});   // never "pause" a meeting that is no longer being heard
  const state = await getState();
  if (state.phase === 'listening') await pause();
  else if (state.phase === 'paused') await resume();
});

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
      // Only while it is fresh: an old one would pop up days later as a new meeting. It stays under Recent meetings.
      const fresh = handoff && Date.now() - (handoff.at || 0) < 30 * 60000;
      sendResponse(fresh ? handoff : null);
    });
    return true;
  }

  // From the Google Meet page: should it remind the person that MeetTask is not listening?
  if (message.type === 'meet-joined') {
    if (!sender.tab || !(sender.url || '').startsWith('https://meet.google.com/')) return undefined;
    sync().catch(() => {}).then(() => Promise.all([getState(), chrome.storage.local.get(['token', 'workspaceId', 'saveTo']), chrome.commands.getAll()])).then(([state, stored, commands]) => {
      // The meeting page was reloaded while MeetTask listens to it: the reload removed the part that
      // reads who is speaking, so put it back (it does nothing when it is already there)
      if (state.phase !== 'idle' && sender.tab.id === state.tabId) {
        chrome.scripting.executeScript({ target: { tabId: state.tabId }, func: watchSpeakers }).catch(() => {});
      }
      sendResponse({
        listening: state.phase !== 'idle' && state.tabId === sender.tab.id,   // this call, not some other tab
        connected: Boolean(stored.token && (stored.saveTo || stored.workspaceId)),
        shortcut: commands.find((c) => c.name === '_execute_action')?.shortcut || '',
      });
    });
    return true;
  }

  // From the listener, each time more has been written down: kept in case Chrome closes mid-meeting
  if (message.type === 'progress') {
    if (sender.id !== chrome.runtime.id || sender.tab) return undefined;
    if (typeof message.notes === 'string') chrome.storage.local.set({ draft: { notes: message.notes.slice(0, 60000), at: Date.now() } });
    return undefined;
  }

  // From the listener, when the meeting has ended (by hand, or by itself)
  if (message.type === 'finished') {
    if (sender.id !== chrome.runtime.id) return undefined;
    (async () => {
      const named = (await getState()).title || '';
      await reset(message.problem || '');   // why it ended is shown even when notes were made
      if (message.stats) await chrome.storage.local.set({ last: message.stats });
      if (message.signIn) await chrome.storage.local.remove('token');
      if (!message.notes) return;
      const { saveTo, workspaceId, people = [] } = await chrome.storage.local.get(['saveTo', 'workspaceId', 'people']);
      const workspace = saveTo || workspaceId || '';
      // 60,000 characters is the most MeetTask saves for one meeting
      const notes = (people.length ? `People in the call: ${people.join(', ')}\n${message.notes}` : message.notes).slice(0, 60000);
      await chrome.storage.local.remove('draft');
      await remember({ title: named || message.title, notes, workspace });
      await openInMeetTask(named || message.title, notes, workspace);
    })();
  }
  return undefined;
});
