import { createContext, useContext, useState, useEffect, useCallback, useRef } from "react";
import { getAllWorkspaces } from "../api/workspaceApi";
import { getTasks } from "../api/taskApi";
import { useAuth } from "./AuthContext";

const WorkspaceContext = createContext();

export const useWorkspace = () => useContext(WorkspaceContext);

// Normalize a task from the API to ensure assignedTo is always { id, name, email } or null
function normalizeTask(task) {
    const assignedTo = task.assignedTo
        ? { id: task.assignedTo.id, name: task.assignedTo.name, email: task.assignedTo.email }
        : null;
    return { ...task, id: task.id, assignedTo };
}

export const WorkspaceProvider = ({ children }) => {
    const { token } = useAuth();
    const [workspaces, setWorkspaces] = useState([]);
    const [currentWorkspace, setCurrentWorkspace] = useState(null);
    const [tasks, setTasks] = useState([]);
    const [loading, setLoading] = useState(true);
    const [taskLoading, setTaskLoading] = useState(false);
    // True when the list of workspaces could not be loaded at all: not the same as having none
    const [loadFailed, setLoadFailed] = useState(false);

    // Guards against a slow response from a previous workspace overwriting the current one
    const taskRequest = useRef(0);
    const shownWorkspaceId = useRef(null);

    // Pass { silent: true } for background refreshes so the page doesn't flash a loading state
    const fetchWorkspaces = useCallback(async (options) => {
        const silent = options?.silent === true;
        if (!token) {
            // Logged out: drop the previous user's data so the next login never sees it
            taskRequest.current += 1;
            shownWorkspaceId.current = null;
            setWorkspaces([]);
            setCurrentWorkspace(null);
            setTasks([]);
            setLoading(true);
            setLoadFailed(false);
            return;
        }
        try {
            if (!silent) setLoading(true);
            // The server can take a while to wake up, so the first load gets two more tries
            let res = null;
            for (let attempt = 0; ; attempt += 1) {
                try {
                    res = await getAllWorkspaces();
                    break;
                } catch (error) {
                    const refused = error.response && error.response.status < 500;
                    if (silent || refused || attempt >= 2) throw error;
                    await new Promise((resolve) => setTimeout(resolve, 2000));
                }
            }
            setLoadFailed(false);
            const workspaceList = res.data.data || [];
            setWorkspaces(workspaceList);
            if (workspaceList.length > 0) {
                const savedId = localStorage.getItem("selectedWorkspaceId");
                setCurrentWorkspace((prev) => {
                    // The workspace open in this tab stays open: another tab choosing a different one
                    // (which changes the saved choice) must not switch this tab under the person
                    const next = (prev && workspaceList.find((w) => w.id === prev.id))
                        || (savedId && workspaceList.find((w) => w.id === savedId))
                        || workspaceList[0];
                    // Keep the same object when nothing changed so tasks aren't refetched needlessly
                    return prev && prev.id === next.id && prev.role === next.role && prev.name === next.name ? prev : next;
                });
            } else {
                taskRequest.current += 1;
                shownWorkspaceId.current = null;
                setCurrentWorkspace(null);
                setTasks([]);
            }
        } catch (error) {
            console.error("Failed to fetch workspaces", error);
            // A failed background refresh keeps what is on screen
            if (!silent) setLoadFailed(true);
        } finally {
            if (!silent) setLoading(false);
        }
    }, [token]);

    useEffect(() => {
        fetchWorkspaces();
    }, [fetchWorkspaces]);

    // Roles and membership can change while the tab is in the background (someone removes or
    // promotes you), so re-check them whenever the user comes back to the tab.
    useEffect(() => {
        if (!token) return;
        const onFocus = () => fetchWorkspaces({ silent: true });
        window.addEventListener("focus", onFocus);
        return () => window.removeEventListener("focus", onFocus);
    }, [token, fetchWorkspaces]);

    // Pass { silent: true } for background refreshes so the list doesn't flash a loading state
    const fetchTasksForWorkspace = useCallback(async (workspace, options) => {
        const silent = options?.silent === true;
        if (!token || !workspace) return;
        const requestId = ++taskRequest.current;
        if (shownWorkspaceId.current !== workspace.id) {
            // Switching workspace: don't keep showing the previous workspace's tasks while loading
            shownWorkspaceId.current = workspace.id;
            setTasks([]);
        }
        try {
            if (!silent) setTaskLoading(true);
            const res = await getTasks(workspace.id);
            if (requestId !== taskRequest.current) return;
            const raw = res.data.data || [];
            setTasks(raw.map(normalizeTask));
        } catch (error) {
            if (requestId !== taskRequest.current) return;
            console.error("Failed to fetch tasks", error);
            // A failed refresh keeps the tasks already on screen
        } finally {
            if (requestId === taskRequest.current) setTaskLoading(false);
        }
    }, [token]);

    useEffect(() => {
        fetchTasksForWorkspace(currentWorkspace);
    }, [currentWorkspace, fetchTasksForWorkspace]);

    // Teammates create, assign and finish tasks too, so keep the list fresh while the tab is in use
    useEffect(() => {
        if (!token || !currentWorkspace) return;
        const refresh = () => {
            if (document.visibilityState === "visible") fetchTasksForWorkspace(currentWorkspace, { silent: true });
        };
        const interval = setInterval(refresh, 30000);
        window.addEventListener("focus", refresh);
        return () => {
            clearInterval(interval);
            window.removeEventListener("focus", refresh);
        };
    }, [token, currentWorkspace, fetchTasksForWorkspace]);

    const refreshTasks = useCallback(async () => {
        // In the background: the list stays on screen (and keeps its place) while the fresh one loads
        await fetchTasksForWorkspace(currentWorkspace, { silent: true });
    }, [currentWorkspace, fetchTasksForWorkspace]);

    const addWorkspaceObj = (ws) => {
        setWorkspaces((prev) => [...prev, ws]);
        setCurrentWorkspace(ws);
        localStorage.setItem("selectedWorkspaceId", ws.id);
    };

    const updateWorkspaceObj = (ws) => {
        setWorkspaces((prev) => prev.map((w) => (w.id === ws.id ? { ...w, ...ws } : w)));
        setCurrentWorkspace((prev) => (prev?.id === ws.id ? { ...prev, ...ws } : prev));
    };

    useEffect(() => {
        if (currentWorkspace?.id) {
            localStorage.setItem("selectedWorkspaceId", currentWorkspace.id);
        }
    }, [currentWorkspace]);

    return (
        <WorkspaceContext.Provider
            value={{
                workspaces,
                currentWorkspace,
                setCurrentWorkspace,
                tasks,
                setTasks,
                loading,
                loadFailed,
                taskLoading,
                refreshTasks,
                addWorkspaceObj,
                updateWorkspaceObj,
                fetchWorkspaces,
            }}
        >
            {children}
        </WorkspaceContext.Provider>
    );
};
