import { getStatus } from "./taskMeta";

/** { total, done, open, percent } for a list of tasks. percent is null when there are no tasks. */
export const followThrough = (tasks = []) => {
    const total = tasks.length;
    const done = tasks.filter((t) => getStatus(t.status).value === "Completed").length;
    return { total, done, open: total - done, percent: total ? Math.round((done / total) * 100) : null };
};

export const formatMeetingDate = (value) =>
    new Date(value).toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short", year: "numeric" });

/** Circular progress ring with the percentage in the middle. */
// How each verdict on a repeating meeting is labelled and coloured
export const VERDICTS = {
    keep: { label: "Keep", color: "var(--tone-green)" },
    fix: { label: "Fix", color: "var(--tone-amber)" },
    cancel: { label: "Cancel", color: "var(--tone-red)" },
    pending: { label: "Too early", color: "var(--text-muted)" },
};

/** Rubber-stamp style label for a repeating meeting's verdict. */
export const VerdictStamp = ({ verdict }) => {
    const meta = VERDICTS[verdict] || VERDICTS.pending;
    return <span className="retro-stamp" style={{ color: meta.color }}>{meta.label}</span>;
};

export const FollowThroughRing = ({ score, size = 72 }) => {
    const stroke = 7;
    const radius = (size - stroke) / 2;
    const circumference = 2 * Math.PI * radius;
    const percent = score.percent ?? 0;
    const complete = score.total > 0 && score.done === score.total;
    return (
        <div
            className="relative shrink-0"
            style={{ width: size, height: size }}
            role="img"
            aria-label={score.total ? `${percent}% of the tasks are done` : "No tasks linked"}
        >
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)" }} aria-hidden="true">
                <circle cx={size / 2} cy={size / 2} r={radius} fill="none" strokeWidth={stroke} style={{ stroke: "var(--border-primary)" }} />
                <circle
                    cx={size / 2}
                    cy={size / 2}
                    r={radius}
                    fill="none"
                    strokeWidth={stroke}
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={circumference * (1 - percent / 100)}
                    style={{ stroke: complete ? "var(--tone-green)" : "var(--text-primary)", transition: "stroke-dashoffset 0.5s ease" }}
                />
            </svg>
            <span className="absolute inset-0 flex items-center justify-center text-sm font-semibold" style={{ color: complete ? "var(--tone-green)" : "var(--text-primary)" }} aria-hidden="true">
                {score.total ? `${percent}%` : "–"}
            </span>
        </div>
    );
};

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
                aria-label="How much got done"
            >
                <div className="h-full rounded-full" style={{ width: `${score.percent}%`, background: complete ? "var(--tone-green)" : "var(--text-primary)" }} />
            </div>
            <span className="text-xs font-medium whitespace-nowrap" style={{ color: complete ? "var(--tone-green)" : "var(--text-secondary)" }}>
                {score.done} of {score.total} done
            </span>
        </div>
    );
};
