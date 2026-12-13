import { useEffect, useState } from "react";
import { CalendarDays, Check, Loader2, Plus, Repeat, Video } from "lucide-react";
import { getCalendar, connectCalendar, disconnectCalendar } from "../../api/calendarApi";
import { useFeedback } from "../common/Feedback";

const card = { background: "var(--card-bg)", border: "1px solid var(--card-border)" };
const primaryBtn = { background: "var(--accent-primary)", color: "var(--text-inverse)" };
const quietBtn = { border: "1px solid var(--border-primary)", color: "var(--text-secondary)" };

const when = (iso) => new Date(iso).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

const HOW_TO = [
    { name: "Google Calendar", steps: "Settings, pick your calendar on the left, Integrate calendar, then copy \"Secret address in iCal format\"." },
    { name: "Outlook", steps: "Settings, Calendar, Shared calendars, Publish a calendar, then copy the ICS link." },
    { name: "iCloud", steps: "In Calendar, click the share icon next to the calendar, turn on Public Calendar, then copy the link." },
];

/**
 * Meetings from the person's own calendar, so notes can be added to one in a click.
 * `meetings` are the meetings already saved in this workspace, used to mark which ones have notes.
 * onAddNotes(event) opens the notes pop-up for that calendar meeting.
 */
const CalendarPanel = ({ meetings, onAddNotes }) => {
    const { toast, confirm } = useFeedback();
    const [calendar, setCalendar] = useState(null); // null while loading
    const [url, setUrl] = useState("");
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [showAll, setShowAll] = useState(false);

    const [again, setAgain] = useState(0);
    useEffect(() => {
        let cancelled = false;
        getCalendar()
            .then((res) => !cancelled && setCalendar(res.data.data))
            .catch(() => !cancelled && setCalendar({ connected: false, events: [], unavailable: true }));
        return () => { cancelled = true; };
    }, [again]);

    if (!calendar) return null;
    // Said out loud: a panel that just vanishes looks like the calendar was disconnected
    if (calendar.unavailable) {
        return (
            <div role="alert" className="rounded-xl p-4 mb-4 text-sm flex flex-wrap items-center justify-between gap-3" style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)", color: "var(--text-secondary)" }}>
                <span>Your calendar could not be loaded just now.</span>
                <button type="button" onClick={() => { setCalendar(null); setAgain((n) => n + 1); }} className="px-3 py-1.5 rounded-lg text-xs font-semibold" style={quietBtn}>Try again</button>
            </div>
        );
    }

    const connect = async (e) => {
        e.preventDefault();
        if (!url.trim() || saving) return;
        setSaving(true);
        setError("");
        try {
            const res = await connectCalendar(url.trim());
            setCalendar(res.data.data);
            setUrl("");
            toast("Calendar connected");
        } catch (err) {
            setError(err.response?.data?.message || "Could not connect that calendar. Please try again.");
        } finally {
            setSaving(false);
        }
    };

    const disconnect = async () => {
        const ok = await confirm({
            title: "Disconnect your calendar?",
            message: "MeetTask forgets the calendar link. Meetings and tasks you already saved stay as they are.",
            confirmLabel: "Disconnect",
        });
        if (!ok) return;
        try {
            const res = await disconnectCalendar();
            setCalendar(res.data.data);
            toast("Calendar disconnected");
        } catch {
            toast("Could not disconnect the calendar. Please try again.", "error");
        }
    };

    if (!calendar.connected) {
        return (
            <section className="rounded-lg p-4 sm:p-5 mb-4" style={card} aria-labelledby="calendar-heading">
                <h4 id="calendar-heading" className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
                    <CalendarDays className="w-4 h-4" /> Connect your calendar
                </h4>
                <p className="text-xs mt-1 leading-relaxed" style={{ color: "var(--text-tertiary)" }}>
                    Paste your calendar's private link and your meetings are listed here, ready for notes. Only you see them.
                </p>
                <form onSubmit={connect} className="flex flex-wrap sm:flex-nowrap gap-2 mt-3">
                    <label htmlFor="calendar-url" className="sr-only">Calendar link</label>
                    <input
                        id="calendar-url"
                        type="url"
                        value={url}
                        onChange={(e) => setUrl(e.target.value)}
                        maxLength={2000}
                        autoComplete="off"
                        placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
                        className="flex-1 min-w-0 w-full rounded-lg px-3 py-2 text-sm focus:outline-none"
                        style={{ background: "var(--input-bg)", border: "1px solid var(--input-border)", color: "var(--text-primary)" }}
                    />
                    <button type="submit" disabled={saving || !url.trim()} className="px-4 py-2 rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 shrink-0 disabled:opacity-50 w-full sm:w-auto" style={primaryBtn}>
                        {saving && <Loader2 className="w-4 h-4 animate-spin" />} {saving ? "Checking…" : "Connect"}
                    </button>
                </form>
                {error && <p role="alert" className="text-sm mt-3" style={{ color: "var(--tone-red)" }}>{error}</p>}
                <details className="mt-3">
                    <summary className="text-xs cursor-pointer underline underline-offset-2" style={{ color: "var(--text-secondary)" }}>Where do I find the link?</summary>
                    <ul className="mt-2 space-y-1.5">
                        {HOW_TO.map((item) => (
                            <li key={item.name} className="text-xs leading-relaxed" style={{ color: "var(--text-tertiary)" }}>
                                <span className="font-semibold" style={{ color: "var(--text-secondary)" }}>{item.name}:</span> {item.steps}
                            </li>
                        ))}
                    </ul>
                    <p className="text-xs mt-2 leading-relaxed" style={{ color: "var(--text-muted)" }}>
                        Anyone holding this link can read your calendar, so treat it like a password. MeetTask keeps it on your account, reads only meeting names and times, and never shows it again.
                    </p>
                </details>
            </section>
        );
    }

    const now = Date.now();
    const events = calendar.events || [];

    // A calendar meeting has notes when a saved meeting of the same name was added after it started
    // and before the next one of that name
    const hasNotes = (event) => {
        const key = event.title.trim().toLowerCase();
        const start = new Date(event.start).getTime();
        const next = events.find((e) => e.title.trim().toLowerCase() === key && new Date(e.start).getTime() > start);
        const until = next ? new Date(next.start).getTime() : Infinity;
        return (meetings || []).some((m) => {
            const added = new Date(m.created_at).getTime();
            return m.title.trim().toLowerCase() === key && added >= start && added < until;
        });
    };

    const past = events.filter((e) => new Date(e.start).getTime() <= now).reverse();
    const upcoming = events.filter((e) => new Date(e.start).getTime() > now);
    const shownPast = showAll ? past : past.slice(0, 5);

    return (
        <section className="rounded-lg p-4 sm:p-5 mb-4" style={card} aria-labelledby="calendar-heading">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h4 id="calendar-heading" className="text-sm font-semibold flex items-center gap-2" style={{ color: "var(--text-primary)" }}>
                        <CalendarDays className="w-4 h-4" /> From your calendar
                    </h4>
                    <p className="text-xs mt-0.5" style={{ color: "var(--text-muted)" }}>
                        The last {calendar.daysBack} days and the next {calendar.daysAhead}. Only you see this list.
                    </p>
                </div>
                <button type="button" onClick={disconnect} className="text-xs underline underline-offset-2 shrink-0" style={{ color: "var(--text-tertiary)" }}>Disconnect</button>
            </div>

            {calendar.problem && <p role="alert" className="text-sm mt-3" style={{ color: "var(--tone-red)" }}>{calendar.problem}</p>}

            {!calendar.problem && events.length === 0 && (
                <p className="text-sm mt-3" style={{ color: "var(--text-tertiary)" }}>No meetings in your calendar for these three weeks.</p>
            )}

            {past.length > 0 && (
                <>
                    <p className="text-xs font-semibold mt-4 mb-1" style={{ color: "var(--text-secondary)" }}>Already happened</p>
                    <ul>
                        {shownPast.map((event, index) => {
                            const done = hasNotes(event);
                            return (
                                <li key={event.id} className="flex items-center gap-3 py-2.5" style={{ borderTop: index ? "1px solid var(--border-primary)" : "none" }}>
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-medium truncate" style={{ color: "var(--text-primary)" }}>{event.title}</p>
                                        <p className="text-xs mt-0.5 flex items-center gap-1.5" style={{ color: "var(--text-tertiary)" }}>
                                            {when(event.start)}{event.recurring && <><Repeat className="w-3 h-3" aria-hidden="true" /><span>Repeats</span></>}
                                        </p>
                                    </div>
                                    {done ? (
                                        <span className="text-xs font-medium inline-flex items-center gap-1 shrink-0" style={{ color: "var(--tone-green)" }}><Check className="w-3.5 h-3.5" /> Notes added</span>
                                    ) : (
                                        <button type="button" onClick={() => onAddNotes(event)} className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 shrink-0" style={quietBtn}>
                                            <Plus className="w-3.5 h-3.5" /> Add notes
                                        </button>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                    {past.length > 5 && (
                        <button type="button" onClick={() => setShowAll((v) => !v)} className="text-xs underline underline-offset-2 mt-1" style={{ color: "var(--text-secondary)" }}>
                            {showAll ? "Show fewer" : `Show all ${past.length}`}
                        </button>
                    )}
                </>
            )}

            {upcoming.length > 0 && (
                <>
                    <p className="text-xs font-semibold mt-4 mb-1" style={{ color: "var(--text-secondary)" }}>Coming up</p>
                    <ul>
                        {upcoming.slice(0, 5).map((event, index) => (
                            <li key={event.id} className="flex items-center gap-3 py-2" style={{ borderTop: index ? "1px solid var(--border-primary)" : "none" }}>
                                <p className="flex-1 min-w-0 text-sm truncate" style={{ color: "var(--text-secondary)" }}>{event.title}</p>
                                <p className="text-xs shrink-0" style={{ color: "var(--text-tertiary)" }}>{when(event.start)}</p>
                                {event.join && (
                                    <a href={event.join} target="_blank" rel="noopener noreferrer" aria-label={`Join ${event.title}`} className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1 shrink-0" style={quietBtn}>
                                        <Video className="w-3.5 h-3.5" aria-hidden="true" /> Join
                                    </a>
                                )}
                            </li>
                        ))}
                    </ul>
                    {upcoming.length > 5 && <p className="text-xs mt-1" style={{ color: "var(--text-muted)" }}>and {upcoming.length - 5} more this week</p>}
                </>
            )}
        </section>
    );
};

export default CalendarPanel;
