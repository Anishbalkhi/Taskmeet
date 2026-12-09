// Runs out of sight while a meeting is on: records the tab's sound (and the microphone, when allowed)
// in short parts and sends each part to MeetTask to be written down.
const FIRST_PART_MS = 20000;
const PART_MS = 60000;
const MAX_MINUTES = 120;
const MAX_TRANSCRIPT = 58000;
const QUIET_LEVEL = 0.008;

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
      if (res.status === 403 || res.status === 404) return finish('Open MeetTask and pick your workspace, then start listening again.', true);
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
  const meter = context.createAnalyser();
  meter.fftSize = 2048;
  [tab, mic].forEach((stream) => {
    if (!stream) return;
    const input = context.createMediaStreamSource(stream);
    input.connect(mixed);
    input.connect(meter);
  });

  const s = {
    token, workspaceId, api, context, streams: [tab, mic].filter(Boolean), micMissing: !mic,
    transcript: '', queue: Promise.resolve(), recorder: null, peak: 0, measured: false, startedAt: Date.now(), ending: false, signIn: false,
  };
  session = s;
  const samples = new Float32Array(meter.fftSize);
  const type = ['audio/webm;codecs=opus', 'audio/webm'].find((t) => MediaRecorder.isTypeSupported(t));

  // Each part is a complete little recording of its own
  const record = () => {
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
  const nextPart = () => {
    const previous = s.recorder;
    s.recorder = record();
    if (previous && previous.state !== 'inactive') previous.stop();
  };

  s.recorder = record();
  s.firstTimer = setTimeout(() => {
    nextPart();
    s.partTimer = setInterval(nextPart, PART_MS);
  }, FIRST_PART_MS);
  s.tick = setInterval(() => {
    meter.getFloatTimeDomainData(samples);
    let peak = 0;
    for (let i = 0; i < samples.length; i += 1) peak = Math.max(peak, Math.abs(samples[i]));
    s.peak = Math.max(s.peak, peak);
    s.measured = true;
    if (Date.now() - s.startedAt >= MAX_MINUTES * 60000) finish('');
  }, 500);

  // Closing the meeting tab ends the meeting
  tab.getTracks().forEach((track) => track.addEventListener('ended', () => finish('')));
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
    problem: problem || (notes ? '' : 'nothing was heard in that meeting. Click to try again.'),
  });
};

chrome.runtime.onMessage.addListener((message) => {
  if (message?.target !== 'offscreen') return;
  if (message.type === 'start') {
    start(message).catch((error) => {
      session = null;
      chrome.runtime.sendMessage({ target: 'background', type: 'finished', notes: '', problem: `could not listen to this tab (${error?.message || 'unknown problem'}). Click to try again.` });
    });
  }
  if (message.type === 'stop') finish('');
});
