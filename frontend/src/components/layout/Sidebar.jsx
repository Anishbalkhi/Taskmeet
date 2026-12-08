import { Link, useLocation } from "react-router-dom";
import { CheckSquare, Users, Building2, Sparkles, Plus, PanelLeftClose, PanelLeftOpen, FileText } from "lucide-react";
import { useTaskActions } from "../../context/TaskActionsContext";

const NAV_ITEMS = [
    { icon: CheckSquare, label: "My Tasks", short: "My tasks", path: "/dashboard/home", match: ["/dashboard", "/dashboard/home"] },
    { icon: Users, label: "Team Tasks", short: "Team", path: "/dashboard/team", match: ["/dashboard/team"] },
    { icon: FileText, label: "Meetings", short: "Meetings", path: "/dashboard/meetings", match: ["/dashboard/meetings"], nested: true },
];

const SETTINGS_ITEM = { icon: Building2, label: "Workspace settings", path: "/dashboard/workspace", match: ["/dashboard/workspace"] };

/** Tooltip shown next to an icon while the sidebar is collapsed. */
const Tooltip = ({ show, children }) => show ? (
    <span
        className="absolute left-full ml-3 top-1/2 -translate-y-1/2 px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity pointer-events-none z-50"
        style={{ background: "var(--accent-primary)", color: "var(--text-inverse)", boxShadow: "var(--shadow-lg)", maxWidth: "none" }}
    >
        {children}
    </span>
) : null;

const NavLink = ({ item, active, expanded }) => (
    <Link
        to={item.path}
        aria-label={item.label}
        aria-current={active ? "page" : undefined}
        className={`group relative flex items-center gap-3 h-10 rounded-lg transition-colors ${expanded ? "px-3" : "justify-center"} ${active ? "" : "hover:bg-[var(--bg-hover)]"}`}
        style={{
            background: active ? "var(--accent-primary)" : undefined,
            color: active ? "var(--text-inverse)" : "var(--text-tertiary)",
        }}
    >
        <item.icon className="w-5 h-5 shrink-0" />
        {expanded && <span className="text-sm font-medium truncate">{item.label}</span>}
        <Tooltip show={!expanded}>{item.label}</Tooltip>
    </Link>
);

const Sidebar = ({ expanded, onToggle }) => {
    const location = useLocation();
    const { openCreate } = useTaskActions();
    const isActive = (item) => {
        const path = location.pathname.replace(/\/$/, "");
        // "nested" items stay highlighted on their sub-pages, e.g. a single meeting
        return item.match.includes(path) || (item.nested && path.startsWith(`${item.path}/`));
    };

    return (
        <>
            {/* Desktop sidebar */}
            <aside
                className={`max-md:hidden flex flex-col py-4 px-3 fixed left-0 top-0 h-full z-50 transition-[width] duration-200 ${expanded ? "w-56" : "w-16"}`}
                style={{ background: "var(--bg-primary)", borderRight: "1px solid var(--border-primary)" }}
                aria-label="Main navigation"
            >
                <Link to="/dashboard" aria-label="MeetTask home" className={`group relative flex items-center gap-2.5 mb-6 ${expanded ? "px-1" : "justify-center"}`}>
                    <span className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0" style={{ background: "var(--accent-primary)" }}>
                        <Sparkles className="w-5 h-5" style={{ color: "var(--text-inverse)" }} />
                    </span>
                    {expanded && <span className="text-base font-bold" style={{ color: "var(--text-primary)", fontFamily: "var(--font-heading)" }}>MeetTask</span>}
                </Link>

                <button
                    onClick={openCreate}
                    aria-label="New task"
                    className={`group relative flex items-center gap-2 h-10 mb-4 rounded-lg font-semibold text-sm transition-opacity hover:opacity-90 ${expanded ? "px-3" : "justify-center"}`}
                    style={{ background: "var(--accent-secondary)", color: "var(--accent-on)" }}
                >
                    <Plus className="w-5 h-5 shrink-0" />
                    {expanded && <span>New task</span>}
                    <Tooltip show={!expanded}>New task</Tooltip>
                </button>

                <nav className="flex flex-col gap-1">
                    {NAV_ITEMS.map((item) => <NavLink key={item.path} item={item} active={isActive(item)} expanded={expanded} />)}
                </nav>

                <div className="mt-auto flex flex-col gap-1">
                    <NavLink item={SETTINGS_ITEM} active={isActive(SETTINGS_ITEM)} expanded={expanded} />
                    <button
                        onClick={onToggle}
                        aria-label={expanded ? "Collapse sidebar" : "Expand sidebar"}
                        aria-expanded={expanded}
                        className={`group relative flex items-center gap-3 h-10 rounded-lg transition-colors hover:bg-[var(--bg-hover)] ${expanded ? "px-3" : "justify-center"}`}
                        style={{ color: "var(--text-tertiary)" }}
                    >
                        {expanded ? <PanelLeftClose className="w-5 h-5 shrink-0" /> : <PanelLeftOpen className="w-5 h-5 shrink-0" />}
                        {expanded && <span className="text-sm font-medium">Collapse</span>}
                        <Tooltip show={!expanded}>Expand sidebar</Tooltip>
                    </button>
                </div>
            </aside>

            {/* Mobile bottom navigation */}
            <nav
                className="md:hidden fixed bottom-0 left-0 right-0 z-50"
                style={{ background: "var(--bg-primary)", borderTop: "1px solid var(--border-primary)", paddingBottom: "env(safe-area-inset-bottom)" }}
                aria-label="Main navigation"
            >
                <div className="grid grid-cols-5 px-1 py-1.5">
                    {NAV_ITEMS.map((item) => {
                        const active = isActive(item);
                        return (
                            <Link key={item.path} to={item.path} aria-current={active ? "page" : undefined} className="flex flex-col items-center gap-0.5 py-1.5 rounded-lg">
                                <item.icon className="w-6 h-6" style={{ color: active ? "var(--text-primary)" : "var(--text-tertiary)" }} />
                                <span className="text-[11px] font-medium" style={{ color: active ? "var(--text-primary)" : "var(--text-tertiary)" }}>{item.short}</span>
                            </Link>
                        );
                    })}
                    <button onClick={openCreate} className="flex flex-col items-center gap-0.5 py-1.5" aria-label="New task">
                        <span className="w-6 h-6 rounded-full flex items-center justify-center" style={{ background: "var(--accent-secondary)", color: "var(--accent-on)" }}>
                            <Plus className="w-4 h-4" />
                        </span>
                        <span className="text-[11px] font-medium" style={{ color: "var(--text-tertiary)" }}>New task</span>
                    </button>
                    <Link to={SETTINGS_ITEM.path} aria-current={isActive(SETTINGS_ITEM) ? "page" : undefined} className="flex flex-col items-center gap-0.5 py-1.5">
                        <Building2 className="w-6 h-6" style={{ color: isActive(SETTINGS_ITEM) ? "var(--text-primary)" : "var(--text-tertiary)" }} />
                        <span className="text-[11px] font-medium" style={{ color: isActive(SETTINGS_ITEM) ? "var(--text-primary)" : "var(--text-tertiary)" }}>Workspace</span>
                    </Link>
                </div>
            </nav>
        </>
    );
};

export default Sidebar;
