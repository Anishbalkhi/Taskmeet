// Single source of truth for how task status, priority, due dates and people are displayed.

export const STATUS_OPTIONS = [
    { value: "Todo", label: "To Do", color: "#6b7280", text: "var(--tone-gray)", bg: "rgba(107,114,128,0.12)", border: "rgba(107,114,128,0.35)" },
    { value: "InProgress", label: "In Progress", color: "#2563eb", text: "var(--tone-blue)", bg: "rgba(59,130,246,0.12)", border: "rgba(59,130,246,0.35)" },
    { value: "Blocked", label: "Blocked", color: "#dc2626", text: "var(--tone-red)", bg: "rgba(239,68,68,0.12)", border: "rgba(239,68,68,0.35)" },
    { value: "Completed", label: "Completed", color: "#16a34a", text: "var(--tone-green)", bg: "rgba(34,197,94,0.12)", border: "rgba(34,197,94,0.35)" },
];

export const PRIORITY_OPTIONS = [
    { value: "High", label: "High", color: "#ef4444", text: "var(--tone-red)" },
    { value: "Medium", label: "Medium", color: "#f59e0b", text: "var(--tone-amber)" },
    { value: "Low", label: "Low", color: "#6b7280", text: "var(--text-tertiary)" },
];

export const getStatus = (value) =>
    STATUS_OPTIONS.find((s) => s.value.toLowerCase() === String(value || "Todo").toLowerCase()) || STATUS_OPTIONS[0];

export const getPriority = (value) =>
    PRIORITY_OPTIONS.find((p) => p.value.toLowerCase() === String(value || "").toLowerCase()) || PRIORITY_OPTIONS[1];

export const statusStyle = (value) => {
    const s = getStatus(value);
    return { background: s.bg, color: s.text, border: `1px solid ${s.border}` };
};

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());

// Due dates are stored as UTC midnight; read them back as the same calendar date locally.
const toLocalDate = (value) => {
    const d = new Date(value);
    return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
};

/** Returns { label, tone } where tone is "overdue" | "soon" | "normal" | "done". */
export const describeDueDate = (dueDate, status) => {
    if (!dueDate) return null;
    const due = toLocalDate(dueDate);
    const days = Math.round((startOfDay(due) - startOfDay(new Date())) / 86400000);
    const done = getStatus(status).value === "Completed";

    let label;
    if (days === 0) label = "Today";
    else if (days === 1) label = "Tomorrow";
    else if (days < 0 && !done) label = days === -1 ? "1 day overdue" : `${-days} days overdue`;
    else if (days > 0 && days < 7) label = due.toLocaleDateString("en-US", { weekday: "short" });
    else label = due.toLocaleDateString("en-US", { month: "short", day: "numeric" });

    const tone = done ? "done" : days < 0 ? "overdue" : days <= 1 ? "soon" : "normal";
    return { label, tone, fullDate: due.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" }) };
};

/** Counts for the summary tiles: open, due today, overdue and completed. */
export const summarizeTasks = (tasks = []) => {
    const today = startOfDay(new Date());
    const summary = { total: tasks.length, open: 0, dueToday: 0, overdue: 0, completed: 0 };
    tasks.forEach((task) => {
        if (getStatus(task.status).value === "Completed") { summary.completed += 1; return; }
        summary.open += 1;
        if (!task.dueDate) return;
        const days = Math.round((startOfDay(toLocalDate(task.dueDate)) - today) / 86400000);
        if (days === 0) summary.dueToday += 1;
        else if (days < 0) summary.overdue += 1;
    });
    return summary;
};

export const DUE_TONE_COLORS = {
    overdue: "var(--tone-red)",
    soon: "var(--tone-amber)",
    normal: "var(--text-tertiary)",
    done: "var(--text-muted)",
};

/** "YYYY-MM-DD" for <input type="date"> from a stored due date. */
export const toDateInputValue = (dueDate) => {
    if (!dueDate) return "";
    const d = toLocalDate(dueDate);
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const AVATAR_COLORS = ["#6366f1", "#0ea5e9", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6"];

export const avatarColor = (seed = "") => {
    let hash = 0;
    for (const ch of String(seed)) hash = (hash * 31 + ch.charCodeAt(0)) | 0;
    return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
};

export const initials = (name = "") => {
    const parts = String(name).trim().split(/[\s@._-]+/).filter(Boolean);
    if (parts.length === 0) return "?";
    return (parts[0][0] + (parts[1]?.[0] || "")).toUpperCase();
};

export const taskMatchesSearch = (task, query) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return [task.title, task.description, task.assignedTo?.name, task.assignedTo?.email]
        .some((field) => field && String(field).toLowerCase().includes(q));
};
