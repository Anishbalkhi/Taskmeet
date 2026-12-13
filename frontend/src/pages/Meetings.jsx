import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { FileText, Sparkles, ChevronRight, ChevronDown, Loader2, Radio, Mic, Plus } from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext";
import { useTaskActions } from "../context/TaskActionsContext";
import usePermission from "../hooks/usePermission";
import { getMeetings, getMeetingSeries, getSeriesAdvice, askWorkspace } from "../api/meetingApi";
import CalendarPanel from "../components/tasks/CalendarPanel";
import LiveMeeting from "../components/tasks/LiveMeeting";
import { followThrough, FollowThroughBar, FollowThroughRing, VerdictStamp, formatMeetingDate } from "../components/tasks/FollowThrough";

const card = { background: "var(--card-bg)", border: "1px solid var(--card-border)" };
const primaryBtn = { background: "var(--accent-primary)", color: "var(--text-inverse)" };

/** One repeating meeting: verdict stamp, the reason, and each meeting in the series when opened. */
const SeriesCard = ({ series }) => {
    const { currentWorkspace } = useWorkspace();
    const [advice, setAdvice] = useState(null);
    const [thinking, setThinking] = useState(false);
    const [adviceError, setAdviceError] = useState("");

    const getAdvice = async () => {
        setThinking(true);
        setAdviceError("");
        try {
            const res = await getSeriesAdvice(currentWorkspace.id, series.name);
            setAdvice(res.data.data);
        } catch (err) {
            setAdviceError(err.response?.data?.message || "Could not get advice just now. Please try again.");
        } finally {
            setThinking(false);
        }
    };

    return (
    <details className="group rounded-xl" style={card}>
        <summary className="flex items-start gap-3 sm:gap-4 p-4 sm:p-5 cursor-pointer list-none [&::-webkit-details-marker]:hidden">
            <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold" style={{ color: "var(--text-primary)", overflowWrap: "anywhere" }}>{series.name}</p>
                <p className="text-xs mt-1 leading-relaxed" style={{ color: "var(--text-tertiary)" }}>{series.reason}</p>
            </div>
            <VerdictStamp verdict={series.verdict} />
            <ChevronRight className="w-4 h-4 mt-1 shrink-0 transition-transform group-open:rotate-90" style={{ color: "var(--text-muted)" }} />
        </summary>
        <ul style={{ borderTop: "1px solid var(--border-primary)" }}>
            {[...series.meetings].reverse().map((meeting, index) => (
                <li key={meeting.id} style={{ borderTop: index ? "1px solid var(--border-primary)" : "none" }}>
                    <Link to={`/dashboard/meetings/${meeting.id}`} className="flex flex-wrap sm:flex-nowrap items-center gap-x-4 gap-y-1.5 px-4 sm:px-5 py-3 hover:bg-[var(--bg-hover)] transition-colors">
                        <span className="flex-1 min-w-[10rem] text-xs" style={{ color: "var(--text-secondary)" }}>
                            <span className="font-semibold">{meeting.title}</span>
                            <span style={{ color: "var(--text-muted)" }}> · {formatMeetingDate(meeting.created_at)}{index === 0 ? " · latest, not scored yet" : ""}</span>
                        </span>
                        <FollowThroughBar score={{ total: meeting.total, done: meeting.done, open: meeting.total - meeting.done, percent: meeting.total ? Math.round((meeting.done / meeting.total) * 100) : 0 }} className="w-full sm:w-56 shrink-0" />
                    </Link>
                </li>
            ))}
        </ul>
        {(series.verdict === "fix" || series.verdict === "cancel") && (
            <div className="px-4 sm:px-5 py-4" style={{ borderTop: "1px solid var(--border-primary)" }}>
                {advice ? (
                    <div>
                        <p className="text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: "var(--text-tertiary)" }}>What to change</p>
                        <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>{advice.why}</p>
                        <ol className="mt-2 space-y-1.5">
                            {advice.changes.map((change, index) => (
                                <li key={index} className="flex gap-2 text-sm leading-relaxed" style={{ color: "var(--text-secondary)" }}>
                                    <span className="font-semibold shrink-0" style={{ color: "var(--text-primary)" }}>{index + 1}.</span><span>{change}</span>
                                </li>
                            ))}
                        </ol>
                        <p className="text-xs mt-2.5" style={{ color: "var(--text-muted)" }}>
                            {advice.method === "ai" ? "Written by AI from this meeting's numbers and open items." : "Worked out from this meeting's numbers."}
                        </p>
                    </div>
                ) : (
                    <button type="button" onClick={getAdvice} disabled={thinking} className="px-3 py-2 rounded-lg text-sm font-medium inline-flex items-center gap-1.5 disabled:opacity-50" style={{ border: "1px solid var(--border-primary)", color: "var(--text-secondary)" }}>
                        {thinking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} {thinking ? "Thinking…" : "What should we change?"}
                    </button>
                )}
                {adviceError && <p role="alert" className="text-xs mt-2" style={{ color: "var(--tone-red)" }}>{adviceError}</p>}
            </div>
        )}
    </details>
    );
};

