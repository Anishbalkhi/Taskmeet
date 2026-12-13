import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { X, Sparkles, AlertCircle, ArrowLeft, Plus, Mic, Loader2 } from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useAuth } from "../../context/AuthContext";
import usePermission from "../../hooks/usePermission";
import { getWorkspaceMembers } from "../../api/workspaceApi";
import { extractMeetingTasks, createTask, transcribeRecording, recordingType, MAX_RECORDING_MB } from "../../api/taskApi";
import { TRANSLATE_TO } from "../../api/meetingApi";
import { createMeeting, getMeetings } from "../../api/meetingApi";
import { PRIORITY_OPTIONS, getStatus } from "./taskMeta";
import { useFeedback } from "../common/Feedback";

const MAX_NOTES = 60000;

const EXAMPLE = `Weekly sync, Monday

- Priya to send the client proposal by Friday
- Rahul will fix the login bug, urgent
- Book the venue for the offsite
- Decided to move the launch to next month`;

const localToday = () => {
    const d = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const defaultMeetingTitle = () =>
    `Meeting on ${new Date().toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" })}, ${new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}`;

// A short first line that is not itself an action item is taken as the meeting's name
const headingFromNotes = (notes, taskTitles) => {
    const first = (notes.split(/\r?\n/).find((l) => l.trim()) || "").trim().replace(/^#+\s*/, "").replace(/[:\s]+$/, "");
    if (first.length < 3 || first.length > 80) return "";
    if (/^(?:[-*•‣▪]|\d+[.)]|\[[ xX]?\])\s+/.test(first)) return "";
    const key = first.toLowerCase();
    if (taskTitles.some((t) => { const k = t.toLowerCase(); return k && (key.includes(k) || k.includes(key)); })) return "";
    return first;
};

const inputStyle = {
    background: "var(--input-bg)",
    border: "1px solid var(--input-border)",
    color: "var(--text-primary)",
};

/**
 * Paste meeting notes (or upload a recording to get them), review the tasks found, then create the ones you keep.
 * `preset` names the meeting up front, for one picked from the calendar: { title, series }. A live meeting also hands over its transcript as `notes`.
 * The meeting is saved too, so every task links back to it.
 * `preset.meetingId` opens it on a meeting that is already saved, to look for more tasks in its notes: they join that meeting.
 * onCreated(count, allCreated, meetingId) runs after the meeting was saved, with or without tasks (count can be 0).
 */
const MeetingNotesModal = ({ isOpen, onClose, onCreated, preset = null }) => {
    const { currentWorkspace, tasks: workspaceTasks } = useWorkspace();
    const { user } = useAuth();
    const canAssignOthers = usePermission("assignTask");
    const myId = String(user?.id || "");
    const { confirm } = useFeedback();

    const [step, setStep] = useState("notes"); // notes | review
    const [notes, setNotes] = useState("");
    const [rows, setRows] = useState([]);
    const [method, setMethod] = useState("ai");
    const [readOut, setReadOut] = useState({ summary: "", decisions: [] });
    const [members, setMembers] = useState([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [meetingTitle, setMeetingTitle] = useState("");
    const [meetingId, setMeetingId] = useState(null); // set once the meeting is saved, reused on retry
    const [lastMeeting, setLastMeeting] = useState(null);
    const [pastMeetings, setPastMeetings] = useState([]);
    const [series, setSeries] = useState("");
    const [seriesTouched, setSeriesTouched] = useState(false);
    const [listening, setListening] = useState(false); // a recording is being turned into text
    const [recordingLanguage, setRecordingLanguage] = useState("spoken");
    const [recordingNote, setRecordingNote] = useState("");
    // A recording carries voices, not names: the writer labels them "Speaker 1", "Speaker 2"
    const [voiceNames, setVoiceNames] = useState({});
    const voices = useMemo(() => [...new Set([...notes.matchAll(/^Speaker (\d{1,2}):/gm)].map((m) => m[1]))].slice(0, 10), [notes]);
    const namedVoices = voices.filter((n) => (voiceNames[n] || "").trim());
    const nameVoices = () => {
        let next = notes;
        namedVoices.forEach((n) => {
            // A name is a label at the start of a line: one short line, no colon
            const name = voiceNames[n].replace(/[:\r\n]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
            if (name) next = next.replace(new RegExp(`^Speaker ${n}:`, "gm"), `${name}:`);
        });
        setNotes(next.slice(0, MAX_NOTES));
        setVoiceNames({});
    };
    const fileRef = useRef(null);
    const uploadRef = useRef(null);
    // What the notes box holds right now, and which opening of this pop-up is on screen: a recording
    // takes a minute or two to read, and by then the person may have typed more, or closed and reopened it
    const notesRef = useRef("");
    useEffect(() => { notesRef.current = notes; }, [notes]);
    const opening = useRef(0);
    const savedNotes = useRef("");   // the notes the saved meeting was made from

    useEffect(() => {
        if (!isOpen) return;
        opening.current += 1;
        setStep("notes");
        setNotes((preset?.notes || "").slice(0, MAX_NOTES));
        setRows([]);
        setError("");
        setBusy(false);
        setMeetingTitle(preset?.title || defaultMeetingTitle());
        setReadOut({ summary: "", decisions: [] });
        setMeetingId(preset?.meetingId || null);
        savedNotes.current = preset?.meetingId ? (preset?.notes || "").slice(0, MAX_NOTES) : "";
        setVoiceNames({});
        setSeries(preset?.series || "");
        setSeriesTouched(!!preset?.series);
        setListening(false);
        setRecordingNote("");
        // Opened from "Upload a recording": start on that button instead of the notes box
        if (!preset?.upload) return undefined;
        const timer = setTimeout(() => uploadRef.current?.focus(), 80);
        return () => clearTimeout(timer);
    }, [isOpen]); // eslint-disable-line react-hooks/exhaustive-deps

    // The previous meeting, to remind people what is still open from it
    useEffect(() => {
        if (!isOpen || !currentWorkspace) return;
        let cancelled = false;
        setLastMeeting(null);
        getMeetings(currentWorkspace.id)
            .then((res) => {
                if (cancelled) return;
                const list = res.data.data || [];
                setLastMeeting(list[0] || null);
                setPastMeetings(list);
            })
            .catch(() => { /* the reminder is optional */ });
        return () => { cancelled = true; };
    }, [isOpen, currentWorkspace]);

    useEffect(() => {
        if (!isOpen || !currentWorkspace) return;
        let cancelled = false;
        getWorkspaceMembers(currentWorkspace.id)
            .then((res) => {
                if (cancelled) return;
                setMembers((res.data.data || []).map((m) => ({ id: String(m.id), name: m.name || m.email })));
            })
            .catch(() => !cancelled && setMembers([]));
        return () => { cancelled = true; };
    }, [isOpen, currentWorkspace]);

    useEffect(() => {
        if (!isOpen) return;
        const onKey = (e) => { if (e.key === "Escape" && !busy && !listening) leaveRef.current(); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [isOpen, busy, listening]);

    // A transcript from a recording or a live meeting exists nowhere else until the meeting is saved,
    // and long typed notes are work too: ask before they are thrown away
    const asking = useRef(false);
    const leaveRef = useRef(() => {});
    const unsaved = !!notes.trim() && !meetingId && !rows.some((r) => r.done)
        && (!!recordingNote || !!preset?.notes || notes.trim().length >= 200);
    leaveRef.current = async () => {
        if (asking.current) return;
        if (unsaved) {
            asking.current = true;
            const ok = await confirm({
                title: "Close without saving?",
                message: "These notes are not saved anywhere yet. If you close now they are gone.",
                confirmLabel: "Close and lose them",
                danger: true,
            });
            asking.current = false;
            if (!ok) return;
        }
        onClose();
    };
    const leave = () => leaveRef.current();

    if (!isOpen) return null;

    // Repeating meetings: offer the names already in use, and suggest one when the meeting name matches an earlier meeting
    const seriesNames = [...new Map(pastMeetings.filter((m) => m.series).map((m) => [m.series.toLowerCase(), m.series])).values()];
    const titleKey = meetingTitle.trim().toLowerCase();
    const earlier = titleKey
        ? pastMeetings.find((m) => m.title.trim().toLowerCase() === titleKey || (m.series || "").toLowerCase() === titleKey)
        : null;
    const suggestedSeries = earlier ? (earlier.series || earlier.title) : "";
    const seriesValue = seriesTouched ? series : suggestedSeries;

    const findTasks = async () => {
        if (!notes.trim()) { setError("Paste your meeting notes first."); return; }
        // Different notes after "Back to notes" are a different meeting: do not add them to the one already saved
        if (meetingId && notes !== savedNotes.current) setMeetingId(null);
        setBusy(true);
        setError("");
        try {
            const res = await extractMeetingTasks(currentWorkspace.id, notes, localToday());
            const found = res.data.data.tasks || [];
            setMethod(res.data.data.method);
            setReadOut({ summary: res.data.data.summary || "", decisions: res.data.data.decisions || [] });
            // Looking again in a saved meeting's notes: what is already a task there starts unticked
            const keepsMeeting = !!meetingId && notes === savedNotes.current;
            // The reader words a task a little differently each time ("Send the proposal", "Send proposal"), so compare without the small words
            const plain = (title) => String(title || "").toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w && !["the", "a", "an", "to"].includes(w)).join(" ");
            const have = new Set(keepsMeeting ? (workspaceTasks || []).filter((t) => t.meeting?.id === meetingId).map((t) => plain(t.title)) : []);
            const fresh = found.filter((t) => !have.has(plain(t.title)));
            if (found.length === 0 && keepsMeeting) {
                setError("No tasks found in these notes.");
                return;
            }
            if (keepsMeeting && fresh.length === 0) {
                setError("Everything found in these notes is already a task of this meeting.");
                return;
            }
            // No tasks is not a dead end: the meeting itself, with its summary and decisions, can still be saved
            setRows(found.map((t, i) => { const already = have.has(plain(t.title)); return { ...t, key: i, selected: !already, already, assignedTo: t.assignedTo || "", dueDate: t.dueDate || "" }; }));
            const heading = headingFromNotes(notes, found.map((t) => t.title || ""));
            if (heading) setMeetingTitle((current) => (current.startsWith("Meeting on ") ? heading : current));
            setStep("review");
        } catch (err) {
            setError(err.response?.data?.message || (err.code === "ECONNABORTED"
                ? "Reading the notes took too long. Try again, or paste a shorter part."
                : "Could not read the notes. Please try again."));
        } finally {
            setBusy(false);
        }
    };

    // Turns an uploaded recording into text and puts it in the notes box, to be read before finding tasks
    const readRecording = async (e) => {
        const file = e.target.files?.[0];
        e.target.value = "";
        if (!file) return;
        const type = recordingType(file);
        if (!type) { setError("That file type is not supported. Use MP3, M4A, WAV, OGG, WEBM, AAC or FLAC."); return; }
        if (file.size > MAX_RECORDING_MB * 1024 * 1024) {
            setError(`That recording is ${(file.size / 1048576).toFixed(1)} MB. The limit is ${MAX_RECORDING_MB} MB, so use a shorter or more compressed one.`);
            return;
        }
        setListening(true);
        setError("");
        setRecordingNote("");
        try {
            const openedAs = opening.current;
            const res = await transcribeRecording(currentWorkspace.id, file, type, recordingLanguage);
            if (openedAs !== opening.current) return;   // closed and opened again meanwhile: not these notes
            const { transcript, cutOff, untranslated, why } = res.data.data;
            const typed = notesRef.current.trim();   // including anything typed while the recording was read
            const joined = (typed ? `${typed}\n\n` : "") + transcript;
            const tooLong = joined.length > MAX_NOTES;
            setNotes(joined.slice(0, MAX_NOTES));
            setRecordingNote(untranslated
                ? `The recording was written down, but putting it into ${untranslated} did not work (reason: ${why || "unknown"}), so it is in the language that was spoken. Try the upload again in a minute.`
                : cutOff
                ? "The recording was long, so the transcript stops before the end. Read it through before finding tasks."
                : `Transcript of "${file.name}" added${tooLong ? `, cut to ${MAX_NOTES} characters` : ""}. Read it through before finding tasks.`);
        } catch (err) {
            setError(err.response?.data?.message || (err.code === "ECONNABORTED"
                ? "Reading the recording took too long. Try a shorter one."
                : "Could not read the recording. Please try again."));
        } finally {
            setListening(false);
        }
    };

    const updateRow = (key, changes) => setRows((prev) => prev.map((r) => (r.key === key ? { ...r, ...changes } : r)));

    const selected = rows.filter((r) => r.selected);
    const untitled = selected.some((r) => !r.title.trim());

    const createSelected = async () => {
        setBusy(true);
        setError("");
        let created = 0;
        const failed = [];

        let savedMeetingId = meetingId;
        if (!savedMeetingId) {
            try {
                const res = await createMeeting(currentWorkspace.id, meetingTitle.trim(), notes, seriesValue.trim(), readOut);
                savedMeetingId = res.data.data.id;
                setMeetingId(savedMeetingId);
                savedNotes.current = notes;
                // Saved without tasks: that is the whole job
                if (selected.length === 0) { setBusy(false); onCreated(0, true, savedMeetingId); return; }
            } catch (err) {
                setBusy(false);
                setError(err.response?.data?.message || "Could not save the meeting. Please try again.");
                return;
            }
        }

        // One at a time so a failure tells us exactly which task it was
        for (const row of selected) {
            try {
                await createTask(currentWorkspace.id, {
                    title: row.title.trim(),
                    description: row.description,
                    priority: row.priority,
                    status: "Todo",
                    dueDate: row.dueDate,
                    assignedTo: row.assignedTo || null,
                    meeting: savedMeetingId,
                });
                created += 1;
                updateRow(row.key, { selected: false, done: true });
            } catch (err) {
                failed.push(`"${row.title}" (${err.response?.data?.message || "could not be created"})`);
            }
        }
        setBusy(false);
        if (created > 0) onCreated(created, failed.length === 0, savedMeetingId);
        if (failed.length) {
            setError(`${created} created. Not created: ${failed.join("; ")}`);
        }
    };

    const stillOpen = lastMeeting
        ? (workspaceTasks || []).filter((t) => t.meeting?.id === lastMeeting.id && getStatus(t.status).value !== "Completed")
        : [];

    const assigneeOptions = canAssignOthers ? members : members.filter((m) => m.id === myId);

    return (
        <div className="fixed inset-0 z-[9000] flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-sm" onClick={() => !busy && !listening && leave()}>
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="notes-modal-title"
                onClick={(e) => e.stopPropagation()}
                className="w-full sm:max-w-3xl max-h-[92vh] overflow-hidden flex flex-col rounded-t-2xl sm:rounded-2xl"
                style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-primary)", boxShadow: "var(--shadow-xl)" }}
            >
                <div className="px-5 sm:px-6 py-4 flex items-center justify-between shrink-0" style={{ borderBottom: "1px solid var(--border-primary)" }}>
                    <div className="min-w-0">
                        <h2 id="notes-modal-title" className="text-base font-semibold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
                            <Sparkles className="w-4 h-4" /> Tasks from meeting notes
                        </h2>
                        <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                            {step === "notes" ? "Step 1 of 2: paste the notes or upload a recording" : "Step 2 of 2: review before creating"}
                        </p>
                    </div>
                    <button onClick={leave} disabled={busy} aria-label="Close" className="p-1.5 rounded-lg hover:bg-[var(--bg-hover)] disabled:opacity-50" style={{ color: "var(--text-tertiary)" }}>
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 sm:p-6">
                    {step === "notes" ? (
                        <>
                            {stillOpen.length > 0 && (
                                <div className="rounded-lg p-3 mb-4" style={{ background: "var(--bg-tertiary)", border: "1px solid var(--border-primary)" }}>
                                    <p className="text-xs font-semibold mb-1.5" style={{ color: "var(--text-secondary)" }}>
                                        Still open from "{lastMeeting.title}" ({stillOpen.length})
                                    </p>
                                    <ul className="space-y-1">
                                        {stillOpen.slice(0, 5).map((t) => (
                                            <li key={t.id} className="text-xs flex items-center gap-2 min-w-0" style={{ color: "var(--text-tertiary)" }}>
                                                <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: "var(--tone-amber)" }} />
                                                <span className="truncate">{t.title}{t.assignedTo ? ` · ${t.assignedTo.name}` : ""}</span>
                                            </li>
                                        ))}
                                    </ul>
                                    <Link to={`/dashboard/meetings/${lastMeeting.id}`} onClick={onClose} className="inline-block text-xs mt-2 underline underline-offset-2" style={{ color: "var(--text-secondary)" }}>
                                        {stillOpen.length > 5 ? `See all ${stillOpen.length}` : "Open that meeting"}
                                    </Link>
                                </div>
                            )}
                            <label htmlFor="meeting-notes" className="block text-sm font-medium mb-2" style={{ color: "var(--text-secondary)" }}>
                                Meeting notes or transcript
                            </label>
                            <textarea
                                id="meeting-notes"
                                value={notes}
                                onChange={(e) => setNotes(e.target.value.slice(0, MAX_NOTES))}
                                rows={12}
                                autoFocus
                                placeholder={EXAMPLE}
                                className="w-full px-3 py-2.5 text-sm rounded-lg focus:outline-none"
                                style={{ ...inputStyle, resize: "vertical" }}
                            />
                            <div className="flex items-center justify-between mt-1.5 text-xs" style={{ color: "var(--text-muted)" }}>
                                <span>Nothing is created until you review the list.</span>
                                <span style={{ fontFamily: "var(--font-mono)" }}>{notes.length}/{MAX_NOTES}</span>
                            </div>
                            {voices.length > 0 && (
                                <fieldset className="mt-4 p-3 rounded-lg" style={{ border: "1px solid var(--border-primary)" }}>
                                    <legend className="px-1 text-sm font-medium" style={{ color: "var(--text-secondary)" }}>Who is speaking?</legend>
                                    <p className="text-xs mb-3 leading-relaxed" style={{ color: "var(--text-muted)" }}>
                                        A recording has voices but no names. Type who each speaker is, so tasks go to the right person. Leave one empty to keep its label.
                                    </p>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {voices.map((n) => (
                                            <label key={n} className="flex items-center gap-2 text-sm" style={{ color: "var(--text-secondary)" }}>
                                                <span className="shrink-0 w-20">Speaker {n}</span>
                                                <input
                                                    type="text"
                                                    value={voiceNames[n] || ""}
                                                    onChange={(e) => setVoiceNames((prev) => ({ ...prev, [n]: e.target.value.slice(0, 40) }))}
                                                    placeholder="Name"
                                                    list="voice-name-options"
                                                    className="flex-1 min-w-0 px-2 py-1.5 text-sm rounded-lg focus:outline-none"
                                                    style={inputStyle}
                                                />
                                            </label>
                                        ))}
                                    </div>
                                    <datalist id="voice-name-options">
                                        {(members || []).map((m) => <option key={m.id} value={m.name} />)}
                                    </datalist>
                                    <button type="button" onClick={nameVoices} disabled={!namedVoices.length} className="mt-3 px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50" style={{ border: "1px solid var(--border-primary)", color: "var(--text-secondary)" }}>
                                        Put the names in
                                    </button>
                                </fieldset>
                            )}
                            <div className="mt-4 pt-4 flex flex-wrap items-center gap-x-3 gap-y-2" style={{ borderTop: "1px solid var(--border-primary)" }}>
                                <input ref={fileRef} type="file" accept="audio/*,video/mp4,video/webm,.mp3,.m4a,.wav,.ogg,.webm,.aac,.flac" onChange={readRecording} className="sr-only" tabIndex={-1} aria-hidden="true" />
                                <button ref={uploadRef} type="button" onClick={() => fileRef.current?.click()} disabled={busy || listening} className="px-3 py-2 rounded-lg text-sm font-medium inline-flex items-center gap-1.5 shrink-0 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-secondary)]" style={preset?.upload && !notes ? { background: "var(--accent-primary)", color: "var(--text-inverse)" } : { border: "1px solid var(--border-primary)", color: "var(--text-secondary)" }}>
                                    {listening ? <Loader2 className="w-4 h-4 animate-spin" /> : <Mic className="w-4 h-4" />}
                                    {listening ? "Listening to the recording…" : "Upload a recording"}
                                </button>
                                <label htmlFor="recordingLanguage" className="sr-only">Language to write the recording in</label>
                                <select id="recordingLanguage" value={recordingLanguage} onChange={(e) => setRecordingLanguage(e.target.value)} disabled={busy || listening} className="px-2 py-2 rounded-lg text-sm shrink-0" style={{ border: "1px solid var(--border-primary)", background: "var(--bg-primary)", color: "var(--text-secondary)" }}>
                                    <option value="spoken">Write as spoken</option>
                                    {TRANSLATE_TO.map(([value, label]) => <option key={value} value={value}>Write in {label}</option>)}
                                </select>
                                <p className="text-xs flex-1 min-w-[12rem] leading-relaxed" aria-live="polite" style={{ color: recordingNote ? "var(--text-secondary)" : "var(--text-muted)" }}>
                                    {listening
                                        ? "This can take a minute or two. Keep this window open."
                                        : recordingNote || `No notes? Upload the audio instead: MP3, M4A or WAV, up to ${MAX_RECORDING_MB} MB. It is sent to Google's Gemini to be written down, and MeetTask does not keep the file.`}
                                </p>
                            </div>
                        </>
                    ) : (
                        <>
                            {!!meetingId && notes === savedNotes.current && rows.length > 0 && (
                                <p className="text-xs mb-4 px-3 py-2 rounded-lg leading-relaxed" style={{ background: "var(--bg-tertiary)", color: "var(--text-secondary)" }}>
                                    These will be added to the meeting that is already saved. It may already have some of them under other words, so untick any repeats.
                                </p>
                            )}
                            {rows.length === 0 && (
                                <p className="text-sm mb-4 px-3 py-2.5 rounded-lg leading-relaxed" role="status" style={{ background: "var(--bg-tertiary)", color: "var(--text-secondary)" }}>
                                    No tasks were found in these notes. You can still save the meeting, so its notes and summary are kept. To get tasks, go back and write each one on its own line, for example "Priya to send the proposal by Friday".
                                </p>
                            )}
                            {method === "basic" && (
                                <p className="text-xs mb-4 px-3 py-2 rounded-lg" style={{ background: "var(--bg-tertiary)", color: "var(--text-tertiary)" }}>
                                    Read with the basic line-by-line reader, so check owners and dates carefully.
                                </p>
                            )}
                            <label htmlFor="meeting-title" className="block text-sm font-medium mb-2" style={{ color: "var(--text-secondary)" }}>
                                Meeting name
                            </label>
                            <input
                                id="meeting-title"
                                type="text"
                                value={meetingTitle}
                                disabled={busy || !!meetingId}
                                onChange={(e) => setMeetingTitle(e.target.value)}
                                maxLength={120}
                                className="w-full px-3 py-2 text-sm rounded-lg focus:outline-none mb-3"
                                style={inputStyle}
                            />
                            <label htmlFor="meeting-series" className="block text-sm font-medium mb-2" style={{ color: "var(--text-secondary)" }}>
                                Repeating meeting <span className="font-normal" style={{ color: "var(--text-muted)" }}>(optional)</span>
                            </label>
                            <input
                                id="meeting-series"
                                type="text"
                                list="meeting-series-names"
                                value={seriesValue}
                                disabled={busy || !!meetingId}
                                onChange={(e) => { setSeries(e.target.value); setSeriesTouched(true); }}
                                maxLength={120}
                                placeholder='For example "Weekly sync"'
                                className="w-full px-3 py-2 text-sm rounded-lg focus:outline-none"
                                style={inputStyle}
                            />
                            <datalist id="meeting-series-names">
                                {seriesNames.map((name) => <option key={name} value={name} />)}
                            </datalist>
                            <p className="text-xs mt-1.5 mb-4" style={{ color: "var(--text-muted)" }}>
                                {!seriesTouched && suggestedSeries
                                    ? "Suggested because an earlier meeting has this name. Clear it if this is a one-off."
                                    : "Meetings that share a name here are scored together, to show whether the meeting is worth keeping."}
                            </p>
                            <ul className="space-y-3">
                                {rows.map((row) => (
                                    <li key={row.key} className="rounded-lg p-3" style={{ border: "1px solid var(--border-primary)", opacity: row.selected ? 1 : 0.55 }}>
                                        <div className="flex items-start gap-3">
                                            <input
                                                type="checkbox"
                                                checked={row.selected}
                                                disabled={row.done || busy}
                                                onChange={(e) => updateRow(row.key, { selected: e.target.checked })}
                                                aria-label={`Create task: ${row.title}`}
                                                className="mt-2.5 w-4 h-4 shrink-0"
                                            />
                                            <div className="flex-1 min-w-0">
                                                <input
                                                    type="text"
                                                    value={row.title}
                                                    disabled={row.done || busy}
                                                    onChange={(e) => updateRow(row.key, { title: e.target.value })}
                                                    aria-label="Task name"
                                                    maxLength={200}
                                                    className="w-full px-3 py-2 text-sm font-medium rounded-lg focus:outline-none"
                                                    style={inputStyle}
                                                />
                                                {row.description && (
                                                    <p className="text-xs mt-1.5" style={{ color: "var(--text-tertiary)" }}>{row.description}</p>
                                                )}
                                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-2">
                                                    <select
                                                        value={row.assignedTo}
                                                        disabled={row.done || busy}
                                                        onChange={(e) => updateRow(row.key, { assignedTo: e.target.value })}
                                                        aria-label="Assignee"
                                                        className="px-2.5 py-2 text-xs rounded-lg focus:outline-none min-w-0"
                                                        style={inputStyle}
                                                    >
                                                        <option value="">Unassigned</option>
                                                        {assigneeOptions.map((m) => (
                                                            <option key={m.id} value={m.id}>{m.name}{m.id === myId ? " (you)" : ""}</option>
                                                        ))}
                                                    </select>
                                                    <input
                                                        type="date"
                                                        value={row.dueDate}
                                                        disabled={row.done || busy}
                                                        onChange={(e) => updateRow(row.key, { dueDate: e.target.value })}
                                                        aria-label="Due date"
                                                        className="px-2.5 py-2 text-xs rounded-lg focus:outline-none min-w-0"
                                                        style={{ ...inputStyle, colorScheme: "light dark" }}
                                                    />
                                                    <select
                                                        value={row.priority}
                                                        disabled={row.done || busy}
                                                        onChange={(e) => updateRow(row.key, { priority: e.target.value })}
                                                        aria-label="Priority"
                                                        className="px-2.5 py-2 text-xs rounded-lg focus:outline-none min-w-0"
                                                        style={inputStyle}
                                                    >
                                                        {PRIORITY_OPTIONS.map((p) => <option key={p.value} value={p.value}>{p.label} priority</option>)}
                                                    </select>
                                                </div>
                                                {row.already && !row.done && <p className="text-xs mt-1.5" style={{ color: "var(--text-muted)" }}>Already a task of this meeting</p>}
                                                {row.done && <p className="text-xs mt-1.5" style={{ color: "var(--tone-green)" }}>Created</p>}
                                            </div>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                            {!canAssignOthers && (
                                <p className="text-xs mt-3" style={{ color: "var(--text-muted)" }}>
                                    Only admins and managers can assign tasks to others, so you can assign these to yourself or leave them unassigned.
                                </p>
                            )}
                        </>
                    )}
                </div>

                {error && (
                    <div role="alert" className="mx-5 sm:mx-6 mb-3 px-3 py-2 rounded-lg text-sm flex items-start gap-2" style={{ background: "rgba(239,68,68,0.1)", color: "var(--tone-red)", border: "1px solid rgba(239,68,68,0.3)" }}>
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /> <span>{error}</span>
                    </div>
                )}

                <div className="px-5 sm:px-6 py-4 flex items-center justify-between gap-3 shrink-0" style={{ borderTop: "1px solid var(--border-primary)" }}>
                    {step === "review" ? (
                        <button type="button" onClick={() => { setStep("notes"); setError(""); }} disabled={busy} className="px-3 py-2 text-sm rounded-lg font-medium flex items-center gap-1.5 hover:bg-[var(--bg-hover)] disabled:opacity-50" style={{ color: "var(--text-secondary)" }}>
                            <ArrowLeft className="w-4 h-4" /> Back to notes
                        </button>
                    ) : <span />}
                    <div className="flex items-center gap-3">
                        <button type="button" onClick={leave} disabled={busy} className="px-4 py-2 text-sm rounded-lg font-medium hover:bg-[var(--bg-hover)] disabled:opacity-50" style={{ color: "var(--text-secondary)" }}>
                            {rows.some((r) => r.done) ? "Close" : "Cancel"}
                        </button>
                        {step === "notes" ? (
                            <button type="button" onClick={findTasks} disabled={busy || listening || !notes.trim()} className="px-5 py-2 rounded-lg font-semibold text-sm flex items-center gap-2 disabled:opacity-50 hover:opacity-90" style={{ background: "var(--accent-primary)", color: "var(--text-inverse)" }}>
                                {busy
                                    ? <span className="w-4 h-4 border-2 rounded-full animate-spin" style={{ borderColor: "currentColor", borderTopColor: "transparent" }} />
                                    : <Sparkles className="w-4 h-4" />}
                                {busy ? "Reading notes…" : "Find tasks"}
                            </button>
                        ) : (
                            <button type="button" onClick={createSelected} disabled={busy || (selected.length === 0 && !!meetingId) || untitled || !meetingTitle.trim()} className="px-5 py-2 rounded-lg font-semibold text-sm flex items-center gap-2 disabled:opacity-50 hover:opacity-90" style={{ background: "var(--accent-primary)", color: "var(--text-inverse)" }}>
                                {busy
                                    ? <span className="w-4 h-4 border-2 rounded-full animate-spin" style={{ borderColor: "currentColor", borderTopColor: "transparent" }} />
                                    : <Plus className="w-4 h-4" />}
                                {busy ? "Saving…" : selected.length === 0 && !meetingId ? "Save the meeting" : `Create ${selected.length} task${selected.length === 1 ? "" : "s"}`}
                            </button>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default MeetingNotesModal;
