import { getStatus } from "./taskMeta";

/** { total, done, open, percent } for a list of tasks. percent is null when there are no tasks. */
export const followThrough = (tasks = []) => {
    const total = tasks.length;
    const done = tasks.filter((t) => getStatus(t.status).value === "Completed").length;
    return { total, done, open: total - done, percent: total ? Math.round((done / total) * 100) : null };
};

export const formatMeetingDate = (value) =>
    new Date(value).toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

/** Thin progress line with "5 of 8 done" beside it. */
export const FollowThroughBar = ({ score, className = "" }) => {
    if (!score.total) {
        return <p className={`text-xs ${className}`} style={{ color: "var(--text-muted)" }}>No tasks linked</p>;
    }
    const complete = score.done === score.total;
    return (
        <div className={`flex items-center gap-3 ${className}`}>
            <div
                className="h-1 rounded-full flex-1 overflow-hidden"
                style={{ background: "var(--border-primary)" }}
                role="progressbar"
                aria-valuenow={score.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Follow-through"
            >
                <div className="h-full rounded-full" style={{ width: `${score.percent}%`, background: complete ? "var(--tone-green)" : "var(--text-primary)" }} />
            </div>
            <span className="text-xs font-medium whitespace-nowrap" style={{ color: complete ? "var(--tone-green)" : "var(--text-secondary)" }}>
                {score.done} of {score.total} done
            </span>
        </div>
    );
};
