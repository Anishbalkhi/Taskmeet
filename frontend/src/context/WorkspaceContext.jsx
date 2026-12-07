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
            return;
        }
        try {
            if (!silent) setLoading(true);
            const res = await getAllWorkspaces();
            const workspaceList = res.data.data || [];
            setWorkspaces(workspaceList);
            if (workspaceList.length > 0) {
                const savedId = localStorage.getItem("selectedWorkspaceId");
                const next = (savedId && workspaceList.find((w) => w.id === savedId)) || workspaceList[0];
                // Keep the same object when nothing changed so tasks aren't refetched needlessly
                setCurrentWorkspace((prev) =>
                    prev && prev.id === next.id && prev.role === next.role && prev.name === next.name ? prev : next
                );
            } else {
                taskRequest.current += 1;
                shownWorkspaceId.current = null;
                setCurrentWorkspace(null);
                setTasks([]);
            }
        } catch (error) {
            console.error("Failed to fetch workspaces", error);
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
            // A failed background refresh keeps the tasks already on screen
            if (!silent) setTasks([]);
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
        await fetchTasksForWorkspace(currentWorkspace);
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
