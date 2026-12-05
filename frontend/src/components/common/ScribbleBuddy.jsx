import { useMemo } from "react";

// MeetTask's doodle mascot: a hand-scribbled ball of yarn whose mood follows your task list.
const MOODS = {
    happy: { color: "#38bdf8", limb: "#0ea5e9", arms: "down" },
    focused: { color: "#f59e0b", limb: "#d97706", arms: "down" },
    stressed: { color: "#f43f5e", limb: "#e11d48", arms: "up" },
    proud: { color: "#84cc16", limb: "#65a30d", arms: "up" },
    sleepy: { color: "#a78bfa", limb: "#8b5cf6", arms: "down" },
    lost: { color: "#38bdf8", limb: "#0ea5e9", arms: "up" },
};

const INK = "#111827";

// Small seeded random generator so the scribble is the same on every render.
const seeded = (seed) => () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
};

/** A tangled, pen-like loop around (cx, cy). */
const scribblePath = (seed, cx, cy, rx, ry, loops) => {
    const rand = seeded(seed);
    const perLoop = 9;
    const points = [];
    for (let i = 0; i <= loops * perLoop; i++) {
        const angle = (i / perLoop) * Math.PI * 2 + rand() * 0.5;
        // The first two loops hug the edge to give the ball its outline; the rest tangle inside.
        const reach = i < perLoop * 2 ? 0.88 + rand() * 0.12 : 0.4 + rand() * 0.6;
        points.push([cx + Math.cos(angle) * rx * reach, cy + Math.sin(angle) * ry * reach]);
    }
    const f = (n) => n.toFixed(1);
    let d = `M${f(points[0][0])} ${f(points[0][1])}`;
    for (let i = 1; i < points.length - 1; i++) {
        const midX = (points[i][0] + points[i + 1][0]) / 2;
        const midY = (points[i][1] + points[i + 1][1]) / 2;
        d += ` Q${f(points[i][0])} ${f(points[i][1])} ${f(midX)} ${f(midY)}`;
    }
    return d;
};

const Eyes = ({ mood }) => {
    if (mood === "sleepy") {
        return (
            <g fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round">
                <path d="M45 61 Q51 66 57 61" />
                <path d="M63 61 Q69 66 75 61" />
            </g>
        );
    }
    const pupil = { happy: [0, 0.5], focused: [1.5, 1.5], stressed: [0, 0], proud: [0, -1], lost: [-1.5, -1] }[mood] || [0, 0];
    const pupilSize = mood === "stressed" ? 1.6 : 2.5;
    return (
        <g>
            {[51, 69].map((x) => (
                <g key={x}>
                    <circle cx={x} cy="60" r="6.5" fill="#fff" stroke={INK} strokeWidth="1.4" />
                    <circle cx={x + pupil[0]} cy={60 + pupil[1]} r={pupilSize} fill={INK} />
                </g>
            ))}
            {(mood === "stressed" || mood === "focused") && (
                <g stroke={INK} strokeWidth="2" strokeLinecap="round">
                    <path d={mood === "stressed" ? "M44 49 L56 52" : "M45 51 L57 50"} />
                    <path d={mood === "stressed" ? "M76 49 L64 52" : "M75 51 L63 50"} />
                </g>
            )}
        </g>
    );
};

const Mouth = ({ mood }) => {
    switch (mood) {
        case "stressed":
            return (
                <g>
                    <ellipse cx="60" cy="80" rx="5.5" ry="8.5" fill="#9f1239" stroke={INK} strokeWidth="1.2" />
                    <ellipse cx="60" cy="85" rx="3" ry="2.6" fill="#fb7185" />
                </g>
            );
        case "proud":
            return <path d="M50 73 Q60 88 70 73 Z" fill="#9f1239" stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />;
        case "focused":
            return <path d="M53 77 L67 76" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />;
        case "sleepy":
            return <circle cx="60" cy="77" r="2.6" fill="none" stroke={INK} strokeWidth="1.8" />;
        case "lost":
            return <path d="M53 79 Q60 73 67 79" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />;
        default:
            return <path d="M52 74 Q60 83 68 74" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />;
    }
};

/**
 * mood: happy | focused | stressed | proud | sleepy | lost
 * Decorative by default; pass `label` to describe it to screen readers.
 * `color` and `limb` override the mood colours (e.g. a white scribble on a coloured card).
 */
const ScribbleBuddy = ({ mood = "happy", size = 72, label, className = "", color, limb }) => {
    const base = MOODS[mood] || MOODS.happy;
    const cfg = { ...base, color: color || base.color, limb: limb || color || base.limb };
    const body = useMemo(() => scribblePath(7, 60, 68, 35, 32, 15), []);
    const cloud = useMemo(() => scribblePath(3, 60, 16, 13, 9, 6), []);
    const armsUp = cfg.arms === "up";

    return (
        <svg
            viewBox="0 0 120 130"
            width={size}
            height={size * (130 / 120)}
            className={`shrink-0 ${mood === "stressed" ? "buddy-shake" : "buddy-bob"} ${className}`}
            style={{ maxWidth: "none" }}
            role={label ? "img" : undefined}
            aria-label={label}
            aria-hidden={label ? undefined : true}
        >
            <ellipse cx="60" cy="122" rx="30" ry="4" fill="currentColor" opacity="0.12" />

            {/* legs and arms */}
            <g fill="none" stroke={cfg.limb} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M50 96 L47 117 L40 119" />
                <path d="M70 96 L73 117 L80 119" />
                {armsUp ? (
                    <>
                        <path d="M30 58 L18 36" />
                        <path d="M90 58 L102 36" />
                    </>
                ) : (
                    <>
                        <path d="M28 72 L15 90" />
                        <path d="M92 72 L105 90" />
                    </>
                )}
            </g>

            {/* the scribbled body */}
            <ellipse cx="60" cy="68" rx="31" ry="28" fill={cfg.color} opacity="0.22" />
            <path d={body} fill="none" stroke={cfg.color} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />

            <Eyes mood={mood} />
            <Mouth mood={mood} />

            {mood === "stressed" && <path d={cloud} fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />}
            {mood === "sleepy" && (
                <g className="doodle-text" fill="currentColor" fontSize="15">
                    <text x="88" y="38">z</text>
                    <text x="98" y="24" fontSize="19">z</text>
                </g>
            )}
            {mood === "lost" && <text x="52" y="26" className="doodle-text" fill="currentColor" fontSize="24">?</text>}
            {mood === "proud" && (
                <g stroke={cfg.color} strokeWidth="2.4" strokeLinecap="round">
                    <path d="M10 22 L14 28" /><path d="M110 22 L106 28" /><path d="M60 10 L60 18" />
                </g>
            )}
        </svg>
    );
};

export default ScribbleBuddy;
