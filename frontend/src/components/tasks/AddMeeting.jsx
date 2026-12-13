import { useEffect, useRef, useState } from "react";
import { FileText, ChevronDown, Radio, Mic, Plus } from "lucide-react";

const primaryBtn = { background: "var(--accent-primary)", color: "var(--text-inverse)" };

const WAYS = [
    { key: "notes", icon: FileText, title: "Paste notes", detail: "Type or paste what was said" },
    { key: "upload", icon: Mic, title: "Upload a recording", detail: "An audio or video file of the meeting" },
    { key: "live", icon: Radio, title: "Listen live", detail: "MeetTask writes it down while you talk" },
];

// The three ways a meeting gets into MeetTask, behind one button. Used on the Meetings list and on a meeting's own page.
const AddMeeting = ({ onPick, align = "right" }) => {
    const [open, setOpen] = useState(false);
    const box = useRef(null);
    const button = useRef(null);

    useEffect(() => {
        if (!open) return undefined;
        const outside = (event) => { if (!box.current?.contains(event.target)) setOpen(false); };
        const escape = (event) => { if (event.key === "Escape") { setOpen(false); button.current?.focus(); } };
        document.addEventListener("mousedown", outside);
        document.addEventListener("keydown", escape);
        return () => { document.removeEventListener("mousedown", outside); document.removeEventListener("keydown", escape); };
    }, [open]);

    return (
        <div ref={box} className="relative inline-block text-left">
            <button ref={button} type="button" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} className="px-3 sm:px-4 py-2 rounded-lg text-sm font-semibold inline-flex items-center gap-1.5 hover:opacity-90" style={primaryBtn}>
                <Plus className="w-4 h-4" /> Add a meeting <ChevronDown className="w-4 h-4" />
            </button>
            {open && (
                <div role="menu" aria-label="How to add a meeting" className={`absolute z-30 mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-xl p-1.5 shadow-lg ${align === "right" ? "right-0" : "left-1/2 -translate-x-1/2"}`} style={{ background: "var(--card-bg)", border: "1px solid var(--card-border)" }}>
                    {WAYS.map((way, index) => (
                        <button key={way.key} type="button" role="menuitem" autoFocus={index === 0} onClick={() => { setOpen(false); onPick(way.key); }} className="w-full text-left px-3 py-2.5 rounded-lg flex items-start gap-3 hover:bg-[var(--bg-hover)] focus-visible:bg-[var(--bg-hover)] focus:outline-none">
                            <way.icon className="w-4 h-4 mt-0.5 shrink-0" style={{ color: "var(--text-secondary)" }} />
                            <span className="min-w-0">
                                <span className="block text-sm font-semibold" style={{ color: "var(--text-primary)" }}>{way.title}</span>
                                <span className="block text-xs" style={{ color: "var(--text-tertiary)" }}>{way.detail}</span>
                            </span>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
};

export default AddMeeting;