/** A question box answered from this workspace's tasks and meeting notes. */
const AskBox = ({ workspaceId }) => {
    const [question, setQuestion] = useState("");
    const [asking, setAsking] = useState(false);
    const [reply, setReply] = useState(null);
    const [askError, setAskError] = useState("");

    useEffect(() => { setReply(null); setAskError(""); setQuestion(""); }, [workspaceId]);

    const submit = async (e) => {
        e.preventDefault();
        const text = question.trim();
        if (text.length < 3 || asking) return;
        setAsking(true);
        setAskError("");
        try {
            const res = await askWorkspace(workspaceId, text);
            setReply({ ...res.data.data, question: text });
        } catch (err) {
            setReply(null);
            setAskError(err.response?.data?.message || "Could not get an answer just now. Please try again.");
        } finally {
            setAsking(false);
        }
    };

    return (
        <section className="rounded-lg p-4 sm:p-5 mb-4" data-tab="Ask" style={card} aria-labelledby="ask-heading">
            <h4 id="ask-heading" className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Ask about your tasks and meetings</h4>
            <form onSubmit={submit} className="flex flex-wrap sm:flex-nowrap gap-2 mt-3">
                <label htmlFor="ask-question" className="sr-only">Your question</label>
                <input
                    id="ask-question"
                    type="text"
                    value={question}
                    onChange={(e) => setQuestion(e.target.value)}
                    maxLength={500}
                    placeholder="What is still open from last week's meetings?"
                    className="flex-1 min-w-0 w-full rounded-lg px-3 py-2 text-sm focus:outline-none"
                    style={{ background: "var(--input-bg)", border: "1px solid var(--input-border)", color: "var(--text-primary)" }}
                />
                <button type="submit" disabled={asking || question.trim().length < 3} className="px-4 py-2 rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 w-full sm:w-auto" style={primaryBtn}>
                    {asking ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} {asking ? "Reading…" : "Ask"}
                </button>
            </form>
            {askError && <p role="alert" className="text-sm mt-3" style={{ color: "var(--tone-red)" }}>{askError}</p>}
            {reply && (
                <div className="mt-3 pt-3" style={{ borderTop: "1px solid var(--border-primary)" }} aria-live="polite">
                    <p className="text-xs" style={{ color: "var(--text-muted)" }}>{reply.question}</p>
                    {reply.method === "ai" ? (
                        <>
                            <p className="text-sm leading-relaxed whitespace-pre-wrap mt-1.5" style={{ color: "var(--text-primary)", overflowWrap: "anywhere" }}>{reply.answer}</p>
                            <p className="text-xs mt-2" style={{ color: "var(--text-muted)" }}>Answered by AI from this workspace's tasks and notes. Check anything important.</p>
                        </>
                    ) : (
                        <p className="text-sm mt-1.5" style={{ color: "var(--text-secondary)" }}>{reply.message}</p>
                    )}
                </div>
            )}
        </section>
    );
};

