import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Users, Calendar, Flag, Search, AlertCircle, Plus, Save, CircleDot, AlignLeft } from "lucide-react";
import { useWorkspace } from "../../context/WorkspaceContext";
import { getWorkspaceMembers } from "../../api/workspaceApi";
import { useAuth } from "../../context/AuthContext";
import usePermission from "../../hooks/usePermission";
import { STATUS_OPTIONS, PRIORITY_OPTIONS, toDateInputValue, avatarColor, initials } from "./taskMeta";

const MAX_DESC = 500;

const EMPTY_FORM = {
    title: "",
    description: "",
    priority: "Medium",
    status: "Todo",
    dueDate: "",
    assignedTo: "",
};

const formFromTask = (task) => task ? {
    title: task.title || "",
    description: task.description || "",
    priority: task.priority || "Medium",
    status: task.status || "Todo",
    dueDate: toDateInputValue(task.dueDate),
    assignedTo: task.assignedTo?.id || "",
} : EMPTY_FORM;

const Chip = ({ active, color, onClick, children }) => (
    <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors"
        style={active
            ? { background: color, color: "#fff", border: `1px solid ${color}` }
            : { background: "transparent", color: "var(--text-secondary)", border: "1px solid var(--border-primary)" }}
    >
        {children}
    </button>
);

const FieldRow = ({ icon: Icon, label, htmlFor, children }) => (
    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
        <label htmlFor={htmlFor} className="sm:w-28 text-sm font-medium shrink-0 flex items-center gap-1.5" style={{ color: "var(--text-tertiary)" }}>
            <Icon className="w-3.5 h-3.5" /> {label}
        </label>
        <div className="flex-1 min-w-0">{children}</div>
    </div>
);

const Avatar = ({ person, size = 28 }) => (
    <div
        className="rounded-full flex items-center justify-center text-white font-bold shrink-0"
        style={{ width: size, height: size, fontSize: size * 0.38, background: avatarColor(person.email || person.name) }}
    >
        {initials(person.name || person.email)}
    </div>
);

