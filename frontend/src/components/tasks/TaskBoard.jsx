import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Plus, List, LayoutGrid, Columns3, Search, ChevronDown, Check, MoreHorizontal, Pencil, Trash2, CalendarDays, Inbox, FolderPlus, Bell, X, Sparkles, FileText } from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useTaskActions } from "../../context/TaskActionsContext";
import {
    STATUS_OPTIONS, getStatus, getPriority, statusStyle, describeDueDate, DUE_TONE_COLORS,
    avatarColor, initials, taskMatchesSearch, summarizeTasks,
} from "./taskMeta";

/* ---------- small building blocks ---------- */

const useDismiss = (open, onClose) => {
    const ref = useRef(null);
    useEffect(() => {
        if (!open) return;
        const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
        const onKey = (e) => { if (e.key === "Escape") onClose(); };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("keydown", onKey);
        };
    }, [open, onClose]);
    return ref;
};

const menuStyle = { background: "var(--bg-elevated)", border: "1px solid var(--border-primary)", boxShadow: "var(--shadow-xl)" };

// True when a menu of the given height would not fit under its button.
// On phones the fixed bottom bar covers the last ~72px of the screen.
const opensUp = (wrapper, menuHeight) => {
    if (!wrapper) return false;
    const rect = wrapper.getBoundingClientRect();
    const covered = window.innerWidth < 768 ? 72 : 8;
    return window.innerHeight - covered - rect.bottom < menuHeight && rect.top > menuHeight;
};

