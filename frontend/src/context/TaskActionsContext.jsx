import { createContext, useCallback, useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useWorkspace } from "./WorkspaceContext";
import { useAuth } from "./AuthContext";
import { useRole } from "./RoleContext";
import { useFeedback } from "../components/common/Feedback";
import { createTask, updateTask, updateTaskStatus, deleteTask } from "../api/taskApi";
import TaskModal from "../components/tasks/TaskModal";
import MeetingNotesModal from "../components/tasks/MeetingNotesModal";
import { getStatus } from "../components/tasks/taskMeta";

const TaskActionsContext = createContext(null);

const errorMessage = (err, fallback) => err?.response?.data?.message || fallback;

/** Owns the task modal and every task mutation so pages and the sidebar share one implementation. */
export const TaskActionsProvider = ({ children }) => {
    const { currentWorkspace, refreshTasks } = useWorkspace();
    const { user } = useAuth();
    const { can } = useRole();
    const { toast, confirm } = useFeedback();
    const navigate = useNavigate();

    const [modal, setModal] = useState({ open: false, task: null });
    const [saving, setSaving] = useState(false);
    const [modalError, setModalError] = useState("");
    const [notesOpen, setNotesOpen] = useState(false);

    const myId = String(user?.id || "");
    const isCreator = (task) => String(task.createdBy?.id || "") === myId;
    const isAssignee = (task) => String(task.assignedTo?.id || "") === myId;

    // Mirrors the backend rules in taskController.js
    // Editing details is for managers and the creator; the assignee can only move the status along
    const canEdit = useCallback((task) => can("editAnyTask") || isCreator(task), [can, myId]); // eslint-disable-line react-hooks/exhaustive-deps
    const canChangeStatus = useCallback((task) => can("editAnyTask") || isCreator(task) || isAssignee(task), [can, myId]); // eslint-disable-line react-hooks/exhaustive-deps
    const canDelete = useCallback((task) => can("deleteAnyTask") || isCreator(task), [can, myId]); // eslint-disable-line react-hooks/exhaustive-deps

    const openCreate = useCallback(() => {
        if (!currentWorkspace) {
            toast("Create or join a workspace before adding tasks.", "info");
            navigate("/dashboard/create-workspace");
            return;
        }
        setModalError("");
        setModal({ open: true, task: null });
    }, [currentWorkspace, navigate, toast]);

    const openFromNotes = useCallback(() => {
        if (!currentWorkspace) {
            toast("Create or join a workspace before adding tasks.", "info");
            navigate("/dashboard/create-workspace");
            return;
        }
        setNotesOpen(true);
    }, [currentWorkspace, navigate, toast]);

    const closeNotes = useCallback(() => setNotesOpen(false), []);

    const handleNotesCreated = useCallback((count, allCreated, meetingId) => {
        refreshTasks();
        toast(`${count} task${count === 1 ? "" : "s"} created from your notes`);
        if (allCreated) {
            setNotesOpen(false);
            // Land on the meeting's own page, where its tasks and follow-through are tracked
            if (meetingId) navigate(`/dashboard/meetings/${meetingId}`);
        }
    }, [refreshTasks, toast, navigate]);

    const openEdit = useCallback((task) => {
        setModalError("");
        setModal({ open: true, task });
    }, []);

    const closeModal = useCallback(() => setModal({ open: false, task: null }), []);

    const handleSubmit = async (data) => {
        setSaving(true);
        setModalError("");
        try {
            if (modal.task) {
                await updateTask(modal.task.id, data);
                toast("Task updated");
            } else {
                await createTask(currentWorkspace.id, data);
                toast("Task created");
            }
            await refreshTasks();
            closeModal();
        } catch (err) {
            setModalError(errorMessage(err, "Could not save the task. Please try again."));
        } finally {
            setSaving(false);
        }
    };

    const changeStatus = useCallback(async (task, status) => {
        if (getStatus(task.status).value === status) return;
        try {
            await updateTaskStatus(task.id, status);
            await refreshTasks();
            toast(`Moved to ${getStatus(status).label}`);
        } catch (err) {
            toast(errorMessage(err, "Could not update the task status."), "error");
        }
    }, [refreshTasks, toast]);

    const removeTask = useCallback(async (task) => {
        const ok = await confirm({
            title: "Delete this task?",
            message: `"${task.title}" will be permanently removed.`,
            confirmLabel: "Delete",
            danger: true,
        });
        if (!ok) return;
        try {
            await deleteTask(task.id);
            await refreshTasks();
            toast("Task deleted");
        } catch (err) {
            toast(errorMessage(err, "Could not delete the task."), "error");
        }
    }, [confirm, refreshTasks, toast]);

    return (
        <TaskActionsContext.Provider value={{ openCreate, openFromNotes, openEdit, changeStatus, removeTask, canEdit, canChangeStatus, canDelete }}>
            {children}
            <TaskModal
                isOpen={modal.open}
                task={modal.task}
                onClose={closeModal}
                onSubmit={handleSubmit}
                loading={saving}
                error={modalError}
            />
            <MeetingNotesModal isOpen={notesOpen} onClose={closeNotes} onCreated={handleNotesCreated} />
        </TaskActionsContext.Provider>
    );
};

export const useTaskActions = () => useContext(TaskActionsContext);
