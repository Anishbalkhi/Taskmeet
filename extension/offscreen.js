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

const defaultTitle = () => `Meeting on ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;

const sendPart = (blob, loud) => {
  const s = session;
  if (!s || blob.size < 2000 || !loud) return;
  s.queue = s.queue.then(async () => {
    try {
      const kind = (blob.type || '').split(';')[0];
      const res = await fetch(`${s.api}/workspaces/${s.workspaceId}/meeting-notes/live-part`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${s.token}`, 'Content-Type': ['audio/webm', 'audio/mp4', 'audio/ogg'].includes(kind) ? kind : 'audio/webm' },
        body: blob,
      });
      if (res.status === 401) {
        s.signIn = true;
        return finish('Sign in to MeetTask again, then start listening.', true);
      }
      if (res.status === 403 || res.status === 404) return finish('You are not in that workspace any more. Pick another one and start again.', true);
      if (!res.ok) return undefined;   // one part lost; keep listening
      const text = ((await res.json())?.data?.transcript || '').trim();
      if (text) s.transcript = s.transcript ? `${s.transcript}\n${text}` : text;
      if (s.transcript.length > MAX_TRANSCRIPT) finish('', true);
    } catch {
      // network hiccup: this part is lost, the meeting goes on
    }
    return undefined;
  });
};

const peakOf = (meter, samples) => {
  meter.getFloatTimeDomainData(samples);
  let peak = 0;
  for (let i = 0; i < samples.length; i += 1) peak = Math.max(peak, Math.abs(samples[i]));
  return peak;
};

const start = async ({ streamId, token, workspaceId, api }) => {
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

  const mixed = context.createMediaStreamDestination();
  const allMeter = context.createAnalyser();
  const callMeter = context.createAnalyser();
  allMeter.fftSize = 2048;
  callMeter.fftSize = 2048;
  [tab, mic].forEach((stream) => {
    if (!stream) return;
    const input = context.createMediaStreamSource(stream);
    input.connect(mixed);
    input.connect(allMeter);
    if (stream === tab) input.connect(callMeter);
  });

  const now = Date.now();
  const s = {
    token, workspaceId, api, context, streams: [tab, mic].filter(Boolean), micMissing: !mic,
    transcript: '', queue: Promise.resolve(), recorder: null, peak: 0, measured: false,
    activeMs: 0, lastSound: now, lastCallSound: now, paused: false, ending: false, signIn: false,
  };
  session = s;
  const samples = new Float32Array(allMeter.fftSize);
  const type = ['audio/webm;codecs=opus', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t));

  // Each part is a complete little recording of its own
  s.record = () => {
    const recorder = new MediaRecorder(mixed.stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32000 });
    const pieces = [];
    recorder.ondataavailable = (event) => { if (event.data.size) pieces.push(event.data); };
    recorder.onstop = () => {
      const loud = !s.measured || s.peak > QUIET_LEVEL;
      s.peak = 0;
      s.measured = false;
      sendPart(new Blob(pieces, { type: recorder.mimeType || type || 'audio/webm' }), loud);
    };
    recorder.start();
    return recorder;
  };
  s.nextPart = () => {
    const previous = s.recorder;
    s.recorder = s.record();
    if (previous && previous.state !== 'inactive') previous.stop();
  };

  s.recorder = s.record();
  s.firstTimer = setTimeout(() => {
    s.nextPart();
    s.partTimer = setInterval(s.nextPart, PART_MS);
  }, FIRST_PART_MS);

  s.tick = setInterval(() => {
    if (s.paused) return;
    const at = Date.now();
    const all = peakOf(allMeter, samples);
    const call = peakOf(callMeter, samples);
    s.peak = Math.max(s.peak, all);
    s.measured = true;
    if (all > QUIET_LEVEL) s.lastSound = at;
    if (call > QUIET_LEVEL) s.lastCallSound = at;
    s.activeMs += TICK_MS;
    if (s.activeMs >= MAX_MINUTES * 60000 || at - s.lastSound >= ALL_QUIET_STOP_MS || at - s.lastCallSound >= CALL_QUIET_STOP_MS) finish('');
  }, TICK_MS);

  // Closing the meeting tab ends the meeting
  tab.getTracks().forEach((track) => track.addEventListener('ended', () => finish('')));
};

// Nothing is recorded or sent while paused. The call keeps playing to the person.
const pause = () => {
  const s = session;
  if (!s || s.paused || s.ending) return;
  s.paused = true;
  clearTimeout(s.firstTimer);
  clearInterval(s.partTimer);
  if (s.recorder && s.recorder.state !== 'inactive') s.recorder.stop();   // what was said before the pause is still sent
};

const resume = () => {
  const s = session;
  if (!s || !s.paused || s.ending) return;
  s.paused = false;
  s.lastSound = Date.now();
  s.lastCallSound = Date.now();
  s.recorder = s.record();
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

  await new Promise((resolve) => {
    const recorder = s.recorder;
    if (!recorder || recorder.state === 'inactive') return resolve();
    recorder.addEventListener('stop', () => setTimeout(resolve, 0), { once: true });
    recorder.stop();
    return undefined;
  });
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
    problem: problem || (notes ? '' : 'Nothing was heard in that meeting.'),
  });
};

chrome.runtime.onMessage.addListener((message) => {
  if (message?.target !== 'offscreen') return;
  if (message.type === 'start') {
    start(message).catch((error) => {
      session = null;
      chrome.runtime.sendMessage({ target: 'background', type: 'finished', notes: '', problem: `Could not listen to this tab (${error?.message || 'unknown problem'}).` });
    });
  }
  if (message.type === 'pause') pause();
  if (message.type === 'resume') resume();
  if (message.type === 'stop') finish('');
});
