import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Trash2, Repeat, Sparkles, Copy, Check, Loader2, X, Plus } from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext";
import { useAuth } from "../context/AuthContext";
import { useTaskActions } from "../context/TaskActionsContext";
import usePermission from "../hooks/usePermission";
import { useFeedback } from "../components/common/Feedback";
import { getMeeting, getMeetings, deleteMeeting, deleteMeetingNotes, updateMeetingSeries, draftFollowUp, describeMeeting, emailRecap, TRANSLATE_TO } from "../api/meetingApi";
import { StatusMenu, TaskMenu, TaskTitle, PersonChip, DueTag } from "../components/tasks/TaskBoard";
import { followThrough, FollowThroughRing, formatMeetingDate } from "../components/tasks/FollowThrough";
import { getStatus } from "../components/tasks/taskMeta";
import AddMeeting from "../components/tasks/AddMeeting";
import LiveMeeting from "../components/tasks/LiveMeeting";

const card = { background: "var(--card-bg)", border: "1px solid var(--card-border)" };

/** One meeting: its follow-through score, the tasks it created and the original notes. */
const MeetingDetail = () => {
    const { meetingId } = useParams();
    const navigate = useNavigate();
    const location = useLocation();
    const { currentWorkspace, workspaces, setCurrentWorkspace, tasks, refreshTasks, loading: workspaceLoading } = useWorkspace();
    // An emailed link says which workspace the meeting is in, for people who last used another one
    const [searchParams] = useSearchParams();
    const linkedWorkspace = workspaces.find((w) => w.id === searchParams.get("ws")) || null;
    // The link's workspace is opened once. After that the switcher is the person's own choice again.
    const linkDone = useRef(false);
    if (linkedWorkspace && linkedWorkspace.id === currentWorkspace?.id) linkDone.current = true;
    const mustSwitch = !!linkedWorkspace && linkedWorkspace.id !== currentWorkspace?.id && !linkDone.current;
    useEffect(() => {
        if (!workspaceLoading && mustSwitch) setCurrentWorkspace(linkedWorkspace);
    }, [workspaceLoading, mustSwitch]); // eslint-disable-line react-hooks/exhaustive-deps
    const { user } = useAuth();
    const { canChangeStatus, openFromNotes, openCreate } = useTaskActions();
    // Another meeting can be added from here, the same three ways as on the Meetings list
    const [liveOpen, setLiveOpen] = useState(false);
    const addMeeting = (way) => {
        if (way === "live") setLiveOpen(true);
        else if (way === "upload") openFromNotes({ title: "", series: "", upload: true });
        else openFromNotes();
    };
    const canManage = usePermission("deleteAnyTask");
    const { toast, confirm } = useFeedback();

    const [meeting, setMeeting] = useState(null);
    const [again, setAgain] = useState(0);
    // Switching workspace while a meeting is open: this meeting is not in the new one, so go to its Meetings list
    const homeWorkspace = useRef(null);
    useEffect(() => { if (meeting && !homeWorkspace.current) homeWorkspace.current = currentWorkspace?.id || null; }, [meeting]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        if (homeWorkspace.current && currentWorkspace && currentWorkspace.id !== homeWorkspace.current) navigate("/dashboard/meetings", { replace: true });
    }, [currentWorkspace?.id]); // eslint-disable-line react-hooks/exhaustive-deps
    const [tab, setTab] = useState("tasks");
    const [loading, setLoading] = useState(true);
    const [missing, setMissing] = useState(false);
    const [error, setError] = useState("");
    const [deleting, setDeleting] = useState(false);
    const [deletingNotes, setDeletingNotes] = useState(false);
    const [allMeetings, setAllMeetings] = useState([]);
    const [editingSeries, setEditingSeries] = useState(false);
    const [seriesDraft, setSeriesDraft] = useState("");
    const [savingSeries, setSavingSeries] = useState(false);
    const [followUp, setFollowUp] = useState(null);
    const [drafting, setDrafting] = useState(false);
    const [copied, setCopied] = useState(false);
    // Set when the tasks were saved a moment ago: the natural next step is telling everyone
    const [offerRecap, setOfferRecap] = useState(() => Boolean(location.state?.offerRecap));

    const [describing, setDescribing] = useState(false);
    const [emailing, setEmailing] = useState(false);
    const [reportLanguage, setReportLanguage] = useState("english");

    const handleDescribe = async () => {
        setDescribing(true);
        try {
            const res = await describeMeeting(currentWorkspace.id, meetingId, reportLanguage);
            setMeeting((current) => (current ? { ...current, report: res.data.data } : current));
        } catch (err) {
            toast(err.response?.data?.message || (err.code === "ECONNABORTED" ? "Writing the report took too long. Please try again." : "Could not write the report. Please try again."), "error");
        } finally {
            setDescribing(false);
        }
    };

    const handleFollowUp = async () => {
        setDrafting(true);
        try {
            const res = await draftFollowUp(currentWorkspace.id, meetingId);
            setFollowUp(res.data.data);
            setCopied(false);
        } catch (err) {
            toast(err.response?.data?.message || "Could not draft the follow-up. Please try again.", "error");
        } finally {
            setDrafting(false);
        }
    };

    const copyFollowUp = async () => {
        try {
            await navigator.clipboard.writeText(followUp.message);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            toast("Could not copy. Select the text and copy it yourself.", "error");
        }
    };

    useEffect(() => {
        if (workspaceLoading || mustSwitch) return;
        if (!currentWorkspace) { setLoading(false); setError("Pick a workspace to see its meetings."); return; }
        let cancelled = false;
        setLoading(true);
        setError("");
        getMeeting(currentWorkspace.id, meetingId)
            .then((res) => !cancelled && setMeeting(res.data.data))
            .catch((err) => {
                if (cancelled) return;
                setMeeting(null);
                setMissing(err.response?.status === 404);
                setError(err.response?.status === 404
                    ? "This meeting is not in the current workspace. It may have been deleted, or it belongs to another workspace."
                    : err.response?.data?.message || "Could not load this meeting.");
            })
            .finally(() => !cancelled && setLoading(false));
        return () => { cancelled = true; };
    }, [currentWorkspace?.id, meetingId, workspaceLoading, mustSwitch, again]); // eslint-disable-line react-hooks/exhaustive-deps

    // The other meetings, to know how many later ones this meeting's open items have survived
    useEffect(() => {
        if (!currentWorkspace) return undefined;
        let cancelled = false;
        getMeetings(currentWorkspace.id)
            .then((res) => !cancelled && setAllMeetings(res.data.data || []))
            .catch(() => { /* the carry-over note is optional */ });
        return () => { cancelled = true; };
    }, [currentWorkspace?.id, meetingId, meeting?.series]); // eslint-disable-line react-hooks/exhaustive-deps

    const seriesKey = (meeting?.series || "").toLowerCase();
    const laterMeetings = seriesKey
        ? allMeetings.filter((m) => m.id !== meetingId && (m.series || "").toLowerCase() === seriesKey && new Date(m.created_at) > new Date(meeting.created_at)).length
        : 0;
    const seriesNames = [...new Map(allMeetings.filter((m) => m.series).map((m) => [m.series.toLowerCase(), m.series])).values()];

    const saveSeries = async () => {
        setSavingSeries(true);
        try {
            const res = await updateMeetingSeries(currentWorkspace.id, meetingId, seriesDraft.trim());
            setMeeting(res.data.data);
            setEditingSeries(false);
            toast(res.data.data.series ? `Added to "${res.data.data.series}".` : "Removed from the repeating meeting.");
        } catch (err) {
            toast(err.response?.data?.message || "Could not save the repeating meeting.", "error");
        } finally {
            setSavingSeries(false);
        }
    };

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

    // Other people who still own open tasks from this meeting
    const recapPeople = openByPerson.filter((entry) => entry.person && String(entry.person.id) !== String(user?.id || "")).length;

    const handleEmailRecap = async () => {
        const ok = await confirm({
            title: "Email everyone their tasks?",
            message: `${recapPeople} ${recapPeople === 1 ? "person gets" : "people each get"} an email listing the open tasks they own from this meeting.`,
            confirmLabel: "Send emails",
        });
        if (!ok) return;
        setEmailing(true);
        try {
            const { sent, failed } = (await emailRecap(currentWorkspace.id, meetingId)).data.data;
            toast(`Emailed ${sent} ${sent === 1 ? "person" : "people"}${failed ? `; ${failed} could not be sent` : ""}.`, failed ? "error" : "success");
        } catch (err) {
            toast(err.response?.data?.message || "Could not send the emails. Please try again.", "error");
        } finally {
            setEmailing(false);
        }
    };

    const handleDeleteNotes = async () => {
        const ok = await confirm({
            title: "Delete these notes?",
            message: "The notes text will be removed for good. The meeting, its summary, its report and its tasks stay.",
            confirmLabel: "Delete notes",
            danger: true,
        });
        if (!ok) return;
        setDeletingNotes(true);
        try {
            await deleteMeetingNotes(currentWorkspace.id, meetingId);
            setMeeting((prev) => (prev ? { ...prev, notes: "" } : prev));
            toast("Notes deleted.");
        } catch (err) {
            toast(err.response?.data?.message || "Could not delete the notes.", "error");
        } finally {
            setDeletingNotes(false);
        }
    };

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
                <div role="alert" className="rounded-xl p-6 text-sm flex flex-wrap items-center justify-between gap-3" style={{ ...card, color: "var(--text-secondary)" }}>
                    <span>{error || "Meeting not found."}</span>
                    {/* A meeting that is not there will not appear by asking again; a failed load might */}
                    {!missing && currentWorkspace && (
                        <button type="button" onClick={() => setAgain((n) => n + 1)} className="px-3 py-1.5 rounded-lg text-xs font-semibold" style={{ border: "1px solid var(--border-primary)", color: "var(--text-secondary)" }}>Try again</button>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-5xl mx-auto p-4 sm:p-6">
            <div className="flex items-start justify-between gap-3">
                {back}
                <AddMeeting onPick={addMeeting} />
            </div>

            <div className="flex items-start justify-between gap-3 mb-5">
                <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-bold" style={{ color: "var(--text-primary)", overflowWrap: "anywhere" }}>{meeting.title}</h1>
                    <p className="text-xs sm:text-sm mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                        {formatMeetingDate(meeting.created_at)}{meeting.createdBy ? ` · added by ${meeting.createdBy.name}` : ""}
                    </p>
                    {editingSeries ? (
                        <form className="flex flex-wrap items-center gap-2 mt-2" onSubmit={(e) => { e.preventDefault(); saveSeries(); }}>
                            <label htmlFor="series-name" className="sr-only">Repeating meeting name</label>
                            <input
                                id="series-name"
                                type="text"
                                list="series-names"
                                value={seriesDraft}
                                onChange={(e) => setSeriesDraft(e.target.value)}
                                maxLength={120}
                                autoFocus
                                placeholder='For example "Weekly sync"'
                                className="flex-1 min-w-[12rem] max-w-xs px-3 py-1.5 text-sm rounded-lg focus:outline-none"
                                style={{ background: "var(--input-bg)", border: "1px solid var(--input-border)", color: "var(--text-primary)" }}
                            />
                            <datalist id="series-names">{seriesNames.map((name) => <option key={name} value={name} />)}</datalist>
                            <button type="submit" disabled={savingSeries} className="px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50" style={{ background: "var(--accent-primary)", color: "var(--text-inverse)" }}>
                                {savingSeries ? "Saving…" : "Save"}
                            </button>
                            <button type="button" onClick={() => setEditingSeries(false)} disabled={savingSeries} className="px-2 py-1.5 text-xs" style={{ color: "var(--text-tertiary)" }}>Cancel</button>
                        </form>
                    ) : (meeting.series || canDelete) && (
                        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs mt-1.5" style={{ color: "var(--text-tertiary)" }}>
                            <Repeat className="w-3.5 h-3.5 shrink-0" />
                            {meeting.series ? <span>Part of <span className="font-semibold" style={{ color: "var(--text-secondary)" }}>{meeting.series}</span></span> : <span>Not a repeating meeting</span>}
                            {canDelete && (
                                <button type="button" onClick={() => { setSeriesDraft(meeting.series || ""); setEditingSeries(true); }} className="no-touch-min underline underline-offset-2" style={{ color: "var(--text-secondary)" }}>
                                    {meeting.series ? "Change" : "Add to a repeating meeting"}
                                </button>
                            )}
                        </p>
                    )}
                </div>
                <button onClick={() => { setTab("share"); handleFollowUp(); }} disabled={drafting} aria-label="Draft a follow-up message" className="px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 shrink-0 disabled:opacity-50" style={{ border: "1px solid var(--border-primary)", color: "var(--text-secondary)" }}>
                    {drafting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} <span className="max-sm:hidden inline">{drafting ? "Writing…" : "Message"}</span>
                </button>
                {canDelete && (
                    <button onClick={handleDelete} disabled={deleting} aria-label="Delete meeting" className="px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 shrink-0 disabled:opacity-50" style={{ border: "1px solid var(--border-primary)", color: "var(--text-secondary)" }}>
                        <Trash2 className="w-4 h-4" /> <span className="max-sm:hidden inline">{deleting ? "Deleting…" : "Delete"}</span>
                    </button>
                )}
            </div>

            {offerRecap && !followUp && (
                <div className="rounded-lg p-4 sm:p-5 mb-4 flex flex-wrap items-center gap-3" role="status" style={card}>
                    <div className="min-w-0 flex-1 basis-56">
                        <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Tasks saved. Tell everyone what they own?</p>
                        <p className="text-xs mt-0.5" style={{ color: "var(--text-tertiary)" }}>Get a ready message listing each person's tasks and due dates. You copy and send it yourself.</p>
                    </div>
                    <button type="button" onClick={() => { setTab("share"); handleFollowUp(); }} disabled={drafting} className="px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5 shrink-0 disabled:opacity-50" style={{ background: "var(--accent-primary)", color: "var(--text-inverse)" }}>
                        {drafting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} {drafting ? "Writing…" : "Draft the recap"}
                    </button>
                    <button type="button" onClick={() => setOfferRecap(false)} aria-label="Dismiss" className="no-touch-min p-1 rounded" style={{ color: "var(--text-tertiary)" }}>
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

            <div role="tablist" aria-label="Parts of this meeting" className="mb-4">
                {[["tasks", `Tasks (${score.total})`], ["summary", "Summary"], ["report", "Full report"], ["share", "Share"]].map(([key, label]) => (
                    <button key={key} type="button" role="tab" id={`meeting-tab-${key}`} aria-selected={tab === key} aria-controls={`meeting-panel-${key}`} onClick={() => setTab(key)} className="whitespace-nowrap text-sm font-semibold">
                        {label}
                    </button>
                ))}
            </div>

            {tab === "tasks" && (
            <div role="tabpanel" id="meeting-panel-tasks" aria-labelledby="meeting-tab-tasks">
            <div className="rounded-lg p-4 sm:p-5 mb-4" data-tab="Score" style={card}>
                <div className="flex items-center gap-4">
                    <FollowThroughRing score={score} />
                    <div className="min-w-0">
                        <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>How much got done</p>
                        <p className="text-lg font-semibold mt-0.5" style={{ color: "var(--text-primary)" }}>
                            {score.total === 0 ? "No tasks linked" : `${score.done} of ${score.total} done`}
                        </p>
                        <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                            {score.total === 0
                                ? "No tasks are linked to this meeting"
                                : score.open === 0
                                    ? "Everything from this meeting is done"
                                    : `${score.open} task${score.open === 1 ? "" : "s"} still open`}
                        </p>
                        {laterMeetings > 0 && score.open > 0 && (
                            <p className="text-xs font-semibold mt-1" style={{ color: "var(--tone-amber)" }}>
                                Still open after {laterMeetings} later "{meeting.series}" meeting{laterMeetings === 1 ? "" : "s"}
                            </p>
                        )}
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

            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <h2 className="text-sm font-semibold" style={{ color: "var(--text-secondary)" }}>Tasks from this meeting</h2>
                <div className="flex flex-wrap items-center gap-2">
                    {meeting.notes && (
                        <button type="button" onClick={() => openFromNotes({ title: meeting.title, series: meeting.series || "", notes: meeting.notes, meetingId: meeting.id })} className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5" style={{ border: "1px solid var(--border-primary)", color: "var(--text-secondary)" }}>
                            <Sparkles className="w-3.5 h-3.5" /> Find tasks in the notes again
                        </button>
                    )}
                    <button type="button" onClick={() => openCreate({ meetingId: meeting.id, meetingTitle: meeting.title })} className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5" style={{ border: "1px solid var(--border-primary)", color: "var(--text-secondary)" }}>
                        <Plus className="w-3.5 h-3.5" /> Add a task
                    </button>
                </div>
            </div>
            {ordered.length === 0 ? (
                <div className="rounded-xl p-6 text-sm mb-4" style={{ ...card, color: "var(--text-tertiary)" }}>
                    This meeting has no tasks. Add one yourself{meeting.notes ? ", or look in the notes again" : ""}.
                </div>
            ) : (
                <ul className="rounded-xl mb-4" style={card}>
                    {ordered.map((task, index) => (
                        <li key={task.id} className="flex flex-wrap sm:flex-nowrap items-center gap-x-4 gap-y-2 px-4 py-3" style={{ borderTop: index ? "1px solid var(--border-primary)" : "none" }}>
                            <div className="flex-1 min-w-[180px]">
                                <TaskTitle task={task} showMeeting={false} />
                                {laterMeetings > 0 && getStatus(task.status).value !== "Completed" && (
                                    <span className="inline-block text-[11px] font-semibold mt-1 px-1.5 py-0.5 rounded" style={{ color: "var(--tone-amber)", border: "1px solid var(--tone-amber)" }}>
                                        Carried over {laterMeetings} meeting{laterMeetings === 1 ? "" : "s"}
                                    </span>
                                )}
                            </div>
                            <div className="w-32 min-w-0"><PersonChip person={task.assignedTo} /></div>
                            <div className="w-24"><DueTag task={task} /></div>
                            <div className="w-28"><StatusMenu task={task} editable={canChangeStatus(task)} /></div>
                            <TaskMenu task={task} />
                        </li>
                    ))}
                </ul>
            )}

            </div>
            )}

            {tab === "summary" && (
            <div role="tabpanel" id="meeting-panel-summary" aria-labelledby="meeting-tab-summary">
            {(meeting.summary || meeting.decisions?.length > 0) && (
                <div className="rounded-lg p-4 sm:p-5 mb-4 space-y-4" data-tab="Summary" style={card}>
                    {meeting.summary && (
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: "var(--text-tertiary)" }}>Summary</p>
                            <p className="text-sm leading-relaxed" style={{ color: "var(--text-secondary)", overflowWrap: "anywhere" }}>{meeting.summary}</p>
                        </div>
                    )}
                    {meeting.decisions?.length > 0 && (
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: "var(--text-tertiary)" }}>Decisions</p>
                            <ul className="space-y-1">
                                {meeting.decisions.map((decision, index) => (
                                    <li key={index} className="flex gap-2 text-sm leading-relaxed" style={{ color: "var(--text-secondary)", overflowWrap: "anywhere" }}>
                                        <span aria-hidden="true" style={{ color: "var(--text-muted)" }}>•</span><span>{decision}</span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </div>
            )}

            {!meeting.summary && !(meeting.decisions?.length > 0) && (
                <div className="rounded-xl p-6 text-sm mb-4" style={{ ...card, color: "var(--text-tertiary)" }}>No summary was saved for this meeting.</div>
            )}
            {meeting.notes && (
                <details className="rounded-xl clipped" data-tab="Notes" style={card}>
                    <summary className="px-4 py-3 text-sm font-semibold cursor-pointer" style={{ color: "var(--text-secondary)" }}>Original notes</summary>
                    <pre className="px-4 pb-4 text-sm whitespace-pre-wrap" style={{ color: "var(--text-tertiary)", fontFamily: "inherit", overflowWrap: "anywhere" }}>{meeting.notes}</pre>
                    {canDelete && (
                        <div className="px-4 pb-4">
                            <button type="button" onClick={handleDeleteNotes} disabled={deletingNotes} className="px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 disabled:opacity-50" style={{ border: "1px solid var(--border-primary)", color: "var(--text-secondary)" }}>
                                <Trash2 className="w-4 h-4" /> {deletingNotes ? "Deleting…" : "Delete these notes"}
                            </button>
                        </div>
                    )}
                </details>
            )}
            </div>
            )}

            {tab === "report" && (
            <div role="tabpanel" id="meeting-panel-report" aria-labelledby="meeting-tab-report">
            {(meeting.report || meeting.notes) && (
                <div className="rounded-lg p-4 sm:p-5 mb-4" data-tab="Report" style={card}>
                    <div className="flex flex-wrap items-center gap-2 justify-between">
                        <div className="min-w-0">
                            <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-tertiary)" }}>Full report</p>
                            {!meeting.report && (
                                <p className="text-sm mt-1" style={{ color: "var(--text-secondary)" }}>What was discussed, who said what and what is still open, written from the notes.</p>
                            )}
                        </div>
                        {meeting.notes && (
                            <div className="flex items-center gap-2 shrink-0">
                                <label htmlFor="reportLanguage" className="sr-only">Language of the report</label>
                                <select id="reportLanguage" value={reportLanguage} onChange={(e) => setReportLanguage(e.target.value)} disabled={describing} className="px-2 py-2 rounded-lg text-sm" style={{ border: "1px solid var(--border-primary)", background: "var(--bg-primary)", color: "var(--text-secondary)" }}>
                                    {TRANSLATE_TO.map(([value, label]) => <option key={value} value={value}>In {label}</option>)}
                                    <option value="same">In the notes' language</option>
                                </select>
                                <button type="button" onClick={handleDescribe} disabled={describing} className="px-3 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5 disabled:opacity-50" style={meeting.report ? { border: "1px solid var(--border-primary)", color: "var(--text-secondary)" } : { background: "var(--accent-primary)", color: "var(--text-inverse)" }}>
                                    {describing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                                    {describing ? "Writing…" : meeting.report ? "Write again" : "Write the full report"}
                                </button>
                            </div>
                        )}
                    </div>
                    {meeting.report && (
                        <div className="mt-4 space-y-4 text-sm leading-relaxed" style={{ color: "var(--text-secondary)", overflowWrap: "anywhere" }}>
                            <p>{meeting.report.overview}</p>
                            {meeting.report.topics.length > 0 && (
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: "var(--text-tertiary)" }}>What was discussed</p>
                                    <div className="space-y-3">
                                        {meeting.report.topics.map((topic, index) => (
                                            <div key={index}>
                                                <p className="font-semibold" style={{ color: "var(--text-primary)" }}>{topic.title}</p>
                                                <ul className="list-disc pl-5 space-y-0.5">{topic.points.map((point, i) => <li key={i}>{point}</li>)}</ul>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {meeting.report.people.length > 0 && (
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: "var(--text-tertiary)" }}>Who said what</p>
                                    <div className="space-y-3">
                                        {meeting.report.people.map((person, index) => (
                                            <div key={index}>
                                                <p className="font-semibold" style={{ color: "var(--text-primary)" }}>{person.name}</p>
                                                <ul className="list-disc pl-5 space-y-0.5">{person.points.map((point, i) => <li key={i}>{point}</li>)}</ul>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                            {meeting.report.questions.length > 0 && (
                                <div>
                                    <p className="text-xs font-semibold uppercase tracking-wide mb-1.5" style={{ color: "var(--text-tertiary)" }}>Questions left open</p>
                                    <ul className="list-disc pl-5 space-y-0.5">{meeting.report.questions.map((question, i) => <li key={i}>{question}</li>)}</ul>
                                </div>
                            )}
                            <p className="text-xs" style={{ color: "var(--text-tertiary)" }}>Written by AI from the notes. Check anything important against the notes.</p>
                        </div>
                    )}
                </div>
            )}

            {!meeting.report && !meeting.notes && (
                <div className="rounded-xl p-6 text-sm mb-4" style={{ ...card, color: "var(--text-tertiary)" }}>The notes of this meeting were deleted, so a report cannot be written.</div>
            )}
            </div>
            )}

            {tab === "share" && (
            <div role="tabpanel" id="meeting-panel-share" aria-labelledby="meeting-tab-share">
            {!followUp && (
                <div className="rounded-lg p-4 sm:p-5 mb-4 flex flex-wrap items-center gap-3" style={card}>
                    <div className="min-w-0 flex-1 basis-56">
                        <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>A message you can send</p>
                        <p className="text-xs mt-0.5" style={{ color: "var(--text-tertiary)" }}>Lists each person's tasks and due dates. You copy it and send it yourself; nothing is sent from here.</p>
                    </div>
                    <button type="button" onClick={handleFollowUp} disabled={drafting} className="px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5 shrink-0 disabled:opacity-50" style={{ background: "var(--accent-primary)", color: "var(--text-inverse)" }}>
                        {drafting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />} {drafting ? "Writing…" : "Write the message"}
                    </button>
                </div>
            )}
            {followUp && (
                <div className="rounded-lg p-4 sm:p-5 mb-4 clipped" data-tab="Follow-up" style={card}>
                    <div className="flex items-center justify-between gap-3 mb-2">
                        <label htmlFor="follow-up-text" className="text-xs font-semibold uppercase tracking-wide" style={{ color: "var(--text-tertiary)" }}>Follow-up message</label>
                        <button type="button" onClick={() => setFollowUp(null)} aria-label="Close follow-up" className="no-touch-min p-1 rounded" style={{ color: "var(--text-tertiary)" }}>
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                    <textarea
                        id="follow-up-text"
                        value={followUp.message}
                        onChange={(e) => setFollowUp({ ...followUp, message: e.target.value })}
                        rows={Math.min(16, Math.max(6, followUp.message.split("\n").length + 1))}
                        className="w-full rounded-lg px-3 py-2.5 text-sm leading-relaxed focus:outline-none"
                        style={{ background: "var(--input-bg)", border: "1px solid var(--input-border)", color: "var(--text-primary)" }}
                    />
                    <div className="flex flex-wrap items-center justify-between gap-3 mt-3">
                        <p className="text-xs" style={{ color: "var(--text-muted)" }}>
                            {followUp.method === "ai" ? "Drafted by AI from this meeting's tasks. Read it before you send it." : "Built from this meeting's tasks."} Nothing is sent from here.
                        </p>
                        <button type="button" onClick={copyFollowUp} className="px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5 shrink-0" style={{ background: "var(--accent-primary)", color: "var(--text-inverse)" }}>
                            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />} {copied ? "Copied" : "Copy"}
                        </button>
                    </div>
                </div>
            )}

            {canDelete && (
                <div className="rounded-lg p-4 sm:p-5 mb-4 flex flex-wrap items-center gap-3" style={card}>
                    <div className="min-w-0 flex-1 basis-56">
                        <p className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>Email each person their tasks</p>
                        <p className="text-xs mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                            {recapPeople > 0 ? "MeetTask emails everyone who still has open tasks from this meeting. Each person gets only their own list." : "Nobody else has open tasks from this meeting, so there is nobody to email."}
                        </p>
                    </div>
                    {recapPeople > 0 && (
                        <button type="button" onClick={handleEmailRecap} disabled={emailing} className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50" style={{ border: "1px solid var(--border-primary)", color: "var(--text-secondary)" }}>
                                {emailing ? "Sending…" : "Send the emails"}
                            </button>
                    )}
                </div>
            )}
            </div>
            )}

            <LiveMeeting
                isOpen={liveOpen}
                onClose={() => setLiveOpen(false)}
                onDone={({ title, notes }) => { setLiveOpen(false); openFromNotes({ title, series: "", notes }); }}
            />
        </div>
    );
};

// A meeting added from this page opens on the same route with another id. Starting afresh for each meeting
// keeps the first tab, the drafted message and the "tell everyone" prompt from carrying over.
const MeetingDetailPage = () => {
    const { meetingId } = useParams();
    return <MeetingDetail key={meetingId} />;
};

export default MeetingDetailPage;
