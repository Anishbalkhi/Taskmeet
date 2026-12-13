import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Link2, Copy, Users, X, Check, Settings as SettingsIcon, Mail, UserPlus, Loader2, ChevronDown, Building2, LogOut, Trash2 } from "lucide-react";
import { useWorkspace } from "../context/WorkspaceContext";
import { useAuth } from "../context/AuthContext";
import { getWorkspaceMembers, inviteMember, removeMember, updateWorkspace, deleteWorkspace } from "../api/workspaceApi";
import { motion } from "framer-motion";
import usePermission from "../hooks/usePermission";
import { useRole } from "../context/RoleContext";
import { useFeedback } from "../components/common/Feedback";
import { avatarColor, initials } from "../components/tasks/taskMeta";
import RoleBadge from "../components/common/RoleBadge";


/* ── Main component ─────────────────────────────────────────── */
const MAX_INVITES = 20;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const WorkspaceSettings = () => {
    const { currentWorkspace, updateWorkspaceObj, refreshTasks, fetchWorkspaces } = useWorkspace();
    const navigate = useNavigate();
    const { user } = useAuth();
    const canManage = usePermission("removeMember");       // owners and admins
    const canInvite = usePermission("inviteMembers");      // everyone in the workspace; members can only invite members
    const canEditWorkspace = usePermission("manageWorkspace");
    const { isManager, isMember } = useRole();
    const { toast, confirm } = useFeedback();
    const [members, setMembers] = useState([]);
    const [loadingMembers, setLoadingMembers] = useState(false);
    const [copied, setCopied] = useState(false);
    const [activeTab, setActiveTab] = useState("members");

    // Invite form state
    const [inviteEmail, setInviteEmail] = useState("");
    const [inviteRole, setInviteRole] = useState("member");
    const [inviteLoading, setInviteLoading] = useState(false);
    const [inviteResults, setInviteResults] = useState([]);   // one line per email from the last send
    const [removingId, setRemovingId] = useState(null);
    const [deletingWorkspace, setDeletingWorkspace] = useState(false);

    const [workspaceName, setWorkspaceName] = useState(currentWorkspace?.name || "");
    const [savingName, setSavingName] = useState(false);
    const [leaving, setLeaving] = useState(false);

    const showToast = (type, message) => toast(message, type);

    useEffect(() => {
        if (currentWorkspace) fetchMembers();
        setWorkspaceName(currentWorkspace?.name || "");
        // The invite form belongs to the workspace it was filled in for
        setInviteRole("member");
        setInviteEmail("");
        setInviteResults([]);
    }, [currentWorkspace?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    // Members have no Invite tab; fall back to Members if it disappears (e.g. after switching workspace)
    useEffect(() => {
        if (activeTab === "invite" && !canInvite) setActiveTab("members");
    }, [activeTab, canInvite]);

    const handleSaveName = async (e) => {
        e.preventDefault();
        const name = workspaceName.trim();
        if (!name) return showToast("error", "Workspace name can't be empty");
        if (name === currentWorkspace.name) return showToast("info", "No changes to save");
        setSavingName(true);
        try {
            const res = await updateWorkspace(currentWorkspace.id, { name });
            updateWorkspaceObj(res.data.data);
            showToast("success", "Workspace renamed");
        } catch (err) {
            showToast("error", err.response?.data?.message || "Could not rename the workspace");
        } finally {
            setSavingName(false);
        }
    };

    // Only the newest request may fill the list: a slow answer for the workspace just left must not
    const membersRequest = useRef(0);
    const [membersFailed, setMembersFailed] = useState(false);
    const fetchMembers = async () => {
        const request = ++membersRequest.current;
        try {
            setLoadingMembers(true);
            const res = await getWorkspaceMembers(currentWorkspace.id);
            if (request === membersRequest.current) { setMembers(res.data.data || []); setMembersFailed(false); }
        } catch {
            if (request === membersRequest.current) { setMembersFailed(true); showToast("error", "Failed to load members"); }
        } finally {
            if (request === membersRequest.current) setLoadingMembers(false);
        }
    };

    // The box takes one email or several, split by commas, spaces or new lines
    const inviteEmails = [...new Set(inviteEmail.split(/[\s,;]+/).map(x => x.trim().toLowerCase()).filter(Boolean))];

    const handleInvite = async (e) => {
        e.preventDefault();
        if (!inviteEmails.length) return;
        if (inviteEmails.length > MAX_INVITES) return showToast("error", `Invite up to ${MAX_INVITES} people at a time`);
        const badOnes = inviteEmails.filter(x => !EMAIL_SHAPE.test(x));
        if (badOnes.length) return showToast("error", `Not an email address: ${badOnes.join(", ")}`);

        setInviteLoading(true);
        setInviteResults([]);
        const results = [];
        // One at a time, so each person gets their own clear answer
        for (const email of inviteEmails) {
            try {
                await inviteMember(currentWorkspace.id, email, inviteRole);
                results.push({ email, ok: true, message: "Invited" });
            } catch (err) {
                results.push({ email, ok: false, message: err.response?.data?.message || "Could not invite" });
            }
            setInviteResults([...results]);
        }
        const sent = results.filter(r => r.ok).length;
        const failed = results.filter(r => !r.ok);
        if (sent && !failed.length) showToast("success", sent === 1 ? "Invitation sent. They will see it in their notifications." : `${sent} invitations sent`);
        else if (sent) showToast("info", `${sent} sent, ${failed.length} not sent. See the list below.`);
        else showToast("error", failed.length === 1 ? failed[0].message : "No invitations were sent. See the list below.");
        // Keep only the ones that failed in the box, ready to correct
        setInviteEmail(failed.map(r => r.email).join("\n"));
        if (sent) setInviteRole("member");
        await fetchMembers();
        setInviteLoading(false);
    };

    const handleRemoveMember = async (memberId, memberName) => {
        const ok = await confirm({
            title: `Remove ${memberName}?`,
            message: "They will lose access to this workspace and its tasks. You can invite them again later.",
            confirmLabel: "Remove",
            danger: true,
        });
        if (!ok) return;
        setRemovingId(memberId);
        try {
            await removeMember(currentWorkspace.id, memberId);
            setMembers(prev => prev.filter(m => m.id !== memberId));
            updateWorkspaceObj({ id: currentWorkspace.id, memberCount: Math.max(0, (currentWorkspace.memberCount || 1) - 1) });
            refreshTasks(); // their tasks are now unassigned
            showToast("success", `${memberName} has been removed`);
        } catch (err) {
            showToast("error", err.response?.data?.message || "Failed to remove member");
        } finally {
            setRemovingId(null);
        }
    };

    const handleLeave = async () => {
        const ok = await confirm({
            title: `Leave ${currentWorkspace.name}?`,
            message: "You will lose access to this workspace and its tasks. Tasks assigned to you become unassigned. Someone will have to invite you to join again.",
            confirmLabel: "Leave",
            danger: true,
        });
        if (!ok) return;
        setLeaving(true);
        try {
            await removeMember(currentWorkspace.id, user.id);
            showToast("success", `You left ${currentWorkspace.name}`);
            await fetchWorkspaces();
            navigate("/dashboard");
        } catch (err) {
            showToast("error", err.response?.data?.message || "Could not leave the workspace");
        } finally {
            setLeaving(false);
        }
    };

    const handleDeleteWorkspace = async () => {
        const ok = await confirm({
            title: `Delete ${currentWorkspace.name}?`,
            message: "This permanently deletes the workspace with all of its tasks and meetings, for every member. It cannot be undone.",
            confirmLabel: "Delete workspace",
            danger: true,
        });
        if (!ok) return;
        setDeletingWorkspace(true);
        try {
            const name = currentWorkspace.name;
            await deleteWorkspace(currentWorkspace.id);
            try { localStorage.removeItem("selectedWorkspaceId"); } catch { /* storage unavailable */ }
            showToast("success", `${name} was deleted`);
            await fetchWorkspaces();
            navigate("/dashboard");
        } catch (err) {
            showToast("error", err.response?.data?.message || "Could not delete the workspace");
        } finally {
            setDeletingWorkspace(false);
        }
    };

    const handleCopyLink = async () => {
        try {
            await navigator.clipboard.writeText(window.location.origin + "/register");
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            showToast("error", "Couldn't copy automatically. Select the link and copy it manually.");
        }
    };

    if (!currentWorkspace) {
        return (
            <div className="flex items-center justify-center px-4 py-20">
                <div className="text-center bg-white border border-gray-200 rounded-xl p-10 shadow-sm max-w-sm">
                    <Building2 className="w-10 h-10 text-gray-400 mx-auto mb-4" />
                    <p className="font-semibold text-gray-900 mb-1">No workspace selected</p>
                    <p className="text-sm text-gray-600 mb-5">Create a workspace, or pick one from the switcher at the top.</p>
                    <Link to="/dashboard/create-workspace" className="inline-flex px-4 py-2 rounded-lg text-sm font-semibold" style={{ background: "var(--accent-primary)", color: "var(--text-inverse)" }}>
                        Create a workspace
                    </Link>
                </div>
            </div>
        );
    }

    const tabs = [
        { id: "members", label: "Members", icon: Users },
        ...(canInvite ? [{ id: "invite", label: "Invite", icon: UserPlus }] : []),
        { id: "general", label: "General", icon: SettingsIcon },
    ];

    return (
        <div>
            <div className="max-w-4xl mx-auto p-4 sm:p-6">

                <motion.div className="mb-8" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.15 }}>
                    <h1 className="text-3xl font-bold text-gray-900 mb-1">{currentWorkspace.name}</h1>
                    <p className="text-gray-500 text-sm">Workspace settings & team management</p>
                </motion.div>

                {/* Tabs */}
                <div className="border-b border-gray-200 mb-8">
                    <div className="flex gap-6" role="tablist" aria-label="Workspace settings sections">
                        {tabs.map((tab) => (
                            <button
                                key={tab.id}
                                role="tab"
                                aria-selected={activeTab === tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={`pb-4 px-1 border-b-2 font-medium transition-colors flex items-center gap-2 text-sm ${activeTab === tab.id
                                    ? "border-gray-900 text-gray-900"
                                    : "border-transparent text-gray-500 hover:text-gray-900"
                                    }`}
                            >
                                <tab.icon className="w-4 h-4" />
                                {tab.label}
                            </button>
                        ))}
                    </div>
                </div>

                <>
                    {/* ─── MEMBERS TAB ─── */}
                    {activeTab === "members" && (
                        <motion.div
                            key="members"
                            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}
                        >
                            <div className="bg-white border border-gray-200 rounded-xl shadow-sm">
                                <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between">
                                    <div>
                                        <h2 className="text-lg font-semibold text-gray-900">Team Members</h2>
                                        <p className="text-sm text-gray-500 mt-0.5">{members.length} {members.length === 1 ? "member" : "members"}</p>
                                    </div>
                                    {canInvite && (
                                        <button
                                            onClick={() => setActiveTab("invite")}
                                            className="flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-gray-800 transition-colors"
                                        >
                                            <UserPlus className="w-4 h-4" />
                                            Invite
                                        </button>
                                    )}
                                </div>

                                {loadingMembers ? (
                                    <div className="flex items-center justify-center py-16">
                                        <Loader2 className="w-6 h-6 text-gray-400 animate-spin" />
                                    </div>
                                ) : membersFailed ? (
                                    <div className="text-center py-16 px-6" role="alert">
                                        <p className="text-gray-500 font-medium">The member list could not be loaded</p>
                                        <button type="button" onClick={fetchMembers} className="mt-3 px-3 py-1.5 rounded-lg text-xs font-semibold border border-gray-300 text-gray-600">Try again</button>
                                    </div>
                                ) : members.length === 0 ? (
                                    <div className="text-center py-16 px-6">
                                        <Users className="w-10 h-10 text-gray-300 mx-auto mb-3" />
                                        <p className="text-gray-500 font-medium">No members yet</p>
                                        <p className="text-sm text-gray-400 mt-1">Invite team members to collaborate</p>
                                    </div>
                                ) : (
                                    <div className="divide-y divide-gray-50">
                                        {members.map((member, i) => {
                                            const isOwner = member.role === "owner";
                                            const isSelf = String(member.id) === String(user?.id || "");
                                            // Mirrors removeMember in workspaceController.js: nobody removes the owner
                                            // or themselves, and only the owner can remove an admin
                                            const canRemove = canManage && !isOwner && !isSelf &&
                                                (member.role !== "admin" || currentWorkspace.role === "owner");
                                            return (
                                                <motion.div
                                                    key={member.id || i}
                                                    className="flex items-center justify-between px-6 py-4 hover:bg-gray-50 transition-colors group"
                                                >
                                                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                                                        <div className="w-10 h-10 rounded-full shrink-0 flex items-center justify-center text-white font-semibold text-sm" style={{ background: avatarColor(member.email || member.name) }}>
                                                            {initials(member.name || member.email)}
                                                        </div>
                                                        <div className="min-w-0">
                                                            <p className="font-medium text-gray-900">{member.name || member.email}</p>
                                                            <p className="text-xs text-gray-500 break-all">{member.email}</p>
                                                        </div>
                                                    </div>
                                                    <div className="flex items-center gap-3">
                                                        <RoleBadge role={member.role} />
                                                        {canRemove && (
                                                            <button
                                                                onClick={() => handleRemoveMember(member.id, member.name || member.email)}
                                                                disabled={removingId === member.id}
                                                                className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-50"
                                                                title="Remove member"
                                                                aria-label={`Remove ${member.name || member.email} from workspace`}
                                                            >
                                                                {removingId === member.id
                                                                    ? <Loader2 className="w-4 h-4 animate-spin" />
                                                                    : <X className="w-4 h-4" />
                                                                }
                                                            </button>
                                                        )}
                                                    </div>
                                                </motion.div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        </motion.div>
                    )}

                    {/* ─── INVITE TAB ─── */}
                    {activeTab === "invite" && (
                        <motion.div
                            key="invite"
                            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}
                            className="space-y-6"
                        >
                            {/* Invite by email form */}
                            <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
                                <div className="flex items-center gap-3 mb-6">
                                    <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                                        <Mail className="w-5 h-5 text-gray-600" />
                                    </div>
                                    <div>
                                        <h2 className="text-lg font-semibold text-gray-900">Invite by Email</h2>
                                        <p className="text-sm text-gray-500">Add one person or several at once. Each needs a MeetTask account.</p>
                                    </div>
                                </div>

                                <form onSubmit={handleInvite} className="space-y-4">
                                    <div>
                                        <label htmlFor="invite-email" className="block text-sm font-medium text-gray-700 mb-1.5">Email addresses</label>
                                        <textarea
                                            id="invite-email"
                                            required
                                            rows={3}
                                            value={inviteEmail}
                                            onChange={e => setInviteEmail(e.target.value)}
                                            placeholder={"colleague@company.com, another@company.com"}
                                            aria-describedby="invite-email-help"
                                            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all resize-y"
                                        />
                                        <p id="invite-email-help" className="text-xs text-gray-500 mt-1.5">
                                            Separate several emails with commas, spaces or new lines. Up to {MAX_INVITES} at a time; everyone gets the role below.
                                        </p>
                                    </div>

                                    <div>
                                        <label htmlFor="invite-role" className="block text-sm font-medium text-gray-700 mb-1.5">Role</label>
                                        <div className="relative">
                                            <select
                                                id="invite-role"
                                                value={inviteRole}
                                                onChange={e => setInviteRole(e.target.value)}
                                                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all appearance-none pr-10 cursor-pointer"
                                            >
                                                <option value="member">Member — can create tasks and work on their own</option>
                                                {!isMember && <option value="manager">Manager — can create & assign tasks</option>}
                                                {!isManager && !isMember && <option value="admin">Admin — full workspace access</option>}
                                            </select>
                                            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                                        </div>
                                        <p className="text-xs text-gray-500 mt-1.5">
                                            {inviteRole === "member" && "Members can see all tasks, create tasks, and update the status of tasks assigned to them."}
                                            {inviteRole === "manager" && "Managers can create, assign, and manage tasks in this workspace."}
                                            {inviteRole === "admin" && "Admins have full control including inviting and removing members."}
                                        </p>
                                    </div>

                                    <div className="pt-1">
                                        <button
                                            type="submit"
                                            disabled={inviteLoading || !inviteEmail.trim()}
                                            className="flex items-center gap-2 px-6 py-2.5 bg-gray-900 text-white rounded-lg font-medium hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            {inviteLoading ? (
                                                <><Loader2 className="w-4 h-4 animate-spin" />{inviteEmails.length > 1 ? `Inviting ${Math.min(inviteResults.length + 1, inviteEmails.length)} of ${inviteEmails.length}...` : "Inviting..."}</>
                                            ) : (
                                                <><UserPlus className="w-4 h-4" />{inviteEmails.length > 1 ? `Send ${inviteEmails.length} invites` : "Send Invite"}</>
                                            )}
                                        </button>
                                    </div>

                                    {inviteResults.length > 0 && (
                                        <ul className="pt-2 space-y-1.5" aria-live="polite" aria-label="Invite results">
                                            {inviteResults.map(r => (
                                                <li key={r.email} className="flex items-start gap-2 text-sm">
                                                    {r.ok
                                                        ? <Check className="w-4 h-4 mt-0.5 shrink-0" style={{ color: "var(--tone-green, #16a34a)" }} />
                                                        : <X className="w-4 h-4 mt-0.5 shrink-0" style={{ color: "var(--tone-red, #dc2626)" }} />}
                                                    <span className="min-w-0 break-words">
                                                        <span className="font-medium text-gray-900">{r.email}</span>
                                                        <span className="text-gray-500"> · {r.message}</span>
                                                    </span>
                                                </li>
                                            ))}
                                        </ul>
                                    )}
                                </form>
                            </div>

                            {/* Share invite link */}
                            <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
                                <div className="flex items-center gap-3 mb-4">
                                    <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                                        <Link2 className="w-5 h-5 text-gray-600" />
                                    </div>
                                    <div>
                                        <h3 className="font-semibold text-gray-900">Share sign-up link</h3>
                                        <p className="text-sm text-gray-500">Teammates without an account sign up here, then you invite them by email</p>
                                    </div>
                                </div>

                                <div className="flex items-center gap-3 p-3 bg-gray-50 border border-gray-200 rounded-lg">
                                    <input
                                        type="text"
                                        readOnly
                                        value={window.location.origin + "/register"}
                                        aria-label="Sign-up link"
                                        onClick={e => e.target.select()}
                                        className="flex-1 bg-transparent text-gray-700 font-mono text-sm focus:outline-none min-w-0 truncate"
                                    />
                                    <button
                                        onClick={handleCopyLink}
                                        className="flex items-center gap-2 px-4 py-1.5 bg-gray-900 text-white rounded-lg text-sm font-medium hover:bg-gray-800 transition-colors whitespace-nowrap flex-shrink-0"
                                    >
                                        {copied
                                            ? <><Check className="w-4 h-4" />Copied!</>
                                            : <><Copy className="w-4 h-4" />Copy</>
                                        }
                                    </button>
                                </div>
                                <p className="text-xs text-gray-400 mt-2">
                                    Invitations only work for people who already have a MeetTask account with that email.
                                </p>
                            </div>
                        </motion.div>
                    )}

                    {/* ─── GENERAL / SETTINGS TAB ─── */}
                    {activeTab === "general" && (
                        <motion.div
                            key="general"
                            initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}
                            className="space-y-6"
                        >
                            <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6">
                                <h2 className="text-lg font-semibold text-gray-900 mb-6">Workspace Information</h2>
                                <form onSubmit={handleSaveName} className="space-y-4">
                                    <div>
                                        <label htmlFor="workspace-name" className="block text-sm font-medium text-gray-700 mb-1.5">Workspace name</label>
                                        <input
                                            id="workspace-name"
                                            type="text"
                                            value={workspaceName}
                                            onChange={(e) => setWorkspaceName(e.target.value)}
                                            readOnly={!canEditWorkspace}
                                            maxLength={80}
                                            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg text-gray-900 focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent read-only:opacity-70"
                                        />
                                        {!canEditWorkspace && (
                                            <p className="text-xs text-gray-500 mt-1.5">Only owners and admins can rename the workspace.</p>
                                        )}
                                    </div>
                                    <div>
                                        <label htmlFor="workspace-id" className="block text-sm font-medium text-gray-700 mb-1.5">Workspace ID</label>
                                        <input
                                            id="workspace-id"
                                            type="text"
                                            value={currentWorkspace.id}
                                            readOnly
                                            className="w-full px-4 py-2.5 bg-gray-50 border border-gray-200 rounded-lg text-gray-500 font-mono text-sm cursor-not-allowed"
                                        />
                                    </div>
                                    {canEditWorkspace && (
                                        <div className="flex justify-end pt-2">
                                            <button
                                                type="submit"
                                                disabled={savingName || !workspaceName.trim() || workspaceName.trim() === currentWorkspace.name}
                                                className="flex items-center gap-2 px-6 py-2.5 rounded-lg font-medium transition-opacity disabled:opacity-50 disabled:cursor-not-allowed"
                                                style={{ background: "var(--accent-primary)", color: "var(--text-inverse)" }}
                                            >
                                                {savingName && <Loader2 className="w-4 h-4 animate-spin" />}
                                                {savingName ? "Saving…" : "Save changes"}
                                            </button>
                                        </div>
                                    )}
                                </form>
                            </div>

                            {currentWorkspace.role === "owner" && (
                                <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                    <div>
                                        <h2 className="text-lg font-semibold text-gray-900">Delete workspace</h2>
                                        <p className="text-sm text-gray-500 mt-0.5">Removes the workspace, its tasks and its meetings for everyone. This cannot be undone.</p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleDeleteWorkspace}
                                        disabled={deletingWorkspace}
                                        className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg font-medium text-sm transition-opacity disabled:opacity-50 shrink-0"
                                        style={{ border: "1px solid var(--tone-red)", color: "var(--tone-red)" }}
                                    >
                                        {deletingWorkspace ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                        {deletingWorkspace ? "Deleting…" : "Delete workspace"}
                                    </button>
                                </div>
                            )}

                            {currentWorkspace.role !== "owner" && (
                                <div className="bg-white border border-gray-200 rounded-xl shadow-sm p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                    <div>
                                        <h2 className="text-lg font-semibold text-gray-900">Leave workspace</h2>
                                        <p className="text-sm text-gray-500 mt-0.5">You lose access to its tasks. Tasks assigned to you become unassigned.</p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleLeave}
                                        disabled={leaving}
                                        className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg font-medium text-sm transition-opacity disabled:opacity-50 shrink-0"
                                        style={{ border: "1px solid var(--tone-red)", color: "var(--tone-red)" }}
                                    >
                                        {leaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
                                        {leaving ? "Leaving…" : "Leave workspace"}
                                    </button>
                                </div>
                            )}

                        </motion.div>
                    )}
                </>
            </div>
        </div>
    );
};

export default WorkspaceSettings;