export const StatusMenu = ({ task, editable, align = "left" }) => {
    const { changeStatus } = useTaskActions();
    const [open, setOpen] = useState(false);
    const [up, setUp] = useState(false);
    const ref = useDismiss(open, () => setOpen(false));
    const status = getStatus(task.status);

    if (!editable) {
        return <span className="px-2 py-0.5 rounded-md text-xs font-semibold whitespace-nowrap" style={statusStyle(status.value)}>{status.label}</span>;
    }

    return (
        <div className="relative" ref={ref}>
            <button
                onClick={() => { setUp(opensUp(ref.current, 190)); setOpen((o) => !o); }}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={`Status: ${status.label}. Change status`}
                className="px-2 py-0.5 rounded-md text-xs font-semibold flex items-center gap-1 whitespace-nowrap hover:opacity-80"
                style={statusStyle(status.value)}
            >
                {status.label} <ChevronDown className="w-3 h-3" />
            </button>
            {open && (
                <div role="menu" className={`absolute rounded-lg z-30 py-1 min-w-[150px] ${align === "right" ? "right-0" : "left-0"} ${up ? "bottom-full mb-1" : "top-full mt-1"}`} style={menuStyle}>
                    {STATUS_OPTIONS.map((opt) => (
                        <button
                            key={opt.value}
                            role="menuitemradio"
                            aria-checked={status.value === opt.value}
                            onClick={() => { setOpen(false); changeStatus(task, opt.value); }}
                            className="w-full px-3 py-1.5 text-left text-xs flex items-center justify-between hover:bg-[var(--bg-hover)]"
                        >
                            <span className="px-2 py-0.5 rounded font-semibold" style={statusStyle(opt.value)}>{opt.label}</span>
                            {status.value === opt.value && <Check className="w-3.5 h-3.5" style={{ color: "var(--text-primary)" }} />}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

export const TaskMenu = ({ task, align = "right" }) => {
    const { openEdit, removeTask, canEdit, canDelete } = useTaskActions();
    const [open, setOpen] = useState(false);
    const [up, setUp] = useState(false);
    const ref = useDismiss(open, () => setOpen(false));
    const editable = canEdit(task);
    const deletable = canDelete(task);
    if (!editable && !deletable) return <span className="w-7" />;

    return (
        <div className="relative" ref={ref}>
            <button
                onClick={() => { setUp(opensUp(ref.current, 110)); setOpen((o) => !o); }}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={`Actions for ${task.title}`}
                className="p-1.5 rounded-md hover:bg-[var(--bg-active)]"
                style={{ color: "var(--text-tertiary)" }}
            >
                <MoreHorizontal className="w-4 h-4" />
            </button>
            {open && (
                <div role="menu" className={`absolute rounded-lg z-30 py-1 min-w-[140px] ${up ? "bottom-full mb-1" : "top-full mt-1"} ${align === "right" ? "right-0" : "left-0"}`} style={menuStyle}>
                    {editable && (
                        <button role="menuitem" onClick={() => { setOpen(false); openEdit(task); }} className="w-full px-3 py-2 text-left text-sm flex items-center gap-2 hover:bg-[var(--bg-hover)]" style={{ color: "var(--text-secondary)" }}>
                            <Pencil className="w-3.5 h-3.5" /> Edit
                        </button>
                    )}
                    {deletable && (
                        <button role="menuitem" onClick={() => { setOpen(false); removeTask(task); }} className="w-full px-3 py-2 text-left text-sm flex items-center gap-2 hover:bg-[rgba(239,68,68,0.08)]" style={{ color: "#ef4444" }}>
                            <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                    )}
                </div>
            )}
        </div>
    );
};

export const PersonChip = ({ person }) => {
    if (!person) return <span className="text-xs" style={{ color: "var(--text-muted)" }}>Unassigned</span>;
    const name = person.name || person.email;
    return (
        <span className="flex items-center gap-2 min-w-0" title={person.email}>
            <span className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-bold text-white shrink-0" style={{ background: avatarColor(person.email || name) }}>
                {initials(name)}
            </span>
            <span className="text-xs truncate" style={{ color: "var(--text-secondary)" }}>{name}</span>
        </span>
    );
};

const PriorityTag = ({ value }) => {
    const p = getPriority(value);
    return (
        <span className="flex items-center gap-1.5 text-xs font-medium whitespace-nowrap" style={{ color: p.text }}>
            <span className="w-2 h-2 rounded-full" style={{ background: p.color }} /> {p.label}
        </span>
    );
};

export const DueTag = ({ task }) => {
    const due = describeDueDate(task.dueDate, task.status);
    if (!due) return <span className="text-xs" style={{ color: "var(--text-muted)" }}>No date</span>;
    return (
        <span className="flex items-center gap-1 text-xs font-medium whitespace-nowrap" style={{ color: DUE_TONE_COLORS[due.tone] }} title={due.fullDate}>
            <CalendarDays className="w-3.5 h-3.5" /> {due.label}
        </span>
    );
};

// Small "from <meeting>" link under a task that was created from meeting notes
const MeetingLink = ({ meeting }) => (
    <Link
        to={`/dashboard/meetings/${meeting.id}`}
        className="mt-0.5 flex items-center gap-1 text-[11px] hover:underline min-w-0"
        style={{ color: "var(--text-muted)" }}
        title={`From the meeting "${meeting.title}"`}
    >
        <FileText className="w-3 h-3 shrink-0" /> <span className="truncate">{meeting.title}</span>
    </Link>
);

export const TaskTitle = ({ task, showMeeting = true }) => {
    const { openEdit, canEdit } = useTaskActions();
    const done = getStatus(task.status).value === "Completed";
    const style = {
        color: done ? "var(--text-tertiary)" : "var(--text-primary)",
        textDecoration: done ? "line-through" : "none",
    };
    return (
        <div className="min-w-0">
            {canEdit(task) ? (
                <button onClick={() => openEdit(task)} className="text-left text-sm font-medium line-clamp-2 hover:underline" style={style}>
                    {task.title || "Untitled task"}
                </button>
            ) : (
                <span className="text-sm font-medium line-clamp-2" style={style}>{task.title || "Untitled task"}</span>
            )}
            {showMeeting && task.meeting && <MeetingLink meeting={task.meeting} />}
        </div>
    );
};

const Skeleton = ({ rows = 4 }) => (
    <div className="rounded-xl" style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)" }} aria-busy="true" aria-label="Loading tasks">
        {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-4" style={{ borderBottom: i < rows - 1 ? "1px solid var(--border-primary)" : "none" }}>
                <div className="h-3.5 rounded animate-pulse flex-1 max-w-[320px]" style={{ background: "var(--bg-active)" }} />
                <div className="h-5 w-20 rounded animate-pulse max-sm:hidden block" style={{ background: "var(--bg-active)" }} />
                <div className="h-3.5 w-14 rounded animate-pulse max-sm:hidden block" style={{ background: "var(--bg-active)" }} />
                <div className="h-3.5 w-16 rounded animate-pulse" style={{ background: "var(--bg-active)" }} />
            </div>
        ))}
    </div>
);

const EmptyState = ({ icon: Icon, title, text, actions }) => (
    <div className="rounded-xl p-10 sm:p-14 text-center" style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)" }}>
        <div className="w-14 h-14 rounded-full mx-auto mb-4 flex items-center justify-center" style={{ background: "var(--bg-hover)" }}>
            <Icon className="w-6 h-6" style={{ color: "var(--text-tertiary)" }} />
        </div>
        <p className="font-semibold mb-1" style={{ color: "var(--text-primary)" }}>{title}</p>
        <p className="text-sm mb-5 max-w-sm mx-auto" style={{ color: "var(--text-tertiary)" }}>{text}</p>
        <div className="flex items-center justify-center gap-3 flex-wrap">{actions}</div>
    </div>
);

const primaryBtn = { background: "var(--accent-primary)", color: "var(--text-inverse)" };
const secondaryBtn = { background: "var(--bg-hover)", color: "var(--text-secondary)", border: "1px solid var(--border-primary)" };

/* ---------- the board ---------- */

/** Summary strip above the task list: open, due today, overdue and completed. */
const SummaryTiles = ({ tasks }) => {
    const s = summarizeTasks(tasks);
    const pct = s.total ? Math.round((s.completed / s.total) * 100) : 0;
    const cells = [
        { label: "Open", value: s.open, hint: `of ${s.total} total` },
        { label: "Due today", value: s.dueToday, hint: s.dueToday ? "Finish these first" : "Nothing due today" },
        { label: "Overdue", value: s.overdue, hint: s.overdue ? "Past the due date" : "All on schedule", alert: s.overdue > 0 },
        { label: "Completed", value: s.completed, hint: `${pct}% of all tasks`, progress: pct },
    ];
    return (
        <div
            className="index-cards grid grid-cols-2 lg:grid-cols-4 rounded-lg overflow-hidden mb-4"
            style={{ gap: "1px", background: "var(--card-border)", border: "1px solid var(--card-border)" }}
            role="group"
            aria-label="Task summary"
        >
            {cells.map(({ label, value, hint, alert, progress }) => (
                <div key={label} className="p-4 min-w-0" style={{ background: "var(--card-bg)" }}>
                    <p className="text-xs truncate" style={{ color: "var(--text-tertiary)" }}>{label}</p>
                    <p className="text-2xl font-semibold mt-1.5 leading-none" style={{ color: alert ? "var(--tone-red)" : "var(--text-primary)" }}>{value}</p>
                    <p className="text-xs mt-2 truncate" style={{ color: "var(--text-muted)" }}>{hint}</p>
                    {progress !== undefined && (
                        <div className="h-0.5 rounded-full mt-2.5 overflow-hidden" style={{ background: "var(--border-primary)" }} role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label="Tasks completed">
                            <div className="h-full" style={{ width: `${progress}%`, background: "var(--text-primary)" }} />
                        </div>
                    )}
                </div>
            ))}
        </div>
    );
};

/** Board view: one column per status. Cards can be dragged to another column, or moved with the status menu. */
const BoardView = ({ tasks, statuses, showAssignee }) => {
    const { changeStatus, canChangeStatus, openCreate } = useTaskActions();
    const [dragId, setDragId] = useState(null);
    const [overStatus, setOverStatus] = useState(null);

    const drop = (statusValue) => {
        const task = tasks.find((t) => t.id === dragId);
        setDragId(null);
        setOverStatus(null);
        if (task && getStatus(task.status).value !== statusValue) changeStatus(task, statusValue);
    };

    return (
        <div className="board-scroll flex gap-3 overflow-x-auto pb-3 -mx-4 px-4 sm:-mx-6 sm:px-6 lg:mx-0 lg:px-0 lg:pb-0 lg:overflow-visible snap-x">
            {statuses.map((status) => {
                const column = tasks.filter((t) => getStatus(t.status).value === status.value);
                const isOver = overStatus === status.value && dragId;
                return (
                    <section
                        key={status.value}
                        aria-label={`${status.label}, ${column.length} task${column.length === 1 ? "" : "s"}`}
                        onDragOver={(e) => { if (dragId) { e.preventDefault(); setOverStatus(status.value); } }}
                        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOverStatus(null); }}
                        onDrop={(e) => { e.preventDefault(); drop(status.value); }}
                        className="w-[17.5rem] sm:w-72 lg:w-auto lg:flex-1 lg:min-w-0 shrink-0 snap-start rounded-xl p-2.5 flex flex-col retro-flat"
                        style={{ background: "var(--bg-secondary)", border: `1px solid ${isOver ? "var(--text-primary)" : "var(--card-border)"}` }}
                    >
                        <header className="flex items-center gap-2 px-1.5 pt-1 pb-3">
                            <span className="w-2 h-2 rounded-full" style={{ background: status.color }} aria-hidden="true" />
                            <h4 className="text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{status.label}</h4>
                            <span className="text-xs px-1.5 py-0.5 rounded-md" style={{ background: "var(--bg-hover)", color: "var(--text-tertiary)" }}>{column.length}</span>
                        </header>
                        <ul className="flex flex-col gap-2.5 flex-1 min-h-[72px]">
                            {column.map((task) => {
                                const movable = canChangeStatus(task);
                                return (
                                    <li
                                        key={task.id}
                                        draggable={movable}
                                        onDragStart={(e) => { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", task.id); setDragId(task.id); }}
                                        onDragEnd={() => { setDragId(null); setOverStatus(null); }}
                                        className={`rounded-lg p-3 flex flex-col gap-2.5 ${movable ? "lg:cursor-grab" : ""}`}
                                        style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", opacity: dragId === task.id ? 0.45 : 1 }}
                                    >
                                        <div className="flex items-start gap-1">
                                            <div className="flex-1 min-w-0"><TaskTitle task={task} /></div>
                                            <TaskMenu task={task} />
                                        </div>
                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                                            <PriorityTag value={task.priority} />
                                            <DueTag task={task} />
                                        </div>
                                        <div className="flex items-center justify-between gap-2 pt-2.5" style={{ borderTop: "1px solid var(--border-primary)" }}>
                                            <div className="min-w-0">{showAssignee ? <PersonChip person={task.assignedTo} /> : null}</div>
                                            <StatusMenu task={task} editable={movable} align="right" />
                                        </div>
                                    </li>
                                );
                            })}
                            {column.length === 0 && (
                                <li className="rounded-lg px-3 py-5 text-center text-xs" style={{ border: "1px dashed var(--border-secondary)", color: "var(--text-muted)" }}>
                                    No tasks here
                                </li>
                            )}
                        </ul>
                        {status.value === "Todo" && (
                            <button onClick={openCreate} className="mt-2.5 w-full px-2 py-2 text-left text-sm flex items-center gap-2 rounded-lg transition-colors hover:bg-[var(--bg-hover)]" style={{ color: "var(--text-tertiary)" }}>
                                <Plus className="w-4 h-4" /> Add task
                            </button>
                        )}
                    </section>
                );
            })}
        </div>
    );
};

/**
 * Shared list/grid view for My Tasks and Team Tasks.
 * `tasks` is the already-scoped set; filtering by status, assignee and search happens here.
 */
const TaskBoard = ({ title, subtitle, tasks, showAssignee = false, emptyText, banner = null }) => {
    const navigate = useNavigate();
    const { currentWorkspace, workspaces, loading: workspaceLoading, taskLoading } = useWorkspace();
    const { openCreate, openFromNotes, canChangeStatus } = useTaskActions();
    const [searchParams, setSearchParams] = useSearchParams();

    const [viewMode, setViewMode] = useState(() => {
        try { return localStorage.getItem("taskViewMode") || "list"; } catch { return "list"; }
    });
    const [filterStatus, setFilterStatus] = useState("all");
    const [filterAssignee, setFilterAssignee] = useState("all");
    // The box keeps its own text so fast typing never waits on the address bar.
    // The address still follows it, and outside changes (header search, back button) flow in.
    const urlSearch = searchParams.get("q") || "";
    const [search, setSearchText] = useState(urlSearch);
    const ownWrites = useRef([]);
    useEffect(() => {
        const at = ownWrites.current.indexOf(urlSearch);
        if (at >= 0) ownWrites.current.splice(0, at + 1);
        else { ownWrites.current = []; setSearchText(urlSearch); }
    }, [urlSearch]);

    const setSearch = (value) => {
        setSearchText(value);
        ownWrites.current.push(value);
        const next = new URLSearchParams(searchParams);
        if (value) next.set("q", value); else next.delete("q");
        setSearchParams(next, { replace: true });
    };

    useEffect(() => {
        try { localStorage.setItem("taskViewMode", viewMode); } catch { /* storage unavailable */ }
    }, [viewMode]);

    const assignees = useMemo(() => {
        const seen = new Map();
        tasks.forEach((t) => t.assignedTo?.id && seen.set(t.assignedTo.id, t.assignedTo));
        return [...seen.values()];
    }, [tasks]);

    // A person picked in one workspace means nothing in the next one, or once they hold no tasks:
    // the filter would stay on, unseen, and hide every task. So it only counts while that person is listed.
    const activeAssignee = filterAssignee === "all" || filterAssignee === "none" || assignees.some((a) => a.id === filterAssignee) ? filterAssignee : "all";

    const filtered = tasks.filter((task) =>
        (filterStatus === "all" || getStatus(task.status).value === filterStatus) &&
        (activeAssignee === "all" || (activeAssignee === "none" ? !task.assignedTo : task.assignedTo?.id === activeAssignee)) &&
        taskMatchesSearch(task, search)
    );

    const hasFilters = filterStatus !== "all" || activeAssignee !== "all" || !!search;
    const clearFilters = () => { setFilterStatus("all"); setFilterAssignee("all"); setSearch(""); };
    const loading = workspaceLoading || taskLoading;

    const selectStyle = { background: "var(--bg-tertiary)", border: "1px solid var(--border-primary)", color: "var(--text-secondary)" };

    let content;
    if (loading) {
        content = <Skeleton />;
    } else if (!currentWorkspace) {
        content = (
            <EmptyState
                icon={FolderPlus}
                title={workspaces.length ? "Pick a workspace" : "Welcome to MeetTask"}
                text={workspaces.length
                    ? "Choose a workspace from the switcher at the top to see its tasks."
                    : "Tasks live inside workspaces. Create one for your team, or check your notifications if someone has invited you."}
                actions={!workspaces.length && (
                    <>
                        <button onClick={() => navigate("/dashboard/create-workspace")} className="px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2" style={primaryBtn}>
                            <FolderPlus className="w-4 h-4" /> Create a workspace
                        </button>
                        <button onClick={() => navigate("/dashboard/notifications")} className="px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-2" style={secondaryBtn}>
                            <Bell className="w-4 h-4" /> Check invitations
                        </button>
                    </>
                )}
            />
        );
    } else if (filtered.length === 0) {
        content = hasFilters ? (
            <EmptyState
                icon={Search}
                title="No tasks match these filters"
                text={search ? `Nothing found for "${search}".` : "Try a different status or member."}
                actions={<button onClick={clearFilters} className="px-4 py-2 rounded-lg text-sm font-medium" style={secondaryBtn}>Clear filters</button>}
            />
        ) : (
            <EmptyState
                icon={Inbox}
                title="No tasks yet"
                text={emptyText}
                actions={<button onClick={openCreate} className="px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2" style={primaryBtn}><Plus className="w-4 h-4" /> New task</button>}
            />
        );
    } else if (viewMode === "board") {
        content = (
            <BoardView
                tasks={filtered}
                statuses={filterStatus === "all" ? STATUS_OPTIONS : STATUS_OPTIONS.filter((s) => s.value === filterStatus)}
                showAssignee={showAssignee}
            />
        );
    } else if (viewMode === "list") {
        content = (
            <div className="rounded-xl" data-tab="Tasks" style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)" }}>
                <div
                    className={`max-lg:hidden grid gap-3 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide rounded-t-xl ${showAssignee ? "grid-cols-[minmax(0,1fr)_140px_130px_90px_120px_36px]" : "grid-cols-[minmax(0,1fr)_130px_90px_120px_36px]"}`}
                    style={{ background: "var(--bg-tertiary)", borderBottom: "1px solid var(--border-primary)", color: "var(--text-tertiary)" }}
                >
                    <div>Task</div>
                    {showAssignee && <div>Assignee</div>}
                    <div>Status</div>
                    <div>Priority</div>
                    <div>Due</div>
                    <div><span className="sr-only">Actions</span></div>
                </div>
                <ul>
                    {filtered.map((task) => (
                        <li key={task.id} className="transition-colors hover:bg-[var(--bg-hover)]" style={{ borderBottom: "1px solid var(--border-primary)" }}>
                            {/* Desktop row */}
                            <div className={`max-lg:hidden grid gap-3 px-4 py-3 items-center ${showAssignee ? "grid-cols-[minmax(0,1fr)_140px_130px_90px_120px_36px]" : "grid-cols-[minmax(0,1fr)_130px_90px_120px_36px]"}`}>
                                <div className="min-w-0"><TaskTitle task={task} /></div>
                                {showAssignee && <div className="min-w-0"><PersonChip person={task.assignedTo} /></div>}
                                <div><StatusMenu task={task} editable={canChangeStatus(task)} /></div>
                                <div><PriorityTag value={task.priority} /></div>
                                <div><DueTag task={task} /></div>
                                <div className="flex justify-end"><TaskMenu task={task} /></div>
                            </div>
                            {/* Mobile row */}
                            <div className="lg:hidden px-4 py-3">
                                <div className="flex items-start gap-2">
                                    <div className="flex-1 min-w-0"><TaskTitle task={task} /></div>
                                    <TaskMenu task={task} />
                                </div>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mt-2">
                                    <StatusMenu task={task} editable={canChangeStatus(task)} />
                                    <PriorityTag value={task.priority} />
                                    <DueTag task={task} />
                                    {showAssignee && <PersonChip person={task.assignedTo} />}
                                </div>
                            </div>
                        </li>
                    ))}
                </ul>
                <button
                    onClick={openCreate}
                    className="w-full px-4 py-3 text-left text-sm flex items-center gap-2 rounded-b-xl transition-colors hover:bg-[var(--bg-hover)]"
                    style={{ color: "var(--text-tertiary)" }}
                >
                    <Plus className="w-4 h-4" /> Add task
                </button>
            </div>
        );
    } else {
        content = (
            <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filtered.map((task) => (
                    <li key={task.id} className="rounded-xl p-4 flex flex-col gap-3 transition-shadow hover:shadow-[var(--shadow-lg)]" style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)" }}>
                        <div className="flex items-start gap-2">
                            <div className="flex-1 min-w-0"><TaskTitle task={task} /></div>
                            <TaskMenu task={task} />
                        </div>
                        {task.description && (
                            <p className="text-xs line-clamp-2" style={{ color: "var(--text-tertiary)" }}>{task.description}</p>
                        )}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mt-auto pt-3" style={{ borderTop: "1px solid var(--border-primary)" }}>
                            <StatusMenu task={task} editable={canChangeStatus(task)} />
                            <PriorityTag value={task.priority} />
                            <span className="ml-auto"><DueTag task={task} /></span>
                        </div>
                        {showAssignee && <PersonChip person={task.assignedTo} />}
                    </li>
                ))}
                <li>
                    <button
                        onClick={openCreate}
                        className="w-full h-full rounded-xl p-4 flex flex-col items-center justify-center min-h-[140px] transition-colors hover:bg-[var(--bg-hover)]"
                        style={{ border: "2px dashed var(--border-secondary)", color: "var(--text-tertiary)" }}
                    >
                        <Plus className="w-6 h-6 mb-2" />
                        <span className="text-sm font-medium">Add task</span>
                    </button>
                </li>
            </ul>
        );
    }

    return (
        <div className="p-4 sm:p-6 max-w-6xl mx-auto">
            <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
                <div className="min-w-[10rem] flex-1">
                    <h1 className="text-xl sm:text-2xl font-bold truncate" style={{ color: "var(--text-primary)" }}>{title}</h1>
                    <p className="text-xs sm:text-sm mt-0.5 truncate" style={{ color: "var(--text-tertiary)" }}>{subtitle}</p>
                </div>
                {currentWorkspace && (
                    <div className="flex items-center gap-2 shrink-0">
                        <button onClick={openFromNotes} aria-label="Create tasks from meeting notes" title="Create tasks from meeting notes" className="px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 hover:opacity-90" style={secondaryBtn}>
                            <Sparkles className="w-4 h-4" /> <span className="max-sm:hidden inline">From notes</span>
                        </button>
                        <button onClick={openCreate} className="px-3 sm:px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5 hover:opacity-90" style={primaryBtn}>
                            <Plus className="w-4 h-4" /> New task
                        </button>
                    </div>
                )}
            </div>

            {currentWorkspace && !loading && tasks.length > 0 && <SummaryTiles tasks={tasks} />}

            {currentWorkspace && !loading && banner}

            {currentWorkspace && (
                <div className="rounded-lg p-2.5 sm:p-3 mb-4 flex flex-wrap items-center gap-2" style={{ background: "var(--bg-primary)", border: "1px solid var(--border-primary)" }}>
                    <div className="flex items-center gap-0.5 rounded-md p-0.5" style={{ background: "var(--bg-tertiary)" }} role="group" aria-label="View">
                        {[{ mode: "list", icon: List, label: "List view" }, { mode: "grid", icon: LayoutGrid, label: "Card view" }, { mode: "board", icon: Columns3, label: "Board view" }].map(({ mode, icon: Icon, label }) => (
                            <button
                                key={mode}
                                onClick={() => setViewMode(mode)}
                                aria-label={label}
                                aria-pressed={viewMode === mode}
                                title={label}
                                className="p-1.5 rounded transition-colors"
                                style={{
                                    background: viewMode === mode ? "var(--bg-primary)" : "transparent",
                                    color: viewMode === mode ? "var(--text-primary)" : "var(--text-tertiary)",
                                    boxShadow: viewMode === mode ? "var(--shadow-sm)" : "none",
                                }}
                            >
                                <Icon className="w-4 h-4" />
                            </button>
                        ))}
                    </div>

                    <div className="relative">
                        <select value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} aria-label="Filter by status" className="pl-3 pr-7 py-1.5 text-sm rounded-lg appearance-none cursor-pointer focus:outline-none" style={selectStyle}>
                            <option value="all">All statuses</option>
                            {STATUS_OPTIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                        </select>
                        <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none" style={{ color: "var(--text-tertiary)" }} />
                    </div>

                    {showAssignee && (
                        <div className="relative">
                            <select value={activeAssignee} onChange={(e) => setFilterAssignee(e.target.value)} aria-label="Filter by assignee" className="pl-3 pr-7 py-1.5 text-sm rounded-lg appearance-none cursor-pointer focus:outline-none" style={selectStyle}>
                                <option value="all">Everyone</option>
                                <option value="none">Unassigned</option>
                                {assignees.map((a) => <option key={a.id} value={a.id}>{a.name || a.email}</option>)}
                            </select>
                            <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-3.5 h-3.5 pointer-events-none" style={{ color: "var(--text-tertiary)" }} />
                        </div>
                    )}

                    <div className="relative flex-1 min-w-[160px]">
                        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5" style={{ color: "var(--text-tertiary)" }} />
                        <input
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search tasks…"
                            aria-label="Search tasks"
                            className="no-native-clear w-full pl-8 pr-8 py-1.5 text-sm rounded-lg focus:outline-none"
                            style={{ ...selectStyle, color: "var(--text-primary)" }}
                        />
                        {search && (
                            <button onClick={() => setSearch("")} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2" style={{ color: "var(--text-tertiary)" }}>
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    {hasFilters && (
                        <button onClick={clearFilters} className="text-xs font-medium px-2 py-1.5 rounded-md hover:bg-[var(--bg-hover)]" style={{ color: "var(--text-tertiary)" }}>
                            Clear filters
                        </button>
                    )}
                </div>
            )}

            {content}
        </div>
    );
};

export default TaskBoard;