/** Create a task (no `task` prop) or edit one. `error` is shown inline above the footer. */
const TaskModal = ({ isOpen, task = null, meetingTitle = "", onClose, onSubmit, loading = false, error = "" }) => {
    const { currentWorkspace } = useWorkspace();
    const { user } = useAuth();
    const canAssignOthers = usePermission("assignTask");
    const isEdit = !!task;

    const [formData, setFormData] = useState(EMPTY_FORM);
    const [assigneeSearch, setAssigneeSearch] = useState("");
    const [showDescription, setShowDescription] = useState(false);
    const [showAssigneeDropdown, setShowAssigneeDropdown] = useState(false);
    const [teamMembers, setTeamMembers] = useState([]);
    const [loadingMembers, setLoadingMembers] = useState(false);
    const [titleError, setTitleError] = useState(false);

    const titleRef = useRef(null);
    const myId = String(user?.id || "");

    useEffect(() => {
        if (!isOpen) return;
        const initial = formFromTask(task);
        setFormData(initial);
        setShowDescription(!!initial.description);
        setAssigneeSearch("");
        setTitleError(false);
        setTimeout(() => titleRef.current?.focus(), 50);
    }, [isOpen, task]);

    useEffect(() => {
        if (!isOpen || !currentWorkspace) return;
        let cancelled = false;
        setLoadingMembers(true);
        getWorkspaceMembers(currentWorkspace.id)
            .then((res) => {
                if (cancelled) return;
                const members = (res.data.data || []).map((m) => ({
                    id: String(m.id || m._id),
                    name: m.name || m.email,
                    email: m.email,
                    role: m.role,
                    isCurrentUser: String(m.id || m._id) === myId || m.email === user?.email,
                }));
                members.sort((a, b) => b.isCurrentUser - a.isCurrentUser);
                setTeamMembers(members);
            })
            .catch(() => !cancelled && setTeamMembers([]))
            .finally(() => !cancelled && setLoadingMembers(false));
        return () => { cancelled = true; };
    }, [isOpen, currentWorkspace, myId, user?.email]);

    const filteredMembers = teamMembers.filter((m) =>
        m.name.toLowerCase().includes(assigneeSearch.toLowerCase()) ||
        m.email.toLowerCase().includes(assigneeSearch.toLowerCase())
    );
    const selectedMember = teamMembers.find((m) => m.id === String(formData.assignedTo))
        || (task?.assignedTo && String(task.assignedTo.id) === String(formData.assignedTo) ? { ...task.assignedTo, id: String(task.assignedTo.id) } : null);
    const me = teamMembers.find((m) => m.isCurrentUser);

    const setField = (name, value) => setFormData((prev) => ({ ...prev, [name]: value }));

    const handleSubmit = useCallback((e) => {
        if (e) e.preventDefault();
        if (loading) return;
        if (!formData.title.trim()) { setTitleError(true); titleRef.current?.focus(); return; }
        const all = {
            title: formData.title.trim(),
            description: formData.description,
            priority: formData.priority,
            status: formData.status,
            dueDate: formData.dueDate,
            assignedTo: formData.assignedTo || null,
        };
        if (!task) { onSubmit(all); return; }
        // Editing: send only what was changed here, so a teammate's newer change to another
        // field (a status they just set, a new assignee) is not put back to what this form opened with
        const opened = formFromTask(task);
        const before = { ...opened, title: opened.title.trim(), assignedTo: opened.assignedTo || null };
        onSubmit(Object.fromEntries(Object.entries(all).filter(([key, value]) => value !== before[key])));
    }, [formData, loading, onSubmit, task]);

    // While a save is on its way the form stays open, so a failure is seen and not lost
    const close = useCallback(() => { if (!loading) onClose(); }, [loading, onClose]);

    // Ctrl/Cmd+Enter submits, Escape closes
    useEffect(() => {
        if (!isOpen) return;
        const handler = (e) => {
            if (e.key === "Escape") close();
            else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") handleSubmit();
        };
        window.addEventListener("keydown", handler);
        return () => window.removeEventListener("keydown", handler);
    }, [isOpen, close, handleSubmit]);

    const inputStyle = {
        background: "var(--input-bg)",
        border: "1px solid var(--input-border)",
        color: "var(--text-primary)",
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.12 }}
                    className="fixed inset-0 z-[9000] flex items-end sm:items-center justify-center sm:p-4 bg-black/50 backdrop-blur-sm"
                    onClick={close}
                >
                    <motion.div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="task-modal-title"
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: 16 }}
                        transition={{ duration: 0.15 }}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full sm:max-w-2xl max-h-[92vh] overflow-hidden flex flex-col rounded-t-2xl sm:rounded-2xl"
                        style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-primary)", boxShadow: "var(--shadow-xl)" }}
                    >
                        {/* Header */}
                        <div className="px-5 sm:px-6 py-4 flex items-center justify-between shrink-0" style={{ borderBottom: "1px solid var(--border-primary)" }}>
                            <h2 id="task-modal-title" className="text-base font-semibold" style={{ color: "var(--text-primary)" }}>
                                {isEdit ? "Edit task" : "New task"}
                            </h2>
                            <div className="flex items-center gap-3">
                                <span className="text-xs max-sm:hidden block" style={{ color: "var(--text-muted)" }}>Ctrl+Enter to save · Esc to close</span>
                                <button onClick={close} aria-label="Close" className="p-1.5 rounded-lg transition-colors hover:bg-[var(--bg-hover)]" style={{ color: "var(--text-tertiary)" }}>
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                        </div>

                        {/* Body */}
                        <form id="task-form" onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
                            {!isEdit && meetingTitle && (
                                <p className="text-xs px-3 py-2 rounded-lg" style={{ background: "var(--bg-tertiary)", color: "var(--text-secondary)", overflowWrap: "anywhere" }}>
                                    This task will be added to the meeting "{meetingTitle}".
                                </p>
                            )}
                            <div>
                                <label htmlFor="task-title" className="sr-only">Task name</label>
                                <input
                                    id="task-title"
                                    ref={titleRef}
                                    type="text"
                                    value={formData.title}
                                    onChange={(e) => { setField("title", e.target.value); setTitleError(false); }}
                                    placeholder="Task name"
                                    autoComplete="off"
                                    aria-invalid={titleError}
                                    className="w-full text-xl font-semibold bg-transparent focus:outline-none pb-2 border-b transition-colors"
                                    style={{ color: "var(--text-primary)", borderColor: titleError ? "#ef4444" : "var(--border-primary)" }}
                                />
                                {titleError && (
                                    <p className="flex items-center gap-1.5 mt-1.5 text-xs" style={{ color: "#ef4444" }}>
                                        <AlertCircle className="w-3.5 h-3.5" /> Task name is required
                                    </p>
                                )}
                            </div>

                            {!showDescription ? (
                                <button
                                    type="button"
                                    onClick={() => setShowDescription(true)}
                                    className="flex items-center gap-2 text-sm transition-colors"
                                    style={{ color: "var(--text-tertiary)" }}
                                >
                                    <AlignLeft className="w-4 h-4" /> Add description
                                </button>
                            ) : (
                                <div className="relative">
                                    <label htmlFor="task-description" className="sr-only">Description</label>
                                    <textarea
                                        id="task-description"
                                        value={formData.description}
                                        onChange={(e) => e.target.value.length <= MAX_DESC && setField("description", e.target.value)}
                                        rows={3}
                                        placeholder="Add a description…"
                                        className="w-full px-3 py-2.5 text-sm rounded-lg resize-none focus:outline-none"
                                        style={inputStyle}
                                    />
                                    <span className="absolute bottom-2 right-3 text-[11px] font-mono" style={{ color: formData.description.length >= MAX_DESC ? "#ef4444" : "var(--text-muted)" }}>
                                        {formData.description.length}/{MAX_DESC}
                                    </span>
                                </div>
                            )}

                            <div className="space-y-4">
                                <FieldRow icon={CircleDot} label="Status">
                                    <div className="flex gap-2 flex-wrap" role="group" aria-label="Status">
                                        {STATUS_OPTIONS.map((opt) => (
                                            <Chip key={opt.value} active={formData.status === opt.value} color={opt.color} onClick={() => setField("status", opt.value)}>
                                                {opt.label}
                                            </Chip>
                                        ))}
                                    </div>
                                </FieldRow>

                                <FieldRow icon={Flag} label="Priority">
                                    <div className="flex gap-2 flex-wrap" role="group" aria-label="Priority">
                                        {PRIORITY_OPTIONS.map((opt) => (
                                            <Chip key={opt.value} active={formData.priority === opt.value} color={opt.color} onClick={() => setField("priority", opt.value)}>
                                                <span className="w-2 h-2 rounded-full" style={{ background: formData.priority === opt.value ? "#fff" : opt.color }} />
                                                {opt.label}
                                            </Chip>
                                        ))}
                                    </div>
                                </FieldRow>

                                <FieldRow icon={Calendar} label="Due date" htmlFor="task-due">
                                    <div className="flex items-center gap-2">
                                        <input
                                            id="task-due"
                                            type="date"
                                            value={formData.dueDate}
                                            onChange={(e) => setField("dueDate", e.target.value)}
                                            className="px-3 py-2 rounded-lg text-sm focus:outline-none cursor-pointer"
                                            style={{ ...inputStyle, colorScheme: "light dark" }}
                                        />
                                        {formData.dueDate && (
                                            <button type="button" onClick={() => setField("dueDate", "")} className="text-xs underline" style={{ color: "var(--text-tertiary)" }}>
                                                Clear
                                            </button>
                                        )}
                                    </div>
                                </FieldRow>

                                <FieldRow icon={Users} label="Assignee" htmlFor="task-assignee">
                                    {selectedMember ? (
                                        <div className="flex items-center gap-2 px-3 py-2 rounded-lg" style={inputStyle}>
                                            <Avatar person={selectedMember} />
                                            <div className="flex-1 min-w-0">
                                                <p className="text-sm font-medium truncate" style={{ color: "var(--text-primary)" }}>
                                                    {selectedMember.name}{String(selectedMember.id) === myId ? " (you)" : ""}
                                                </p>
                                                <p className="text-xs truncate" style={{ color: "var(--text-muted)" }}>{selectedMember.email}</p>
                                            </div>
                                            {(canAssignOthers || String(selectedMember.id) === myId) && (
                                                <button type="button" onClick={() => setField("assignedTo", "")} aria-label="Remove assignee" style={{ color: "var(--text-tertiary)" }}>
                                                    <X className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                    ) : canAssignOthers ? (
                                        <div className="relative">
                                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: "var(--text-muted)" }} />
                                            <input
                                                id="task-assignee"
                                                type="text"
                                                value={assigneeSearch}
                                                onChange={(e) => { setAssigneeSearch(e.target.value); setShowAssigneeDropdown(true); }}
                                                onFocus={() => setShowAssigneeDropdown(true)}
                                                onBlur={() => setTimeout(() => setShowAssigneeDropdown(false), 150)}
                                                placeholder={loadingMembers ? "Loading members…" : "Search workspace members…"}
                                                disabled={loadingMembers}
                                                autoComplete="off"
                                                className="w-full pl-9 pr-3 py-2 rounded-lg text-sm focus:outline-none disabled:opacity-50"
                                                style={inputStyle}
                                            />
                                            {showAssigneeDropdown && (
                                                <div
                                                    className="absolute top-full left-0 right-0 mt-1 rounded-xl z-20 max-h-52 overflow-y-auto"
                                                    style={{ background: "var(--bg-elevated)", border: "1px solid var(--border-primary)", boxShadow: "var(--shadow-xl)" }}
                                                >
                                                    {filteredMembers.length > 0 ? filteredMembers.map((member) => (
                                                        <button
                                                            key={member.id}
                                                            type="button"
                                                            onMouseDown={() => { setField("assignedTo", member.id); setAssigneeSearch(""); setShowAssigneeDropdown(false); }}
                                                            className="w-full px-3 py-2.5 text-left flex items-center gap-3 transition-colors hover:bg-[var(--bg-hover)]"
                                                        >
                                                            <Avatar person={member} />
                                                            <div className="flex-1 min-w-0">
                                                                <p className="text-sm font-medium truncate" style={{ color: "var(--text-primary)" }}>
                                                                    {member.name}{member.isCurrentUser ? " (you)" : ""}
                                                                </p>
                                                                <p className="text-xs truncate" style={{ color: "var(--text-muted)" }}>
                                                                    {member.email} · <span className="capitalize">{member.role}</span>
                                                                </p>
                                                            </div>
                                                        </button>
                                                    )) : (
                                                        <p className="px-3 py-4 text-center text-sm" style={{ color: "var(--text-muted)" }}>
                                                            {assigneeSearch ? `No members match "${assigneeSearch}"` : "No members in this workspace"}
                                                        </p>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <div className="flex flex-wrap items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => setField("assignedTo", me?.id || myId)}
                                                className="px-3 py-2 rounded-lg text-sm font-medium"
                                                style={inputStyle}
                                            >
                                                Assign to me
                                            </button>
                                            <span className="text-xs" style={{ color: "var(--text-muted)" }}>
                                                Only admins and managers can assign tasks to others.
                                            </span>
                                        </div>
                                    )}
                                </FieldRow>
                            </div>
                        </form>

                        {error && (
                            <div role="alert" className="mx-5 sm:mx-6 mb-3 px-3 py-2 rounded-lg text-sm flex items-center gap-2" style={{ background: "rgba(239,68,68,0.1)", color: "#ef4444", border: "1px solid rgba(239,68,68,0.3)" }}>
                                <AlertCircle className="w-4 h-4 shrink-0" /> {error}
                            </div>
                        )}

                        {/* Footer */}
                        <div className="px-5 sm:px-6 py-4 flex items-center justify-end gap-3 shrink-0" style={{ borderTop: "1px solid var(--border-primary)" }}>
                            <button
                                type="button"
                                onClick={close}
                                className="px-4 py-2 text-sm rounded-lg font-medium transition-colors hover:bg-[var(--bg-hover)]"
                                style={{ color: "var(--text-secondary)" }}
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                form="task-form"
                                disabled={loading}
                                className="px-5 py-2 rounded-lg font-semibold text-sm transition-opacity disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 hover:opacity-90"
                                style={{ background: "var(--accent-primary)", color: "var(--text-inverse)" }}
                            >
                                {loading ? (
                                    <span className="w-4 h-4 border-2 rounded-full animate-spin" style={{ borderColor: "currentColor", borderTopColor: "transparent" }} />
                                ) : isEdit ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                                {loading ? "Saving…" : isEdit ? "Save changes" : "Create task"}
                            </button>
                        </div>
                    </motion.div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};

export default TaskModal;
