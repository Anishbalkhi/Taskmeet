import { createContext, useCallback, useContext, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useWorkspace } from "./WorkspaceContext";
import { useAuth } from "./AuthContext";
import { useRole } from "./RoleContext";
import { useFeedback } from "../components/common/Feedback";
import { createTask, updateTask, updateTaskStatus, deleteTask, confirmTaskOpen } from "../api/taskApi";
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
    const [notesPreset, setNotesPreset] = useState(null);

    const myId = String(user?.id || "");
    const isCreator = (task) => String(task.createdBy?.id || "") === myId;
    const isAssignee = (task) => String(task.assignedTo?.id || "") === myId;

    // Mirrors the backend rules in taskController.js
    // Editing details is for managers and the creator; the assignee can only move the status along
    const canEdit = useCallback((task) => can("editAnyTask") || isCreator(task), [can, myId]); // eslint-disable-line react-hooks/exhaustive-deps
    const canChangeStatus = useCallback((task) => can("editAnyTask") || isCreator(task) || isAssignee(task), [can, myId]); // eslint-disable-line react-hooks/exhaustive-deps
    const canDelete = useCallback((task) => can("deleteAnyTask") || isCreator(task), [can, myId]); // eslint-disable-line react-hooks/exhaustive-deps

    // `forMeeting` ({ meetingId, meetingTitle }) adds the task to that meeting. This is also used straight
    // as a click handler, so anything else is ignored.
    const openCreate = useCallback((forMeeting) => {
        if (!currentWorkspace) {
            toast("Create or join a workspace before adding tasks.", "info");
            navigate("/dashboard/create-workspace");
            return;
        }
        setModalError("");
        const meeting = forMeeting && typeof forMeeting.meetingId === "string" ? { id: forMeeting.meetingId, title: String(forMeeting.meetingTitle || "") } : null;
        setModal({ open: true, task: null, meeting });
    }, [currentWorkspace, navigate, toast]);

    // `preset` can carry a meeting name and repeating-meeting name, for a meeting picked from the calendar.
    // This is also used straight as a click handler, so anything that is not a preset is ignored.
    const openFromNotes = useCallback((preset) => {
        if (!currentWorkspace) {
            toast("Create or join a workspace before adding tasks.", "info");
            navigate("/dashboard/create-workspace");
            return;
        }
        setNotesPreset(preset && typeof preset.title === "string" ? { title: preset.title, upload: preset.upload === true, series: preset.series || "", notes: typeof preset.notes === "string" ? preset.notes : "", meetingId: typeof preset.meetingId === "string" ? preset.meetingId : "" } : null);
        setNotesOpen(true);
    }, [currentWorkspace, navigate, toast]);

    const closeNotes = useCallback(() => setNotesOpen(false), []);

    const handleNotesCreated = useCallback((count, allCreated, meetingId) => {
        refreshTasks();
        toast(count ? `${count} task${count === 1 ? "" : "s"} created from your notes` : "Meeting saved");
        if (allCreated) {
            setNotesOpen(false);
            // Land on the meeting's own page, where its tasks and follow-through are tracked
            // It arrives offering the recap, so everyone hears what they now own
            if (meetingId) navigate(`/dashboard/meetings/${meetingId}`, { state: { offerRecap: count > 0 } });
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
                await createTask(currentWorkspace.id, modal.meeting ? { ...data, meeting: modal.meeting.id } : data);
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

    const confirmOpen = useCallback(async (task) => {
        try {
            await confirmTaskOpen(task.id);
            await refreshTasks();
            toast("Noted. We will ask again in a week.");
        } catch (err) {
            toast(errorMessage(err, "Could not save that. Please try again."), "error");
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
        <TaskActionsContext.Provider value={{ openCreate, openFromNotes, openEdit, changeStatus, confirmOpen, removeTask, canEdit, canChangeStatus, canDelete }}>
            {children}
            <TaskModal
                isOpen={modal.open}
                task={modal.task}
                meetingTitle={modal.meeting?.title || ""}
                onClose={closeModal}
                onSubmit={handleSubmit}
                loading={saving}
                error={modalError}
            />
            <MeetingNotesModal isOpen={notesOpen} preset={notesPreset} onClose={closeNotes} onCreated={handleNotesCreated} />
        </TaskActionsContext.Provider>
    );
};

export const useTaskActions = () => useContext(TaskActionsContext);
