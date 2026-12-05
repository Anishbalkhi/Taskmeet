import { Crown, Shield, User } from "lucide-react";

// One look for workspace roles everywhere (header, workspace settings, profile).
// Tinted backgrounds read correctly on both the light and the dark theme.
const ROLE_STYLES = {
    owner: { label: "Owner", icon: Crown, color: "var(--tone-amber)", bg: "rgba(245,158,11,0.15)", border: "rgba(245,158,11,0.35)" },
    admin: { label: "Admin", icon: Shield, color: "var(--tone-indigo)", bg: "rgba(99,102,241,0.15)", border: "rgba(99,102,241,0.35)" },
    manager: { label: "Manager", icon: Shield, color: "var(--tone-blue)", bg: "rgba(59,130,246,0.15)", border: "rgba(59,130,246,0.35)" },
    member: { label: "Member", icon: User, color: "var(--text-tertiary)", bg: "var(--bg-hover)", border: "var(--border-primary)" },
};

const SIZES = {
    sm: { cls: "text-[10px] px-1.5 py-0.5 gap-1", icon: null },
    md: { cls: "text-xs px-2 py-0.5 gap-1", icon: "w-3 h-3" },
    lg: { cls: "text-xs px-3 py-1.5 gap-1.5", icon: "w-3.5 h-3.5" },
};

const RoleBadge = ({ role, size = "md" }) => {
    const cfg = ROLE_STYLES[String(role || "").toLowerCase()] || ROLE_STYLES.member;
    const s = SIZES[size] || SIZES.md;
    const Icon = cfg.icon;
    return (
        <span
            className={`inline-flex items-center rounded-full font-semibold whitespace-nowrap ${s.cls}`}
            style={{ background: cfg.bg, color: cfg.color, border: `1px solid ${cfg.border}` }}
        >
            {s.icon && <Icon className={s.icon} />}
            {cfg.label}
        </span>
    );
};

export default RoleBadge;
