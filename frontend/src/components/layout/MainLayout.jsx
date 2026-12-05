import { useEffect, useState } from "react";
import { Outlet } from "react-router-dom";
import Sidebar from "./Sidebar";
import Header from "./Header";
import { TaskActionsProvider } from "../../context/TaskActionsContext";

const MainLayout = () => {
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
                        <Outlet />
                    </main>
                </div>
            </div>
        </TaskActionsProvider>
    );
};

export default MainLayout;
