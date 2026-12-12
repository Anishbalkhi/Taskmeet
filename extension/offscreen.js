// Runs out of sight while a meeting is on: records the tab's sound (and the microphone, when allowed)
// in short parts and sends each part to MeetTask to be written down.
const FIRST_PART_MS = 20000;
const PART_MS = 60000;
const MAX_MINUTES = 120;
const MAX_TRANSCRIPT = 58000;
const QUIET_LEVEL = 0.008;
const TICK_MS = 500;
// Stop by itself so it never keeps listening after the meeting is over
const ALL_QUIET_STOP_MS = 3 * 60000;     // nothing from the call or the microphone
const CALL_QUIET_STOP_MS = 10 * 60000;   // nothing from the call itself: you have most likely left it

let session = null;
let pendingPause = false;   // Pause pressed while listening was still starting up
let knownName = '';   // the person's name can arrive before listening has fully begun

const defaultTitle = () => `Meeting on ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;

// Kept by the background page in case Chrome closes before the meeting is ended
const saveProgress = (s) => chrome.runtime.sendMessage({ target: 'background', type: 'progress', notes: s.transcript }).catch(() => {});

// ---- tasks spotted so far ----
const TASKS_EVERY_MS = 60000;   // each look costs an AI request, so not more than once a minute

const spotTasks = async () => {
  const s = session;
  if (!s) return { problem: 'MeetTask is not listening.' };
  if (!s.transcript.trim()) return { tasks: [], note: 'Nothing has been written down yet. The first part takes about 20 seconds.' };
  if (s.spotted && (s.spotted.from === s.transcript || Date.now() - s.spotted.at < TASKS_EVERY_MS)) return s.spotted.result;
  // A look that failed counts too, and two pop-ups asking at once share one look
  if (s.spotFailed && Date.now() - s.spotFailed.at < TASKS_EVERY_MS) return s.spotFailed.result;
  if (s.spotting) return s.spotting;
  s.spotting = lookForTasks(s).then((result) => {
    s.spotting = null;
    s.spotFailed = result.problem ? { at: Date.now(), result } : null;
    return result;
  });
  return s.spotting;
};

const lookForTasks = async (s) => {
  const headers = { Authorization: `Bearer ${s.token}`, 'Content-Type': 'application/json' };
  try {
    if (!s.members) {
      const list = await fetch(`${s.api}/workspaces/${s.workspaceId}/members`, { headers }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      // Kept only when it arrived: a failed fetch is tried again at the next look
      if (list?.data) s.members = new Map(list.data.map((m) => [String(m.id), String(m.name || '')]));
    }
    const members = s.members || new Map();
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const from = s.transcript;
    const res = await fetch(`${s.api}/workspaces/${s.workspaceId}/meeting-notes/extract`, { method: 'POST', headers, body: JSON.stringify({ notes: from, today }) });
    const body = await res.json().catch(() => null);
    if (res.status === 429) return { problem: 'Too many looks this hour. The full list is still made when the meeting ends.' };
    if (!res.ok) return { problem: body?.message || 'Could not look for tasks just now.' };
    const tasks = (body?.data?.tasks || []).slice(0, 20).map((t) => ({
      title: String(t.title || '').slice(0, 140),
      owner: t.assignedTo ? (members.get(String(t.assignedTo)) || '') : '',
      due: t.dueDate ? String(t.dueDate).slice(0, 10) : '',
    })).filter((t) => t.title);
    const result = { tasks, note: tasks.length ? '' : 'No tasks heard yet.' };
    s.spotted = { from, at: Date.now(), result };
    return result;
  } catch {
    return { problem: 'Could not reach MeetTask just now.' };
  }
};

const pause2s = () => new Promise((resolve) => setTimeout(resolve, 2500));

const sendPart = (blob, loud, channel, who = [], timeline = '') => {
  const s = session;
  if (!s || blob.size < 2000 || !loud) {
    if (s) channel.quiet += 1;
    return;
  }
  s.queue = s.queue.then(async () => {
    const kind = (blob.type || '').split(';')[0];
    const post = () => fetch(`${s.api}/workspaces/${s.workspaceId}/meeting-notes/live-part`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${s.token}`,
        'Content-Type': ['audio/webm', 'audio/mp4', 'audio/ogg'].includes(kind) ? kind : 'audio/webm',
        'X-Notes-Language': s.language,
        ...(timeline ? { 'X-Speakers': timeline } : {}),
      },
      body: blob,
    });
    // A busy server or a network hiccup gets one more try before the part is given up
    let res = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try { res = await post(); } catch { res = null; }
      if (res && res.status < 500 && res.status !== 429) break;
      if (attempt === 0) await pause2s();
    }
    try {
      if (!res) {
        channel.lost += 1;
        return undefined;
      }
      if (res.status === 401) {
        s.signIn = true;
        return finish('Sign in to MeetTask again, then start listening.', true);
      }
      if (res.status === 403 || res.status === 404) return finish('You are not in that workspace any more. Pick another one and start again.', true);
      if (!res.ok) {
        channel.lost += 1;
        return undefined;
      }
      const data = (await res.json())?.data || {};
      const text = (data.transcript || '').trim();
      // With the second-by-second record of who spoke, the writer has already put the names on
      // Each part says who it came from, so tasks can be given to the right person
      if (text) {
        const named = data.named === true && timeline && /^[^\n:]{2,60}:/m.test(text);
        s.transcript = `${s.transcript ? `${s.transcript}\n` : ''}${named ? text : withNames(text, who, channel.label)}`;
        saveProgress(s);
        channel.written += 1;
        if (who.length) channel.named += 1;
      } else {
        channel.quiet += 1;
      }
      // Ended from outside this queue, so the parts still being recorded are sent before the end
      if (s.transcript.length > MAX_TRANSCRIPT) setTimeout(() => finish('This meeting reached the longest length MeetTask can write down, so listening stopped. Start again to carry on in a new meeting.'), 0);
    } catch {
      channel.lost += 1;
    }
    return undefined;
  });
};

