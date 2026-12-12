import { useEffect, useRef, useState } from "react";
import { X, Radio, Mic, MonitorUp, Loader2, AlertCircle, ExternalLink, Square } from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { transcribeLiveChunk } from "../../api/taskApi";

const FIRST_PART_MS = 20000;   // a short first part, so words show up quickly
const PART_MS = 60000;         // after that the meeting is written down a minute at a time
const MAX_MINUTES = 120;
const MAX_TRANSCRIPT = 58000;  // the notes box takes 60,000 characters
const QUIET_LEVEL = 0.008;     // a part that never gets louder than this is silence and is not sent

const primaryBtn = { background: "var(--accent-primary)", color: "var(--text-inverse)" };
const quietBtn = { border: "1px solid var(--border-primary)", color: "var(--text-secondary)" };
const inputStyle = { background: "var(--input-bg)", border: "1px solid var(--input-border)", color: "var(--text-primary)" };

const defaultTitle = () => `Meeting on ${new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short" })}`;
const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

/**
 * Listens to a meeting while it happens and writes it down a minute at a time.
 * Two ways in: share the browser tab the call is in (its sound plus this microphone), or
 * this device's microphone alone for a meeting in the room. `onDone({ title, notes })` gets the transcript.
 */
const LiveMeeting = ({ isOpen, onClose, onDone }) => {
    const { currentWorkspace } = useWorkspace();
    const [phase, setPhase] = useState("setup");   // setup | listening | finishing
    const [link, setLink] = useState("");
    const [title, setTitle] = useState("");
    const [transcript, setTranscript] = useState("");
    const [error, setError] = useState("");
    const [note, setNote] = useState("");
    const [micNote, setMicNote] = useState("");   // stays up for the whole meeting
    const [seconds, setSeconds] = useState(0);
    const [waiting, setWaiting] = useState(0);
    const [starting, setStarting] = useState("");

    const live = useRef(null);            // everything that must be shut down: streams, audio graph, timers, recorder
    const transcriptRef = useRef("");
    const queue = useRef(Promise.resolve());
    const finishRef = useRef(() => {});
    const scrollRef = useRef(null);
    const discarded = useRef(false);
    const run = useRef(0);   // which recording this is: parts still being written for an earlier one are dropped

    useEffect(() => {
        if (!isOpen) return;
        run.current += 1;
        setPhase("setup");
        setLink("");
        setTitle("");
        setTranscript("");
        transcriptRef.current = "";
        setError("");
        setNote("");
        setMicNote("");
        setSeconds(0);
        setWaiting(0);
        setStarting("");
        discarded.current = false;
    }, [isOpen]);

    const shutDown = () => {
        const session = live.current;
        if (!session) return;
        live.current = null;
        clearTimeout(session.firstTimer);
        clearInterval(session.partTimer);
        clearInterval(session.tick);
        if (session.recorder && session.recorder.state !== "inactive") {
            session.recorder.onstop = null;
            session.recorder.stop();
        }
        session.streams.forEach((stream) => stream.getTracks().forEach((track) => track.stop()));
        session.context?.close().catch(() => {});
    };

    // Leaving the page or closing the pop-up must let go of the microphone and the shared tab
    useEffect(() => shutDown, []);
    useEffect(() => { if (!isOpen) shutDown(); }, [isOpen]);

    useEffect(() => {
        if (phase === "setup") return undefined;
        const warn = (event) => { event.preventDefault(); event.returnValue = ""; };
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [phase]);

    useEffect(() => {
        if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }, [transcript]);

    const sendPart = (blob, loud) => {
        if (blob.size < 2000 || !loud) return;   // nothing was said in this part
        const workspaceId = currentWorkspace.id;
        const mine = run.current;
        setWaiting((n) => n + 1);
        // One after another, so the transcript stays in the order things were said
        queue.current = queue.current.then(async () => {
            try {
                const res = await transcribeLiveChunk(workspaceId, blob);
                if (mine !== run.current) return;   // discarded, and maybe started again, while this was written
                const text = (res.data?.data?.transcript || "").trim();
                if (text) {
                    transcriptRef.current = transcriptRef.current ? `${transcriptRef.current}\n${text}` : text;
                    setTranscript(transcriptRef.current);
                    setNote("");
                    if (transcriptRef.current.length > MAX_TRANSCRIPT) finishRef.current("The transcript is full, so listening stopped.");
                }
            } catch (err) {
                if (mine === run.current) setNote(err.response?.data?.message || "One part could not be written down. Still listening.");
            } finally {
                if (mine === run.current) setWaiting((n) => n - 1);
            }
        });
    };

    const start = async (source) => {
        setError("");
        setNote("");
        setMicNote("");
        if (!currentWorkspace) return setError("Pick a workspace first.");
        if (!window.MediaRecorder || !navigator.mediaDevices?.getUserMedia) {
            return setError("This browser cannot listen to a meeting. Use Chrome or Edge.");
        }
        if (source === "tab" && !navigator.mediaDevices.getDisplayMedia) {
            return setError("Listening to a meeting tab needs Chrome or Edge on a computer. On this device, use the microphone instead.");
        }

        setStarting(source);
        const streams = [];
        const giveUp = (message) => {
            streams.forEach((stream) => stream.getTracks().forEach((track) => track.stop()));
            setStarting("");
            setError(message);
        };

        let tab = null;
        if (source === "tab") {
            try {
                tab = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
            } catch {
                return giveUp("Nothing was shared, so listening did not start.");
            }
            streams.push(tab);
            if (!tab.getAudioTracks().length) {
                return giveUp('No sound came with that share. Start again, choose the meeting under "Chrome tab", and switch on "Also share tab audio".');
            }
        }

        let mic = null;
        try {
            mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
            streams.push(mic);
        } catch {
            if (source === "mic") return giveUp("The microphone is blocked. Allow it from the icon in the address bar, then try again.");
            setMicNote("The microphone is blocked, so your own voice is not captured. Everyone else in the call is.");
        }

        // Mix the call's sound and the microphone into one track, and watch how loud it gets
        const context = new AudioContext();
        const mixed = context.createMediaStreamDestination();
        const meter = context.createAnalyser();
        meter.fftSize = 2048;
        [tab, mic].forEach((stream) => {
            if (!stream || !stream.getAudioTracks().length) return;
            const input = context.createMediaStreamSource(new MediaStream(stream.getAudioTracks()));
            input.connect(mixed);
            input.connect(meter);
        });

        const type = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported(t));
        const session = { streams, context, recorder: null, peak: 0, measured: false, startedAt: Date.now() };
        const samples = new Float32Array(meter.fftSize);

        // Each part is its own complete little recording, so it can be read on its own
        const record = () => {
            const recorder = new MediaRecorder(mixed.stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: 32000 });
            const pieces = [];
            recorder.ondataavailable = (event) => { if (event.data.size) pieces.push(event.data); };
            recorder.onstop = () => {
                const loud = !session.measured || session.peak > QUIET_LEVEL;
                session.peak = 0;
                session.measured = false;
                sendPart(new Blob(pieces, { type: recorder.mimeType || type || "audio/webm" }), loud);
            };
            recorder.start();
            return recorder;
        };
        const nextPart = () => {
            const previous = session.recorder;
            session.recorder = record();
            if (previous && previous.state !== "inactive") previous.stop();
        };

        session.recorder = record();
        session.firstTimer = setTimeout(() => {
            nextPart();
            session.partTimer = setInterval(nextPart, PART_MS);
        }, FIRST_PART_MS);
        session.tick = setInterval(() => {
            meter.getFloatTimeDomainData(samples);
            let peak = 0;
            for (let i = 0; i < samples.length; i += 1) peak = Math.max(peak, Math.abs(samples[i]));
            session.peak = Math.max(session.peak, peak);
            session.measured = true;
            const elapsed = Math.round((Date.now() - session.startedAt) / 1000);
            setSeconds(elapsed);
            if (elapsed >= MAX_MINUTES * 60) finishRef.current(`Listening stops after ${MAX_MINUTES} minutes.`);
        }, 500);

        // Closing the call's tab, or pressing the browser's "Stop sharing", ends the meeting here too
        if (tab) tab.getTracks().forEach((track) => track.addEventListener("ended", () => finishRef.current()));

        live.current = session;
        queue.current = Promise.resolve();
        setSeconds(0);
        setStarting("");
        setPhase("listening");
    };

    const finish = async (reason = "") => {
        const session = live.current;
        if (!session) return;
        live.current = null;
        setPhase("finishing");
        if (reason) setNote(reason);
        clearTimeout(session.firstTimer);
        clearInterval(session.partTimer);
        clearInterval(session.tick);

        // Let the last part finish recording, then wait for every part to be written down
        await new Promise((resolve) => {
            const recorder = session.recorder;
            if (!recorder || recorder.state === "inactive") return resolve();
            recorder.addEventListener("stop", () => setTimeout(resolve, 0), { once: true });
            recorder.stop();
        });
        session.streams.forEach((stream) => stream.getTracks().forEach((track) => track.stop()));
        session.context.close().catch(() => {});
        await queue.current;

        if (discarded.current) return;
        const notes = transcriptRef.current.trim();
        if (!notes) {
            setPhase("setup");
            setError("Nothing was heard, so there is no transcript. Check that the meeting's sound was shared and try again.");
            return;
        }
        onDone({ title: title.trim() || defaultTitle(), notes });
    };
    finishRef.current = finish;

    const discard = () => {
        discarded.current = true;
        run.current += 1;
        shutDown();
        onClose();
    };

    const openMeeting = () => {
        const address = link.trim();
        if (!/^https:\/\/[^\s]+\.[^\s]+/i.test(address)) return setError("Paste the full meeting link, starting with https://");
        setError("");
        window.open(address, "_blank", "noopener,noreferrer");
    };

    if (!isOpen) return null;
    const busy = phase !== "setup";

    return (
        <div className="fixed inset-0 z-[9000] flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-sm" onClick={() => !busy && !starting && onClose()}>
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="live-meeting-title"
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-2xl max-h-[92vh] overflow-hidden flex flex-col rounded-t-2xl sm:rounded-2xl"
                style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-primary)", boxShadow: "var(--shadow-xl)" }}
            >
                <div className="px-5 sm:px-6 py-4 flex items-center justify-between shrink-0" style={{ borderBottom: "1px solid var(--border-primary)" }}>
                    <div className="min-w-0">
                        <h2 id="live-meeting-title" className="text-base font-semibold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
                            <Radio className="w-4 h-4" /> Live meeting
                        </h2>
                        <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                            {phase === "setup" ? "MeetTask listens while you meet, then turns what was said into tasks" : phase === "listening" ? "Listening. Keep this tab open until the meeting ends." : "Writing down the last part..."}
                        </p>
                    </div>
                    {!busy && (
                        <button onClick={onClose} disabled={!!starting} aria-label="Close" className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] disabled:opacity-50" style={{ color: "var(--text-tertiary)" }}>
                            <X className="w-4 h-4" />
                        </button>
                    )}
                </div>

                <div className="flex-1 overflow-y-auto p-5 sm:p-6">
                    {phase === "setup" ? (
                        <>
                            <label htmlFor="live-title" className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>Meeting name</label>
                            <input
                                id="live-title"
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                maxLength={120}
                                placeholder={defaultTitle()}
                                className="w-full px-3 py-2 rounded-lg text-sm outline-none mb-4"
                                style={inputStyle}
                            />

                            <label htmlFor="live-link" className="block text-sm font-medium mb-1.5" style={{ color: "var(--text-secondary)" }}>
                                Meeting link <span className="font-normal" style={{ color: "var(--text-muted)" }}>(Google Meet, Zoom or Teams, in the browser)</span>
                            </label>
                            <div className="flex gap-2">
                                <input
                                    id="live-link"
                                    type="url"
                                    inputMode="url"
                                    value={link}
                                    onChange={(e) => setLink(e.target.value)}
                                    onKeyDown={(e) => { if (e.key === "Enter") openMeeting(); }}
                                    placeholder="https://meet.google.com/abc-defg-hij"
                                    className="flex-1 min-w-0 px-3 py-2 rounded-lg text-sm outline-none"
                                    style={inputStyle}
                                />
                                <button type="button" onClick={openMeeting} disabled={!link.trim()} className="px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 shrink-0 disabled:opacity-50" style={quietBtn}>
                                    <ExternalLink className="w-4 h-4" /> Open
                                </button>
                            </div>

                            <ol className="text-xs mt-3 space-y-1 list-decimal pl-4" style={{ color: "var(--text-tertiary)" }}>
                                <li>Open the meeting. It loads in a new tab; join it there.</li>
                                <li>Come back here and press <strong>Listen to the meeting tab</strong>.</li>
                                <li>In the browser's box, choose the meeting under <strong>Chrome tab</strong> and switch on <strong>Also share tab audio</strong>.</li>
                            </ol>

                            <div className="flex flex-wrap gap-2 mt-5">
                                <button type="button" onClick={() => start("tab")} disabled={!!starting} className="px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 disabled:opacity-50" style={primaryBtn}>
                                    {starting === "tab" ? <Loader2 className="w-4 h-4 animate-spin" /> : <MonitorUp className="w-4 h-4" />} Listen to the meeting tab
                                </button>
                                <button type="button" onClick={() => start("mic")} disabled={!!starting} className="px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2 disabled:opacity-50" style={quietBtn}>
                                    {starting === "mic" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />} Microphone only
                                </button>
                            </div>
                            <p className="text-xs mt-2" style={{ color: "var(--text-muted)" }}>
                                Microphone only is for a meeting in the room, or on a phone.
                            </p>

                            <p className="text-xs mt-5 rounded-lg p-3" style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border-primary)", color: "var(--text-tertiary)" }}>
                                Tell the people in the meeting that it is being written down. The sound is sent to Google's Gemini a minute at a time to be turned into text; MeetTask does not keep the audio. Up to {MAX_MINUTES} minutes.
                            </p>
                        </>
                    ) : (
                        <>
                            <div className="flex items-center gap-3 flex-wrap">
                                <span className="inline-flex items-center gap-2 text-sm font-semibold" style={{ color: "var(--text-primary)" }}>
                                    <span className={`w-2.5 h-2.5 rounded-full ${phase === "listening" ? "animate-pulse" : ""}`} style={{ background: "var(--tone-red)" }} />
                                    {phase === "listening" ? "Listening" : "Finishing"}
                                </span>
                                <span className="text-sm" style={{ color: "var(--text-tertiary)", fontFamily: "var(--font-mono)" }}>{clock(seconds)}</span>
                                {waiting > 0 && (
                                    <span className="text-xs inline-flex items-center gap-1.5" style={{ color: "var(--text-muted)" }}>
                                        <Loader2 className="w-3 h-3 animate-spin" /> writing down
                                    </span>
                                )}
                            </div>

                            <div
                                ref={scrollRef}
                                tabIndex={0}
                                aria-label="Transcript so far"
                                className="mt-3 rounded-lg p-3 text-sm whitespace-pre-wrap overflow-y-auto"
                                style={{ ...inputStyle, minHeight: "12rem", maxHeight: "45vh" }}
                            >
                                {transcript || <span style={{ color: "var(--text-muted)" }}>The first words appear after about 20 seconds, then every minute.</span>}
                            </div>
                            <p className="text-xs mt-1.5" style={{ color: "var(--text-muted)" }}>
                                You can correct the text on the next screen, before any task is created.
                            </p>
                        </>
                    )}

                    {micNote && <p className="text-xs mt-3" style={{ color: "var(--text-tertiary)" }}>{micNote}</p>}
                    {note && <p role="status" className="text-xs mt-3" style={{ color: "var(--text-tertiary)" }}>{note}</p>}
                    {error && (
                        <p role="alert" className="text-sm mt-3 flex items-start gap-2" style={{ color: "var(--tone-red)" }}>
                            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" /> <span>{error}</span>
                        </p>
                    )}
                </div>

                {busy && (
                    <div className="px-5 sm:px-6 py-3 flex items-center justify-end gap-2 shrink-0" style={{ borderTop: "1px solid var(--border-primary)" }}>
                        <button type="button" onClick={discard} className="px-3 py-2 rounded-lg text-sm font-medium" style={{ color: "var(--text-secondary)" }}>
                            Discard
                        </button>
                        <button type="button" onClick={() => finish()} disabled={phase !== "listening"} className="px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 disabled:opacity-60" style={primaryBtn}>
                            {phase === "finishing" ? <Loader2 className="w-4 h-4 animate-spin" /> : <Square className="w-3.5 h-3.5" />} End and find tasks
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
};

export default LiveMeeting;
