import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { FileText, Sparkles, ChevronRight } from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext";
import { useTaskActions } from "../context/TaskActionsContext";
import { getMeetings } from "../api/meetingApi";
import { followThrough, FollowThroughBar, FollowThroughRing, formatMeetingDate } from "../components/tasks/FollowThrough";

const card = { background: "var(--card-bg)", border: "1px solid var(--card-border)" };
const primaryBtn = { background: "var(--accent-primary)", color: "var(--text-inverse)" };

/** Every meeting whose notes became tasks, with how many of those tasks are done. */
const Meetings = () => {
    const { currentWorkspace, tasks, loading: workspaceLoading } = useWorkspace();
    const { openFromNotes } = useTaskActions();
    const [meetings, setMeetings] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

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
                    Paste the notes from a meeting and MeetTask turns them into tasks, then keeps track of whether they get done.
                </p>
                <button onClick={openFromNotes} className="px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-2" style={primaryBtn}>
                    <Sparkles className="w-4 h-4" /> Add meeting notes
                </button>
            </div>
        );
    } else {
        content = (
            <>
                <div className="rounded-lg p-4 sm:p-5 mb-4" style={card}>
                    <div className="flex items-center gap-4">
                        <FollowThroughRing score={overall} />
                        <div className="min-w-0">
                            <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>Follow-through across {meetings.length} meeting{meetings.length === 1 ? "" : "s"}</p>
                            <p className="text-lg font-semibold mt-0.5" style={{ color: "var(--text-primary)" }}>
                                {overall.total ? `${overall.done} of ${overall.total} action items done` : "No tasks linked yet"}
                            </p>
                            <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                                {overall.open} still open
                            </p>
                        </div>
                    </div>
                </div>

                <ul className="rounded-xl overflow-hidden" style={card}>
                    {meetings.map((meeting, index) => {
                        const score = followThrough(tasksByMeeting.get(meeting.id) || []);
                        return (
                            <li key={meeting.id} style={{ borderTop: index ? "1px solid var(--border-primary)" : "none" }}>
                                <Link to={`/dashboard/meetings/${meeting.id}`} className="flex items-center gap-4 px-4 sm:px-5 py-4 hover:bg-[var(--bg-hover)] transition-colors">
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-semibold truncate" style={{ color: "var(--text-primary)" }}>{meeting.title}</p>
                                        <p className="text-xs mt-0.5 truncate" style={{ color: "var(--text-tertiary)" }}>
                                            {formatMeetingDate(meeting.created_at)}{meeting.createdBy ? ` · added by ${meeting.createdBy.name}` : ""}
                                        </p>
                                        <FollowThroughBar score={score} className="mt-2.5 sm:hidden" />
                                    </div>
                                    <FollowThroughBar score={score} className="hidden sm:flex w-56 shrink-0" />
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
                {currentWorkspace && meetings.length > 0 && (
                    <button onClick={openFromNotes} className="px-3 sm:px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5 shrink-0 hover:opacity-90" style={primaryBtn}>
                        <Sparkles className="w-4 h-4" /> <span className="hidden sm:inline">Add meeting notes</span><span className="sm:hidden">Add</span>
                    </button>
                )}
            </div>
            {content}
        </div>
    );
};

export default Meetings;
