import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { CheckCircle2, AlertCircle, Info, X, AlertTriangle } from "lucide-react";

const FeedbackContext = createContext(null);

const TOAST_STYLES = {
    success: { icon: CheckCircle2, color: "#16a34a" },
    error: { icon: AlertCircle, color: "#ef4444" },
    info: { icon: Info, color: "#3b82f6" },
};

/**
 * App-wide toasts (bottom-right, clear of the header) and a styled confirm dialog,
 * replacing window.alert / window.confirm and the per-page toast implementations.
 */
export const FeedbackProvider = ({ children }) => {
    const [toasts, setToasts] = useState([]);
    const [confirmState, setConfirmState] = useState(null);
    const nextId = useRef(0);

    const dismiss = useCallback((id) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    const toast = useCallback((message, type = "success") => {
        const id = ++nextId.current;
        setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
        setTimeout(() => dismiss(id), type === "error" ? 6000 : 3500);
    }, [dismiss]);

    const confirm = useCallback((options) => new Promise((resolve) => {
        setConfirmState({ ...options, resolve });
    }), []);

    const closeConfirm = (result) => {
        confirmState?.resolve(result);
        setConfirmState(null);
    };

    return (
        <FeedbackContext.Provider value={{ toast, confirm }}>
            {children}

            <div
                className="fixed bottom-20 md:bottom-6 right-4 left-4 sm:left-auto z-[10000] flex flex-col gap-2 items-end pointer-events-none"
                aria-live="polite"
                role="status"
            >
                <AnimatePresence>
                    {toasts.map((t) => {
                        const { icon: Icon, color } = TOAST_STYLES[t.type] || TOAST_STYLES.info;
                        return (
                            <motion.div
                                key={t.id}
                                initial={{ opacity: 0, y: 12 }}
                                animate={{ opacity: 1, y: 0 }}
                                exit={{ opacity: 0, x: 24 }}
                                transition={{ duration: 0.15 }}
                                className="pointer-events-auto w-full sm:w-auto sm:min-w-[280px] sm:max-w-sm flex items-start gap-3 px-4 py-3 rounded-xl text-sm"
                                style={{
                                    background: "var(--bg-elevated)",
                                    border: "1px solid var(--border-primary)",
                                    borderLeft: `3px solid ${color}`,
                                    boxShadow: "var(--shadow-xl)",
                                    color: "var(--text-primary)",
                                }}
                            >
                                <Icon className="w-4 h-4 mt-0.5 shrink-0" style={{ color }} />
                                <span className="flex-1">{t.message}</span>
                                <button
                                    onClick={() => dismiss(t.id)}
                                    aria-label="Dismiss notification"
                                    className="shrink-0 rounded p-0.5"
                                    style={{ color: "var(--text-muted)" }}
                                >
                                    <X className="w-3.5 h-3.5" />
                                </button>
                            </motion.div>
                        );
                    })}
                </AnimatePresence>
            </div>

            <ConfirmDialog state={confirmState} onClose={closeConfirm} />
        </FeedbackContext.Provider>
    );
};

const ConfirmDialog = ({ state, onClose }) => {
    const confirmRef = useRef(null);
    const cancelRef = useRef(null);

    useEffect(() => {
        if (!state) return;
        // For destructive actions, focus Cancel so a stray Enter doesn't delete anything
        (state.danger ? cancelRef : confirmRef).current?.focus();
        const onKey = (e) => { if (e.key === "Escape") onClose(false); };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [state, onClose]);

    return (
        <AnimatePresence>
            {state && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.12 }}
                    className="fixed inset-0 z-[10001] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
                    onClick={() => onClose(false)}
                >
                    <motion.div
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="confirm-title"
                        initial={{ scale: 0.96, y: 8 }}
                        animate={{ scale: 1, y: 0 }}
                        exit={{ scale: 0.96, y: 8 }}
                        transition={{ duration: 0.15 }}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-sm rounded-2xl p-5"
                        style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-primary)", boxShadow: "var(--shadow-xl)" }}
                    >
                        <div className="flex items-start gap-3 mb-5">
                            {state.danger && (
                                <div className="w-9 h-9 rounded-full flex items-center justify-center shrink-0" style={{ background: "rgba(239,68,68,0.12)" }}>
                                    <AlertTriangle className="w-4.5 h-4.5" style={{ color: "#ef4444" }} />
                                </div>
                            )}
                            <div>
                                <h2 id="confirm-title" className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
                                    {state.title}
                                </h2>
                                {state.message && (
                                    <p className="text-sm mt-1" style={{ color: "var(--text-tertiary)" }}>{state.message}</p>
                                )}
                            </div>
                        </div>
                        <div className="flex justify-end gap-2">
                            <button
                                ref={cancelRef}
                                onClick={() => onClose(false)}
                                className="px-4 py-2 rounded-lg text-sm font-medium"
                                style={{ background: "var(--bg-hover)", color: "var(--text-secondary)" }}
                            >
                                Cancel
                            </button>
                            <button
                                ref={confirmRef}
                                onClick={() => onClose(true)}
                                className="px-4 py-2 rounded-lg text-sm font-semibold"
                                style={state.danger
                                    ? { background: "#ef4444", color: "#fff" }
                                    : { background: "var(--accent-primary)", color: "var(--text-inverse)" }}
                            >
                                {state.confirmLabel || "Confirm"}
                            </button>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export const useFeedback = () => useContext(FeedbackContext);
