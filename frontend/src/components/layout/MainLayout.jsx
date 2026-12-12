import { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import Sidebar from "./Sidebar";
import Header from "./Header";
import { TaskActionsProvider } from "../../context/TaskActionsContext";
import { useWorkspace } from "../../context/WorkspaceContext";

const MainLayout = () => {
    const { loadFailed, loading, fetchWorkspaces } = useWorkspace();
    const [expanded, setExpanded] = useState(() => {
        try { return localStorage.getItem("sidebarExpanded") === "true"; } catch { return false; }
    });

    useEffect(() => {
        try { localStorage.setItem("sidebarExpanded", String(expanded)); } catch { /* storage unavailable */ }
    }, [expanded]);

    return (
        <TaskActionsProvider>
            <div className="min-h-screen flex" style={{ background: 'var(--bg-secondary)' }}>
                <Sidebar expanded={expanded} onToggle={() => setExpanded((e) => !e)} />

                <div className={`flex-1 min-w-0 flex flex-col min-h-screen transition-[margin] duration-200 ${expanded ? "md:ml-56" : "md:ml-16"}`}>
                    <Header />

                    <main id="main-content" className="flex-1 pb-24 md:pb-6">
                        {loadFailed && !loading ? (
                            <div className="max-w-md mx-auto px-6 py-16 text-center" role="alert">
                                <h1 className="text-xl font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>Could not load your workspaces</h1>
                                <p className="text-sm mb-5" style={{ color: 'var(--text-secondary)' }}>
                                    The server did not answer. It may be starting up, which can take a minute. Your workspaces and tasks are safe.
                                </p>
                                <button
                                    type="button"
                                    onClick={() => fetchWorkspaces()}
                                    className="px-5 py-2.5 rounded-lg text-sm font-medium"
                                    style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
                                >
                                    Try again
                                </button>
                            </div>
                        ) : <Outlet />}
                    </main>
                </div>
            </div>
        </TaskActionsProvider>
    );
};

export default MainLayout;