// The three ways a meeting gets into MeetTask, behind one button
const WAYS = [
    { key: "notes", icon: FileText, title: "Paste notes", detail: "Type or paste what was said" },
    { key: "upload", icon: Mic, title: "Upload a recording", detail: "An audio or video file of the meeting" },
    { key: "live", icon: Radio, title: "Listen live", detail: "MeetTask writes it down while you talk" },
];

const AddMeeting = ({ onPick, align = "right" }) => {
    const [open, setOpen] = useState(false);
    const box = useRef(null);
    const button = useRef(null);

    useEffect(() => {
        if (!open) return undefined;
        const outside = (event) => { if (!box.current?.contains(event.target)) setOpen(false); };
        const escape = (event) => { if (event.key === "Escape") { setOpen(false); button.current?.focus(); } };
        document.addEventListener("mousedown", outside);
        document.addEventListener("keydown", escape);
        return () => { document.removeEventListener("mousedown", outside); document.removeEventListener("keydown", escape); };
    }, [open]);

    return (
        <div ref={box} className="relative inline-block text-left">
            <button ref={button} type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} className="px-3 sm:px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 hover:opacity-90" style={primaryBtn}>
                <Plus className="w-4 h-4" /> Add a meeting <ChevronDown className="w-4 h-4" />
            </button>
            {open && (
                <div role="menu" aria-label="How to add a meeting" className={`absolute z-30 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl p-1.5 shadow-lg ${align === "right" ? "right-0" : "left-1/2 -translate-x-1/2"}`} style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)" }}>
                    {WAYS.map((way, index) => (
                        <button key={way.key} type="button" role="menuitem" autoFocus={index === 0} onClick={() => { setOpen(false); onPick(way.key); }} className="w-full text-left px-3 py-2.5 rounded-lg flex items-start gap-3 hover:bg-[var(--bg-hover)] focus-visible:bg-[var(--bg-hover)] focus:outline-none">
                            <way.icon className="w-4 h-4 mt-0.5 shrink-0" style={{ color: "var(--text-secondary)" }} />
                            <span className="min-w-0">
                                <span className="block text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{way.title}</span>
                                <span className="block text-xs" style={{ color: "var(--text-tertiary)" }}>{way.detail}</span>
                            </span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

/** Every meeting whose notes became tasks, with how many of those tasks are done. */
const Meetings = () => {
    const { currentWorkspace, tasks, loading: workspaceLoading } = useWorkspace();
    const { openFromNotes } = useTaskActions();
    const [meetings, setMeetings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [seriesList, setSeriesList] = useState([]);
    const [liveOpen, setLiveOpen] = useState(false);
    const addMeeting = (way) => {
        if (way === "live") setLiveOpen(true);
        else if (way === "upload") openFromNotes({ title: "", series: "", upload: true });
        else openFromNotes();
    };
    // Verdicts are for owners, admins and managers
    const canSeeVerdicts = usePermission("deleteAnyTask");

    // The MeetTask Live browser extension hands a finished meeting's transcript to this page.
    // Saying "ready" lets it know someone is listening; it answers with the transcript, if it has one.
    useEffect(() => {
        if (!currentWorkspace) return undefined;   // nowhere to put the tasks yet
        const receive = (event) => {
            if (event.source !== window || event.origin !== window.location.origin) return;
            const data = event.data;
            if (data?.type !== "meettask:live" || typeof data.notes !== "string" || !data.notes.trim()) return;
            openFromNotes({ title: typeof data.title === "string" && data.title.trim() ? data.title.slice(0, 120) : "Live meeting", series: "", notes: data.notes });
        };
        window.addEventListener("message", receive);
        window.postMessage({ type: "meettask:ready" }, window.location.origin);
        return () => window.removeEventListener("message", receive);
    }, [openFromNotes, currentWorkspace]);

    // Tasks grouped by the meeting they came from
    const tasksByMeeting = useMemo(() => {
        const map = new Map();
        (tasks || []).forEach((task) => {
            if (!task.meeting?.id) return;
            if (!map.has(task.meeting.id)) map.set(task.meeting.id, []);
            map.get(task.meeting.id).push(task);
        });
        return map;
    }, [tasks]);

    // A new meeting shows up as a new id among the tasks, which is the cue to reload the list
    const meetingIds = [...tasksByMeeting.keys()].sort().join(",");

    useEffect(() => {
        if (!currentWorkspace) { setMeetings([]); setLoading(false); return; }
        let cancelled = false;
        setError("");
        getMeetings(currentWorkspace.id)
            .then((res) => !cancelled && setMeetings(res.data.data || []))
            .catch((err) => !cancelled && setError(err.response?.data?.message || "Could not load meetings."))
            .finally(() => !cancelled && setLoading(false));
        return () => { cancelled = true; };
    }, [currentWorkspace?.id, meetingIds]); // eslint-disable-line react-hooks/exhaustive-deps

    // Verdicts depend on which tasks are done, so reload them when that changes
    // ...and when a meeting's tasks are added or deleted, which changes the totals too
    const fromMeetings = (tasks || []).filter((t) => t.meeting?.id);
    const doneKey = `${fromMeetings.length}:${fromMeetings.filter((t) => t.status === "Completed").length}`;
    const seriesKey = meetings.map((m) => `${m.id}:${m.series || ""}`).join(",");

    useEffect(() => {
        if (!currentWorkspace || !canSeeVerdicts || !meetings.some((m) => m.series)) { setSeriesList([]); return; }
        let cancelled = false;
        getMeetingSeries(currentWorkspace.id)
            .then((res) => !cancelled && setSeriesList(res.data.data || []))
            .catch(() => !cancelled && setSeriesList([]));
        return () => { cancelled = true; };
    }, [currentWorkspace?.id, canSeeVerdicts, seriesKey, doneKey, meetingIds]); // eslint-disable-line react-hooks/exhaustive-deps

    const overall = followThrough(meetings.flatMap((m) => tasksByMeeting.get(m.id) || []));

    let content;
    if (loading || workspaceLoading) {
        content = (
            <div className="rounded-xl p-6 space-y-4" style={card} aria-busy="true" aria-label="Loading meetings">
                {[0, 1, 2].map((i) => <div key={i} className="h-4 rounded animate-pulse" style={{ background: "var(--bg-active)", width: `${70 - i * 15}%` }} />)}
            </div>
        );
    } else if (error) {
        content = <div role="alert" className="rounded-xl p-6 text-sm" style={{ ...card, color: "var(--tone-red)" }}>{error}</div>;
    } else if (!currentWorkspace || meetings.length === 0) {
        content = (
            <div className="rounded-xl p-10 sm:p-14 text-center" style={card}>
                <div className="w-14 h-14 rounded-full mx-auto mb-4 flex items-center justify-center" style={{ background: "var(--bg-hover)" }}>
                    <FileText className="w-6 h-6" style={{ color: "var(--text-tertiary)" }} />
                </div>
                <p className="font-semibold mb-1" style={{ color: "var(--text-primary)" }}>No meetings yet</p>
                <p className="text-sm mb-5 max-w-sm mx-auto" style={{ color: "var(--text-tertiary)" }}>
                    Paste notes, upload a recording or listen live. MeetTask turns the meeting into tasks, then keeps track of whether they get done.
                </p>
                <AddMeeting onPick={addMeeting} align="center" />
            </div>
        );
    } else {
        content = (
            <>
                <div className="rounded-lg p-4 sm:p-5 mb-4" data-tab="Score" style={card}>
                    <div className="flex items-center gap-4">
                        <FollowThroughRing score={overall} />
                        <div className="min-w-0">
                            <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>How much got done across {meetings.length} meeting{meetings.length === 1 ? "" : "s"}</p>
                            <p className="text-lg font-semibold mt-0.5" style={{ color: "var(--text-primary)" }}>
                                {overall.total ? `${overall.done} of ${overall.total} tasks done` : "No tasks linked yet"}
                            </p>
                            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                                {overall.open} still open
                            </p>
                        </div>
                    </div>
                </div>

                {seriesList.length > 0 && (
                    <section className="mb-6" aria-labelledby="series-heading">
                        <h4 id="series-heading" className="text-sm font-semibold" style={{ color: "var(--text-secondary)" }}>Repeating meetings</h4>
                        <p className="text-xs mt-0.5 mb-3" style={{ color: "var(--text-muted)" }}>
                            Keep, fix or cancel, based on how much of each meeting's work gets finished. Only owners, admins and managers see this.
                        </p>
                        <div className="space-y-3">
                            {seriesList.map((series) => <SeriesCard key={series.name} series={series} />)}
                        </div>
                    </section>
                )}

                {seriesList.length > 0 && <h4 className="text-sm font-semibold mb-3" style={{ color: "var(--text-secondary)" }}>All meetings</h4>}
                <ul className="rounded-xl overflow-hidden" style={card}>
                    {meetings.map((meeting, index) => {
                        const score = followThrough(tasksByMeeting.get(meeting.id) || []);
                        return (
                            <li key={meeting.id} style={{ borderTop: index ? "1px solid var(--border-primary)" : "none" }}>
                                <Link to={`/dashboard/meetings/${meeting.id}`} className="flex items-center gap-4 px-4 sm:px-5 py-4 hover:bg-[var(--bg-hover)] transition-colors">
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-semibold truncate" style={{ color: "var(--text-primary)" }}>{meeting.title}</p>
                                        <p className="text-xs mt-0.5 truncate" style={{ color: "var(--text-tertiary)" }}>
                                            {formatMeetingDate(meeting.created_at)}{meeting.series ? ` · ${meeting.series}` : ""}{meeting.createdBy ? ` · added by ${meeting.createdBy.name}` : ""}
                                        </p>
                                        <FollowThroughBar score={score} className="mt-2.5 sm:hidden" />
                                    </div>
                                    <FollowThroughBar score={score} className="max-sm:hidden flex w-56 shrink-0" />
                                    <ChevronRight className="w-4 h-4 shrink-0" style={{ color: "var(--text-muted)" }} />
                                </Link>
                            </li>
                        );
                    })}
                </ul>
            </>
        );
    }

    return (
        <div className="max-w-5xl mx-auto p-4 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-5">
                <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-bold truncate" style={{ color: "var(--text-primary)" }}>Meetings</h1>
                    <p className="text-xs sm:text-sm mt-0.5" style={{ color: "var(--text-tertiary)" }}>What each meeting led to, and how much of it got done</p>
                </div>
                {currentWorkspace && (
                    <div className="shrink-0">
                        <AddMeeting onPick={addMeeting} />
                    </div>
                )}
            </div>
            <LiveMeeting
                isOpen={liveOpen}
                onClose={() => setLiveOpen(false)}
                onDone={({ title, notes }) => { setLiveOpen(false); openFromNotes({ title, series: "", notes }); }}
            />
            {currentWorkspace && !loading && !error && meetings.length > 0 && <AskBox workspaceId={currentWorkspace.id} />}
            {currentWorkspace && !loading && !error && (
                <CalendarPanel meetings={meetings} onAddNotes={(event) => openFromNotes({ title: event.title, series: event.recurring ? event.title : "" })} />
            )}
            {content}
        </div>
    );
};

export default Meetings;
