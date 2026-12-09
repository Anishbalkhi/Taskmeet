import { useState } from "react";
import { Check, Clock, Loader2 } from "lucide-react";
import { useTaskActions } from "../../context/TaskActionsContext";
import { describeDueDate } from "./taskMeta";

const card = { background: "var(--card-bg)", border: "1px solid var(--card-border)" };
const primaryBtn = { background: "var(--accent-primary)", color: "var(--text-inverse)" };
const quietBtn = { border: "1px solid var(--border-primary)", color: "var(--text-secondary)" };
const DAY_MS = 24 * 60 * 60 * 1000;

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Why this task is being asked about, in a few words
const reason = (task) => {
    // Same wording and day count as the task card, which reads the due date as a calendar date
    const due = describeDueDate(task.dueDate, task.status);
    if (due?.tone === "overdue") return { text: due.label, late: true };
    const quiet = Math.floor((Date.now() - new Date(task.updated_at || task.created_at)) / DAY_MS);
    return { text: `No change for ${plural(quiet, "day")}`, late: false };
};

/**
 * Open tasks that are overdue or have gone quiet, each with a one-click answer.
 * Meeting scores only mean something when finished work is marked done, so this asks.
 */
const StaleTasks = ({ tasks }) => {
    const { changeStatus, confirmOpen } = useTaskActions();
    const [busyId, setBusyId] = useState(null);
    const [showAll, setShowAll] = useState(false);

    const stale = (tasks || []).filter((task) => task.needsCheck);
    if (stale.length === 0) return null;
    const shown = showAll ? stale : stale.slice(0, 4);

    const answer = async (task, action) => {
        setBusyId(task.id);
        await action(task);
        setBusyId(null);
    };

    return (
        <section className="rounded-lg p-4 sm:p-5 mb-4" style={card} aria-labelledby="stale-heading">
            <h2 id="stale-heading" className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
                <Clock className="w-4 h-4" /> Still open? <span className="font-normal" style={{ color: "var(--text-muted)" }}>({stale.length})</span>
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "var(--text-tertiary)" }}>
                These are overdue or have not moved for a week. Mark what is finished, so your meeting scores stay true.
            </p>
            <ul className="mt-2">
                {shown.map((task, index) => {
                    const why = reason(task);
                    const busy = busyId === task.id;
                    return (
                        <li key={task.id} className="flex flex-wrap sm:flex-nowrap items-center gap-x-3 gap-y-2 py-2.5" style={{ borderTop: index ? "1px solid var(--border-primary)" : "none" }}>
                            <div className="flex-1 min-w-[12rem]">
                                <p className="text-sm font-medium truncate" style={{ color: "var(--text-primary)" }}>{task.title}</p>
                                <p className="text-xs mt-0.5 truncate" style={{ color: "var(--text-tertiary)" }}>
                                    <span style={{ color: why.late ? "var(--tone-red)" : "var(--tone-amber)" }}>{why.text}</span>
                                    {task.meeting ? ` · from ${task.meeting.title}` : ""}
                                </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                {busy && <Loader2 className="w-4 h-4 animate-spin" style={{ color: "var(--text-muted)" }} />}
                                <button type="button" disabled={busy} onClick={() => answer(task, (t) => changeStatus(t, "Completed"))} className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 disabled:opacity-50" style={primaryBtn}>
                                    <Check className="w-3.5 h-3.5" /> Done
                                </button>
                                <button type="button" disabled={busy} onClick={() => answer(task, confirmOpen)} className="px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50" style={quietBtn}>
                                    Still on it
                                </button>
                            </div>
                        </li>
                    );
                })}
            </ul>
            {stale.length > 4 && (
                <button type="button" onClick={() => setShowAll((v) => !v)} className="text-xs underline underline-offset-2 mt-1" style={{ color: "var(--text-secondary)" }}>
                    {showAll ? "Show fewer" : `Show all ${stale.length}`}
                </button>
            )}
        </section>
    );
};

export default StaleTasks;
