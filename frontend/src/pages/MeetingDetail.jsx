import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Trash2 } from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext";
import { useAuth } from "../context/AuthContext";
import { useTaskActions } from "../context/TaskActionsContext";
import usePermission from "../hooks/usePermission";
import { useFeedback } from "../components/common/Feedback";
import { getMeeting, deleteMeeting } from "../api/meetingApi";
import { StatusMenu, TaskMenu, TaskTitle, PersonChip, DueTag } from "../components/tasks/TaskBoard";
import { followThrough, FollowThroughRing, formatMeetingDate } from "../components/tasks/FollowThrough";
import { getStatus } from "../components/tasks/taskMeta";

const card = { background: "var(--card-bg)", border: "1px solid var(--card-border)" };

/** One meeting: its follow-through score, the tasks it created and the original notes. */
const MeetingDetail = () => {
    const { meetingId } = useParams();
    const navigate = useNavigate();
    const { currentWorkspace, tasks, refreshTasks, loading: workspaceLoading } = useWorkspace();
    const { user } = useAuth();
    const { canChangeStatus } = useTaskActions();
    const canManage = usePermission("deleteAnyTask");
    const { toast, confirm } = useFeedback();

    const [meeting, setMeeting] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [deleting, setDeleting] = useState(false);

    useEffect(() => {
        if (workspaceLoading) return;
        if (!currentWorkspace) { setLoading(false); setError("Pick a workspace to see its meetings."); return; }
        let cancelled = false;
        setLoading(true);
        setError("");
        getMeeting(currentWorkspace.id, meetingId)
            .then((res) => !cancelled && setMeeting(res.data.data))
            .catch((err) => {
                if (cancelled) return;
                setMeeting(null);
                setError(err.response?.status === 404
                    ? "This meeting is not in the current workspace. It may have been deleted, or it belongs to another workspace."
                    : err.response?.data?.message || "Could not load this meeting.");
            })
            .finally(() => !cancelled && setLoading(false));
        return () => { cancelled = true; };
    }, [currentWorkspace?.id, meetingId, workspaceLoading]); // eslint-disable-line react-hooks/exhaustive-deps

    const meetingTasks = (tasks || []).filter((t) => t.meeting?.id === meetingId);
    // Open work first, finished work at the bottom
    const ordered = [...meetingTasks].sort((a, b) =>
        (getStatus(a.status).value === "Completed") - (getStatus(b.status).value === "Completed"));
    const score = followThrough(meetingTasks);

    // Who still has open items from this meeting, most first
    const openByPerson = [...meetingTasks
        .filter((t) => getStatus(t.status).value !== "Completed")
        .reduce((map, t) => {
            const key = t.assignedTo?.id || "none";
            const entry = map.get(key) || { key, person: t.assignedTo || null, count: 0 };
            entry.count += 1;
            return map.set(key, entry);
        }, new Map())
        .values()].sort((a, b) => (a.person ? 0 : 1) - (b.person ? 0 : 1) || b.count - a.count);

    const canDelete = meeting && (canManage || String(meeting.createdBy?.id || "") === String(user?.id || ""));

    const handleDelete = async () => {
        const ok = await confirm({
            title: "Delete this meeting?",
            message: `"${meeting.title}" and its notes will be removed. Its ${meetingTasks.length} task${meetingTasks.length === 1 ? "" : "s"} stay in the workspace.`,
            confirmLabel: "Delete",
            danger: true,
        });
        if (!ok) return;
        setDeleting(true);
        try {
            await deleteMeeting(currentWorkspace.id, meetingId);
            await refreshTasks();
            toast("Meeting deleted. Its tasks were kept.");
            navigate("/dashboard/meetings");
        } catch (err) {
            toast(err.response?.data?.message || "Could not delete the meeting.", "error");
            setDeleting(false);
        }
    };

    const back = (
        <Link to="/dashboard/meetings" className="inline-flex items-center gap-1.5 text-sm mb-4 hover:underline" style={{ color: "var(--text-tertiary)" }}>
            <ArrowLeft className="w-4 h-4" /> All meetings
        </Link>
    );

    if (loading || workspaceLoading) {
        return (
            <div className="max-w-5xl mx-auto p-4 sm:p-6">
                {back}
                <div className="rounded-xl p-6 space-y-4" style={card} aria-busy="true" aria-label="Loading meeting">
                    {[0, 1, 2].map((i) => <div key={i} className="h-4 rounded animate-pulse" style={{ background: "var(--bg-active)", width: `${60 - i * 12}%` }} />)}
                </div>
            </div>
        );
    }

    if (error || !meeting) {
        return (
            <div className="max-w-5xl mx-auto p-4 sm:p-6">
                {back}
                <div role="alert" className="rounded-xl p-6 text-sm" style={{ ...card, color: "var(--text-secondary)" }}>{error || "Meeting not found."}</div>
            </div>
        );
    }

    return (
        <div className="max-w-5xl mx-auto p-4 sm:p-6">
            {back}

            <div className="flex items-start justify-between gap-3 mb-5">
                <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-bold" style={{ color: "var(--text-primary)", overflowWrap: "anywhere" }}>{meeting.title}</h1>
                    <p className="text-xs sm:text-sm mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                        {formatMeetingDate(meeting.created_at)}{meeting.createdBy ? ` · added by ${meeting.createdBy.name}` : ""}
                    </p>
                </div>
                {canDelete && (
                    <button onClick={handleDelete} disabled={deleting} aria-label="Delete meeting" className="px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 shrink-0 disabled:opacity-50" style={{ border: "1px solid var(--border-primary)", color: "var(--text-secondary)" }}>
                        <Trash2 className="w-4 h-4" /> <span className="hidden sm:inline">{deleting ? "Deleting…" : "Delete"}</span>
                    </button>
                )}
            </div>

            <div className="rounded-lg p-4 sm:p-5 mb-4" style={card}>
                <div className="flex items-center gap-4">
                    <FollowThroughRing score={score} />
                    <div className="min-w-0">
                        <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>Follow-through</p>
                        <p className="text-lg font-semibold mt-0.5" style={{ color: "var(--text-primary)" }}>
                            {score.total === 0 ? "No tasks linked" : `${score.done} of ${score.total} done`}
                        </p>
                        <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                            {score.total === 0
                                ? "No tasks are linked to this meeting"
                                : score.open === 0
                                    ? "Everything from this meeting is done"
                                    : `${score.open} action item${score.open === 1 ? "" : "s"} still open`}
                        </p>
                    </div>
                </div>
                {openByPerson.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-4 pt-4" style={{ borderTop: "1px solid var(--border-primary)" }}>
                        <span className="text-xs" style={{ color: "var(--text-tertiary)" }}>Still open with</span>
                        {openByPerson.map(({ key, person, count }) => (
                            <span key={key} className="flex items-center gap-1.5 min-w-0">
                                <PersonChip person={person} />
                                <span className="text-xs font-semibold px-1.5 py-0.5 rounded-md" style={{ background: "var(--bg-hover)", color: "var(--text-secondary)" }}>{count}</span>
                            </span>
                        ))}
                    </div>
                )}
            </div>

            <h2 className="text-sm font-semibold mb-2" style={{ color: "var(--text-secondary)" }}>Action items</h2>
            {ordered.length === 0 ? (
                <div className="rounded-xl p-6 text-sm mb-4" style={{ ...card, color: "var(--text-tertiary)" }}>
                    The tasks from this meeting were deleted or moved off it.
                </div>
            ) : (
                <ul className="rounded-xl mb-4" style={card}>
                    {ordered.map((task, index) => (
                        <li key={task.id} className="flex flex-wrap sm:flex-nowrap items-center gap-x-4 gap-y-2 px-4 py-3" style={{ borderTop: index ? "1px solid var(--border-primary)" : "none" }}>
                            <div className="flex-1 min-w-[180px]"><TaskTitle task={task} showMeeting={false} /></div>
                            <div className="w-32 min-w-0"><PersonChip person={task.assignedTo} /></div>
                            <div className="w-24"><DueTag task={task} /></div>
                            <div className="w-28"><StatusMenu task={task} editable={canChangeStatus(task)} /></div>
                            <TaskMenu task={task} />
                        </li>
                    ))}
                </ul>
            )}

            {meeting.notes && (
                <details className="rounded-xl" style={card}>
                    <summary className="px-4 py-3 text-sm font-semibold cursor-pointer" style={{ color: "var(--text-secondary)" }}>Original notes</summary>
                    <pre className="px-4 pb-4 text-sm whitespace-pre-wrap" style={{ color: "var(--text-tertiary)", fontFamily: "inherit", overflowWrap: "anywhere" }}>{meeting.notes}</pre>
                </details>
            )}
        </div>
    );
};

export default MeetingDetail;
