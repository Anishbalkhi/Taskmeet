import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Plus, List, LayoutGrid, Search, ChevronDown, Check, MoreHorizontal, Pencil, Trash2, CalendarDays, Inbox, FolderPlus, Bell, X, CircleDot, CalendarClock, AlertTriangle, CheckCircle2 } from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { useTaskActions } from "../../context/TaskActionsContext";
import {
    STATUS_OPTIONS, getStatus, getPriority, statusStyle, describeDueDate, DUE_TONE_COLORS,
    avatarColor, initials, taskMatchesSearch, summarizeTasks,
} from "./taskMeta";
import ScribbleBuddy from "../common/ScribbleBuddy";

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

const StatusMenu = ({ task, editable }) => {
    const { changeStatus } = useTaskActions();
    const [open, setOpen] = useState(false);
    const ref = useDismiss(open, () => setOpen(false));
    const status = getStatus(task.status);

    if (!editable) {
        return <span className="px-2 py-0.5 rounded-md text-xs font-semibold whitespace-nowrap" style={statusStyle(status.value)}>{status.label}</span>;
    }

    return (
        <div className="relative" ref={ref}>
            <button
                onClick={() => setOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={`Status: ${status.label}. Change status`}
                className="px-2 py-0.5 rounded-md text-xs font-semibold flex items-center gap-1 whitespace-nowrap hover:opacity-80"
                style={statusStyle(status.value)}
            >
                {status.label} <ChevronDown className="w-3 h-3" />
            </button>
            {open && (
                <div role="menu" className="absolute top-full left-0 mt-1 rounded-lg z-30 py-1 min-w-[150px]" style={menuStyle}>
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

const TaskMenu = ({ task, align = "right" }) => {
    const { openEdit, removeTask, canEdit, canDelete } = useTaskActions();
    const [open, setOpen] = useState(false);
    const ref = useDismiss(open, () => setOpen(false));
    const editable = canEdit(task);
    const deletable = canDelete(task);
    if (!editable && !deletable) return <span className="w-7" />;

    return (
        <div className="relative" ref={ref}>
            <button
                onClick={() => setOpen((o) => !o)}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={`Actions for ${task.title}`}
                className="p-1.5 rounded-md hover:bg-[var(--bg-active)]"
                style={{ color: "var(--text-tertiary)" }}
            >
                <MoreHorizontal className="w-4 h-4" />
            </button>
            {open && (
                <div role="menu" className={`absolute top-full mt-1 rounded-lg z-30 py-1 min-w-[140px] ${align === "right" ? "right-0" : "left-0"}`} style={menuStyle}>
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

const PersonChip = ({ person }) => {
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

const DueTag = ({ task }) => {
    const due = describeDueDate(task.dueDate, task.status);
    if (!due) return <span className="text-xs" style={{ color: "var(--text-muted)" }}>No date</span>;
    return (
        <span className="flex items-center gap-1 text-xs font-medium whitespace-nowrap" style={{ color: DUE_TONE_COLORS[due.tone] }} title={due.fullDate}>
            <CalendarDays className="w-3.5 h-3.5" /> {due.label}
        </span>
    );
};

const TaskTitle = ({ task }) => {
    const { openEdit, canEdit } = useTaskActions();
    const done = getStatus(task.status).value === "Completed";
    const style = {
        color: done ? "var(--text-tertiary)" : "var(--text-primary)",
        textDecoration: done ? "line-through" : "none",
    };
    if (!canEdit(task)) return <span className="text-sm font-medium line-clamp-2" style={style}>{task.title || "Untitled task"}</span>;
    return (
        <button onClick={() => openEdit(task)} className="text-left text-sm font-medium line-clamp-2 hover:underline" style={style}>
            {task.title || "Untitled task"}
        </button>
    );
};

const Skeleton = ({ rows = 4 }) => (
    <div className="rounded-xl" style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)" }} aria-busy="true" aria-label="Loading tasks">
        {Array.from({ length: rows }).map((_, i) => (
            <div key={i} className="flex items-center gap-4 px-4 py-4" style={{ borderBottom: i < rows - 1 ? "1px solid var(--border-primary)" : "none" }}>
                <div className="h-3.5 rounded animate-pulse flex-1 max-w-[320px]" style={{ background: "var(--bg-active)" }} />
                <div className="h-5 w-20 rounded animate-pulse hidden sm:block" style={{ background: "var(--bg-active)" }} />
                <div className="h-3.5 w-14 rounded animate-pulse hidden sm:block" style={{ background: "var(--bg-active)" }} />
                <div className="h-3.5 w-16 rounded animate-pulse" style={{ background: "var(--bg-active)" }} />
            </div>
        ))}
    </div>
);

const EmptyState = ({ icon: Icon, title, text, actions, mood }) => (
    <div className="rounded-xl p-10 sm:p-14 text-center" style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)" }}>
        {mood ? (
            <div className="flex justify-center mb-3" style={{ color: "var(--text-primary)" }}><ScribbleBuddy mood={mood} size={88} /></div>
        ) : (
            <div className="w-14 h-14 rounded-full mx-auto mb-4 flex items-center justify-center" style={{ background: "var(--bg-hover)" }}>
                <Icon className="w-6 h-6" style={{ color: "var(--text-tertiary)" }} />
            </div>
        )}
        <p className={mood ? "doodle-text text-2xl mb-1" : "font-semibold mb-1"} style={{ color: "var(--text-primary)" }}>{title}</p>
        <p className="text-sm mb-5 max-w-sm mx-auto" style={{ color: "var(--text-tertiary)" }}>{text}</p>
        <div className="flex items-center justify-center gap-3 flex-wrap">{actions}</div>
    </div>
);

const primaryBtn = { background: "var(--accent-primary)", color: "var(--text-inverse)" };
const secondaryBtn = { background: "var(--bg-hover)", color: "var(--text-secondary)", border: "1px solid var(--border-primary)" };

/* ---------- the board ---------- */

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Captions for the mascot: playful nods to films, shows and memes, picked by how the list is doing.
const MOOD_LINES = {
    stressed: {
        hint: "Start with the oldest one. Action cures anxiety.",
        lines: [
            (s) => `Houston, we have ${plural(s.overdue, "overdue task")}.`,
            (s) => `"This is fine." (${plural(s.overdue, "task")} overdue. It is not fine.)`,
            (s) => `Winter came. So did ${plural(s.overdue, "deadline")}.`,
        ],
    },
    focused: {
        hint: "Small steps. One task at a time.",
        lines: [
            () => "One does not simply skip today's tasks.",
            (s) => `Today's quest: ${plural(s.dueToday, "task")} to finish.`,
            () => "With a great to-do list comes great responsibility.",
        ],
    },
    happy: {
        hint: "Nothing is late. Keep it that way.",
        lines: [
            () => "The Force is strong with this list.",
            () => "Keep calm and tick it off.",
            () => "Just keep ticking, just keep ticking.",
        ],
    },
    proud: {
        hint: "Everything here is completed.",
        lines: [
            () => "Mischief managed.",
            () => "Mission accomplished. Roll credits.",
            () => "All done. You shall pass… straight to the weekend.",
        ],
    },
};

/** The mascot and a caption that react to overdue, due-today and finished work. */
const MoodBanner = ({ tasks }) => {
    const s = summarizeTasks(tasks);
    const mood = s.overdue ? "stressed" : s.dueToday ? "focused" : s.open === 0 ? "proud" : "happy";
    const { hint, lines } = MOOD_LINES[mood];
    // A different caption each day, but stable while you work.
    const line = lines[Math.floor(Date.now() / 86400000) % lines.length](s);
    return (
        <div className="rounded-2xl px-4 py-3 mb-3 flex items-center gap-3 sm:gap-4" style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", color: "var(--text-primary)" }}>
            <ScribbleBuddy mood={mood} size={60} />
            <div className="min-w-0">
                <p className="doodle-text text-xl sm:text-2xl leading-tight">{line}</p>
                <p className="text-xs mt-1" style={{ color: "var(--text-tertiary)" }}>{hint}</p>
            </div>
        </div>
    );
};

/** Row of summary tiles above the task list: open, due today, overdue and progress. */
const SummaryTiles = ({ tasks }) => {
    const s = summarizeTasks(tasks);
    const pct = s.total ? Math.round((s.completed / s.total) * 100) : 0;
    const tiles = [
        { label: "Open", value: s.open, hint: `of ${s.total} total`, icon: CircleDot, tone: "var(--tone-blue)" },
        { label: "Due today", value: s.dueToday, hint: s.dueToday ? "Finish these first" : "Nothing due today", icon: CalendarClock, tone: "var(--tone-amber)" },
        { label: "Overdue", value: s.overdue, hint: s.overdue ? "Past the due date" : "All on schedule", icon: AlertTriangle, tone: "var(--tone-red)" },
    ];
    return (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4" role="group" aria-label="Task summary">
            {tiles.map(({ label, value, hint, icon: Icon, tone }) => (
                <div key={label} className="rounded-2xl p-4 min-w-0" style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)" }}>
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium truncate" style={{ color: "var(--text-tertiary)" }}>{label}</span>
                        <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ background: `color-mix(in srgb, ${tone} 15%, transparent)`, color: tone }}>
                            <Icon className="w-4 h-4" />
                        </span>
                    </div>
                    <p className="text-3xl font-bold mt-2 leading-none" style={{ color: value && label === "Overdue" ? tone : "var(--text-primary)" }}>{value}</p>
                    <p className="text-xs mt-2 truncate" style={{ color: "var(--text-tertiary)" }}>{hint}</p>
                </div>
            ))}
            <div className="rounded-2xl p-4 min-w-0" style={{ background: "var(--accent-secondary)", color: "#111827" }}>
                <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold truncate">Completed</span>
                    <span className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0" style={{ background: "rgba(17,24,39,0.12)" }}>
                        <CheckCircle2 className="w-4 h-4" />
                    </span>
                </div>
                <p className="text-3xl font-bold mt-2 leading-none">{s.completed}<span className="text-sm font-semibold ml-1.5">{pct}%</span></p>
                <div className="h-1.5 rounded-full mt-3 overflow-hidden" style={{ background: "rgba(17,24,39,0.15)" }} role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Tasks completed">
                    <div className="h-full rounded-full" style={{ width: `${pct}%`, background: "#111827" }} />
                </div>
            </div>
        </div>
    );
};

/**
 * Shared list/grid view for My Tasks and Team Tasks.
 * `tasks` is the already-scoped set; filtering by status, assignee and search happens here.
 */
const TaskBoard = ({ title, subtitle, tasks, showAssignee = false, emptyText }) => {
    const navigate = useNavigate();
    const { currentWorkspace, workspaces, loading: workspaceLoading, taskLoading } = useWorkspace();
    const { openCreate, canEdit } = useTaskActions();
    const [searchParams, setSearchParams] = useSearchParams();

    const [viewMode, setViewMode] = useState(() => {
        try { return localStorage.getItem("taskViewMode") || "list"; } catch { return "list"; }
    });
    const [filterStatus, setFilterStatus] = useState("all");
    const [filterAssignee, setFilterAssignee] = useState("all");
    const search = searchParams.get("q") || "";

    const setSearch = (value) => {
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

    const filtered = tasks.filter((task) =>
        (filterStatus === "all" || getStatus(task.status).value === filterStatus) &&
        (filterAssignee === "all" || (filterAssignee === "none" ? !task.assignedTo : task.assignedTo?.id === filterAssignee)) &&
        taskMatchesSearch(task, search)
    );

    const hasFilters = filterStatus !== "all" || filterAssignee !== "all" || !!search;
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
                mood="sleepy"
                title="So quiet you can hear a scribble drop."
                text={emptyText}
                actions={<button onClick={openCreate} className="px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-2" style={primaryBtn}><Plus className="w-4 h-4" /> New task</button>}
            />
        );
    } else if (viewMode === "list") {
        content = (
            <div className="rounded-xl" style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)" }}>
                <div
                    className={`hidden md:grid gap-3 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide rounded-t-xl ${showAssignee ? "grid-cols-[minmax(0,1fr)_140px_130px_90px_120px_36px]" : "grid-cols-[minmax(0,1fr)_130px_90px_120px_36px]"}`}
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
                            <div className={`hidden md:grid gap-3 px-4 py-3 items-center ${showAssignee ? "grid-cols-[minmax(0,1fr)_140px_130px_90px_120px_36px]" : "grid-cols-[minmax(0,1fr)_130px_90px_120px_36px]"}`}>
                                <div className="min-w-0"><TaskTitle task={task} /></div>
                                {showAssignee && <div className="min-w-0"><PersonChip person={task.assignedTo} /></div>}
                                <div><StatusMenu task={task} editable={canEdit(task)} /></div>
                                <div><PriorityTag value={task.priority} /></div>
                                <div><DueTag task={task} /></div>
                                <div className="flex justify-end"><TaskMenu task={task} /></div>
                            </div>
                            {/* Mobile row */}
                            <div className="md:hidden px-4 py-3">
                                <div className="flex items-start gap-2">
                                    <div className="flex-1 min-w-0"><TaskTitle task={task} /></div>
                                    <TaskMenu task={task} />
                                </div>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 mt-2">
                                    <StatusMenu task={task} editable={canEdit(task)} />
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
                            <StatusMenu task={task} editable={canEdit(task)} />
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
            <div className="flex items-start justify-between gap-3 mb-4">
                <div className="min-w-0">
                    <h1 className="text-xl sm:text-2xl font-bold truncate" style={{ color: "var(--text-primary)" }}>{title}</h1>
                    <p className="text-xs sm:text-sm mt-0.5 truncate" style={{ color: "var(--text-tertiary)" }}>{subtitle}</p>
                </div>
                {currentWorkspace && (
                    <button onClick={openCreate} className="px-3 sm:px-4 py-2 rounded-lg text-sm font-semibold flex items-center gap-1.5 shrink-0 hover:opacity-90" style={primaryBtn}>
                        <Plus className="w-4 h-4" /> New task
                    </button>
                )}
            </div>

            {currentWorkspace && !loading && tasks.length > 0 && (
                <>
                    <MoodBanner tasks={tasks} />
                    <SummaryTiles tasks={tasks} />
                </>
            )}

            {currentWorkspace && (
                <div className="rounded-lg p-2.5 sm:p-3 mb-4 flex flex-wrap items-center gap-2" style={{ background: "var(--bg-primary)", border: "1px solid var(--border-primary)" }}>
                    <div className="flex items-center gap-0.5 rounded-md p-0.5" style={{ background: "var(--bg-tertiary)" }} role="group" aria-label="View">
                        {[{ mode: "list", icon: List, label: "List view" }, { mode: "grid", icon: LayoutGrid, label: "Card view" }].map(({ mode, icon: Icon, label }) => (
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
                            <select value={filterAssignee} onChange={(e) => setFilterAssignee(e.target.value)} aria-label="Filter by assignee" className="pl-3 pr-7 py-1.5 text-sm rounded-lg appearance-none cursor-pointer focus:outline-none" style={selectStyle}>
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
                            className="w-full pl-8 pr-8 py-1.5 text-sm rounded-lg focus:outline-none"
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