// A name is used as a label at the start of a line, so keep it to one short plain line
const cleanName = (name) => String(name || '').replace(/[\r\n:]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60);

// The writer marks voices as "Speaker 1:", "Speaker 2:". With only one voice in a part that says nothing, so drop it.
const oneSpeaker = (text) => (/\bSpeaker\s+(?!1\b)\d+\s*:/i.test(text) ? text : text.replace(/(^|\n)\s*Speaker\s+1\s*(:\s*|\n\s*)/gi, '$1'));

// ---- who spoke ----
// The meeting page reports, once a second, whose tile shows them speaking. Each part of the call
// remembers who spoke during it, in the order they first spoke.
const MIN_SPOKE_SECONDS = 2;   // shorter than this is a cough or a blip
const MAX_SPEAKERS = 10;
const LOUD_LEVEL = 0.03;   // clearly someone talking, not room noise

const sameAs = (a, b) => {
  const x = a.toLowerCase();
  const y = b.toLowerCase();
  return x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `);
};

const noteSpeakers = (s, names) => {
  const call = s.channels[0];
  const heard = [...new Set((Array.isArray(names) ? names : []).map(cleanName).filter(Boolean))]
    .filter((name) => !sameAs(name, s.me))   // your own words come from your microphone
    .slice(0, MAX_SPEAKERS);
  s.speakingNow = heard;
  s.speakingAt = Date.now();
  s.watched = true;               // the meeting page is one MeetTask can read speakers from
  if (heard.length) s.everNamed = true;
  if (s.paused) return;
  if (heard.length) call.marks.push({ at: Date.now(), names: heard });
  heard.forEach((name) => {
    const seconds = (call.spoke.get(name) || 0) + 1;
    call.spoke.set(name, seconds);
    if (seconds === MIN_SPOKE_SECONDS) call.order.push(name);
  });
};

// Who spoke when in the part that began at `began`, as "0-12=Asha Verma;12-30=Asha Verma|Rohan Mehta".
// Each report from the page covers the second before it.
const takeTimeline = (ch, began) => {
  const marks = ch.marks.filter((m) => m.at >= began);
  ch.marks = [];
  const pieces = [];
  marks.forEach((m) => {
    const to = Math.max(1, Math.round((m.at - began) / 1000));
    const names = m.names.filter((n) => !/[;|=]/.test(n)).sort().join('|');
    const last = pieces[pieces.length - 1];
    if (!names) return;
    if (last && last.names === names && to - last.to <= 2) last.to = to;
    else pieces.push({ from: Math.max(0, to - 1), to, names });
  });
  let out = '';
  for (const p of pieces) {
    const next = encodeURIComponent(`${out ? ';' : ''}${p.from}-${p.to}=${p.names}`);
    if (out.length + next.length > 6000) break;
    out += next;
  }
  return out;
};

const takeSpeakers = (ch) => {
  const who = ch.order;
  ch.order = [];
  ch.spoke = new Map();
  return who;
};

// Puts names on a part's words. The writer numbers voices in the order they first speak, and `who`
// is in that same order, so "Speaker 2" is the second person who spoke.
const withNames = (text, who, label) => {
  if (!who.length) return `${label}: ${oneSpeaker(text)}`;
  const numbers = new Set([...text.matchAll(/\bSpeaker\s+(\d+)\s*:/gi)].map((m) => Number(m[1])));
  if (who.length === 1 && numbers.size <= 1) return `${who[0]}: ${oneSpeaker(text)}`;
  const inStep = numbers.size === who.length && [...numbers].every((n) => n >= 1 && n <= who.length);
  if (inStep) return text.replace(/\bSpeaker\s+(\d+)\s*:/gi, (_, n) => `${who[Number(n) - 1]}:`);
  return `${label} (speaking in this part: ${who.join(', ')}): ${oneSpeaker(text)}`;
};

const peakOf = (meter, samples) => {
  meter.getFloatTimeDomainData(samples);
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) peak = Math.max(peak, Math.abs(samples[i]));
  return peak;
};

const start = async ({ streamId, token, workspaceId, api, me, language }) => {
  if (session) return;
  const tab = await navigator.mediaDevices.getUserMedia({
    audio: { mandatory: { chromeMediaSource: 'tab', chromeMediaSourceId: streamId } },
  });
  let mic = null;
  try {
    mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  } catch {
    // not allowed yet: everyone else in the call is still captured
  }

  const context = new AudioContext();
  context.resume().catch(() => {});
  // Capturing a tab mutes it for the user, so play it back to them
  context.createMediaStreamSource(tab).connect(context.destination);

  // The call and your own microphone are recorded apart, so the notes can say who spoke
  const channel = (stream, label) => {
    const out = context.createMediaStreamDestination();
    const meter = context.createAnalyser();
    meter.fftSize = 2048;
    const input = context.createMediaStreamSource(stream);
    input.connect(out);
    input.connect(meter);
    return { label, out, meter, peak: 0, measured: false, recorder: null, written: 0, quiet: 0, lost: 0, named: 0, spoke: new Map(), order: [], marks: [] };
  };
  const call = channel(tab, 'Others in the call');
  const myName = knownName || cleanName(me) || 'Me';
  const own = mic ? channel(mic, myName) : null;
  const channels = [call, own].filter(Boolean);

  const now = Date.now();
  const s = {
    token, workspaceId, api, context, streams: [tab, mic].filter(Boolean), micMissing: !mic,
    transcript: '', queue: Promise.resolve(), channels, own, me: myName, language: /^[a-z]{3,12}$/.test(language || '') ? language : 'spoken',
    activeMs: 0, lastSound: now, lastCallSound: now, paused: false, ending: false, signIn: false,
  };
  session = s;
  const samples = new Float32Array(call.meter.fftSize);
  const type = ['audio/webm;codecs=opus', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t));

  // Each part is a complete little recording of its own
  const record = (ch) => {
    const recorder = new MediaRecorder(ch.out.stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32000 });
    const pieces = [];
    const began = Date.now();
    recorder.ondataavailable = (event) => { if (event.data.size) pieces.push(event.data); };
    recorder.onstop = () => {
      const loud = !ch.measured || ch.peak > QUIET_LEVEL;
      ch.peak = 0;
      ch.measured = false;
      sendPart(new Blob(pieces, { type: recorder.mimeType || type || 'audio/webm' }), loud, ch, ch === call ? takeSpeakers(ch) : [], ch === call ? takeTimeline(ch, began) : '');
    };
    recorder.start();
    return recorder;
  };
  const stopAll = (recorders) => recorders.forEach((r) => { if (r && r.state !== 'inactive') r.stop(); });
  s.startParts = () => channels.forEach((ch) => { ch.recorder = record(ch); });
  s.stopParts = () => stopAll(channels.map((ch) => ch.recorder));
  s.nextPart = () => {
    const previous = channels.map((ch) => ch.recorder);
    s.startParts();
    stopAll(previous);   // the call first, then you: that is the order they are written down in
  };

  s.startParts();
  s.firstTimer = setTimeout(() => {
    s.nextPart();
    s.partTimer = setInterval(s.nextPart, PART_MS);
  }, FIRST_PART_MS);

  s.lastTick = Date.now();
  s.tick = setInterval(() => {
    const at = Date.now();
    // Chrome can slow this timer down in a hidden page, so time is taken from the clock, not counted in ticks
    const passed = Math.min(at - s.lastTick, 5000);
    s.lastTick = at;
    if (s.paused) return;
    let loudest = 0;
    channels.forEach((ch) => {
      const peak = peakOf(ch.meter, samples);
      ch.peak = Math.max(ch.peak, peak);
      ch.now = Math.max(peak, (ch.now || 0) * 0.6);   // what the pop-up's sound bars show
      ch.measured = true;
      loudest = Math.max(loudest, peak);
      if (ch === call && peak > QUIET_LEVEL) s.lastCallSound = at;
      ch.loudNow = peak > LOUD_LEVEL;
    });
    // Is your microphone picking up the call (no headphones)? Then both are loud at the same moments.
    if (call.loudNow) {
      s.callLoud = (s.callLoud || 0) + 1;
      // The last minute or so counts most, so the warning goes away soon after headphones go on
      s.recentCall = (s.recentCall || 0) * 0.98 + 1;
      s.recentBoth = (s.recentBoth || 0) * 0.98 + (own?.loudNow ? 1 : 0);
    }
    if (loudest > QUIET_LEVEL) s.lastSound = at;
    s.activeMs += passed;
    if (s.activeMs >= MAX_MINUTES * 60000 || at - s.lastSound >= ALL_QUIET_STOP_MS || at - s.lastCallSound >= CALL_QUIET_STOP_MS) finish('');
  }, TICK_MS);

  // Closing the meeting tab ends the meeting
  tab.getTracks().forEach((track) => track.addEventListener('ended', () => finish('')));

  if (pendingPause) {
    pendingPause = false;
    pause();
  }
};

// Nothing is recorded or sent while paused. The call keeps playing to the person.
const pause = () => {
  const s = session;
  if (!s || s.paused || s.ending) return;
  s.paused = true;
  clearTimeout(s.firstTimer);
  clearInterval(s.partTimer);
  s.stopParts();   // what was said before the pause is still sent
};

const resume = () => {
  const s = session;
  if (!s || !s.paused || s.ending) return;
  s.paused = false;
  s.lastSound = Date.now();
  s.lastCallSound = Date.now();
  s.startParts();
  s.partTimer = setInterval(s.nextPart, PART_MS);
};

// `fromQueue` is set when a part that is being sent calls this itself: waiting for the queue then would wait on itself
const finish = async (problem, fromQueue = false) => {
  const s = session;
  if (!s || s.ending) return;
  s.ending = true;
  clearTimeout(s.firstTimer);
  clearInterval(s.partTimer);
  clearInterval(s.tick);

  await Promise.all(s.channels.map((ch) => new Promise((resolve) => {
    const recorder = ch.recorder;
    if (!recorder || recorder.state === 'inactive') return resolve();
    recorder.addEventListener('stop', () => setTimeout(resolve, 0), { once: true });
    recorder.stop();
    return undefined;
  })));
  s.streams.forEach((stream) => stream.getTracks().forEach((track) => track.stop()));
  if (!fromQueue) await s.queue;
  s.context.close().catch(() => {});
  session = null;

  let notes = s.transcript.trim();
  if (notes && s.micMissing) notes = `(Your own microphone was not captured in this meeting.)\n${notes}`;
  chrome.runtime.sendMessage({
    target: 'background',
    type: 'finished',
    title: defaultTitle(),
    notes,
    signIn: s.signIn,
    // How each side of the meeting went, shown in the pop-up afterwards
    stats: Object.fromEntries(s.channels.map((ch) => [ch === s.own ? 'you' : 'call', { written: ch.written, quiet: ch.quiet, lost: ch.lost, named: ch.named }])),
    problem: problem || (notes ? '' : 'Nothing was heard in that meeting.'),
  });
};

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.target !== 'offscreen') return;
  if (message.type === 'start') {
    pendingPause = false;
    start(message).catch((error) => {
      session = null;
      chrome.runtime.sendMessage({ target: 'background', type: 'finished', notes: '', problem: `Could not listen to this tab (${error?.message || 'unknown problem'}).` });
    });
  }
  // The person's name can arrive after listening has begun
  if (message.type === 'me' && cleanName(message.name)) {
    knownName = cleanName(message.name);
    if (session) {
      session.me = knownName;
      if (session.own) session.own.label = knownName;
    }
  }
  // Something typed in the pop-up during the meeting. It joins the notes in the order it was written.
  if (message.type === 'note' && session && !session.ending) {
    const s = session;
    const text = String(message.text || '').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (text) s.queue = s.queue.then(() => { s.transcript = `${s.transcript ? `${s.transcript}\n` : ''}Note typed by ${s.me}: ${text}`; saveProgress(s); });
  }
  // From the meeting page itself: whose tile shows them speaking right now
  if (message.type === 'speakers') {
    if (sender.id !== chrome.runtime.id || !sender.tab) return;
    if (session && !session.ending) noteSpeakers(session, message.names);
    sendResponse(Boolean(session && !session.ending));   // false tells the page to stop watching
    return;
  }
  // The pop-up asks which tasks have been heard so far
  if (message.type === 'tasks') {
    if (sender.id !== chrome.runtime.id || sender.tab) return;
    spotTasks().then(sendResponse);
    return true;   // the answer comes later
  }
  // The pop-up asks how it is going: sound levels and the last things heard
  if (message.type === 'status') {
    const s = session;
    sendResponse(s ? {
      call: s.channels[0].now || 0,
      you: s.own ? s.own.now || 0 : null,
      tail: s.transcript ? s.transcript.split('\n').slice(-3) : [],
      speaking: Date.now() - (s.speakingAt || 0) < 2500 ? s.speakingNow : [],
      // After 20 seconds of the call talking: is your microphone hearing it too, and has anyone been named?
      echo: Boolean(s.own) && (s.callLoud || 0) >= 40 && (s.recentBoth || 0) / (s.recentCall || 1) > 0.6,
      unnamed: Boolean(s.watched) && !s.everNamed && (s.callLoud || 0) >= 40,
    } : null);
    return;
  }
  if (message.type === 'pause') {
    if (session) pause();
    else pendingPause = true;   // still starting: pause as soon as it has
  }
  if (message.type === 'resume') {
    pendingPause = false;
    resume();
  }
  if (message.type === 'stop') finish('');
});
