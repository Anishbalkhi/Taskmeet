import { useState } from "react";
import { Eye, EyeOff, AlertCircle, CheckCircle2, Info } from "lucide-react";

export const inputStyle = {
  background: "var(--input-bg)",
  border: "1px solid var(--input-border)",
  color: "var(--text-primary)",
};

export const TextField = ({ id, label, hint, ...props }) => (
  <div>
    <label htmlFor={id} className="block text-sm font-medium mb-2" style={{ color: "var(--text-secondary)" }}>
      {label}
    </label>
    <input
      id={id}
      className="w-full px-3 py-2.5 rounded-lg text-sm focus:outline-none transition-colors focus:border-[var(--border-hover)]"
      style={inputStyle}
      {...props}
    />
    {hint && <p className="mt-1.5 text-xs" style={{ color: "var(--text-tertiary)" }}>{hint}</p>}
  </div>
);

const STRENGTH_LEVELS = [
  { label: "Too short", color: "#ef4444" },
  { label: "Weak", color: "#ef4444" },
  { label: "Fair", color: "#f59e0b" },
  { label: "Good", color: "#22c55e" },
  { label: "Strong", color: "#16a34a" },
];

export const passwordStrength = (password) => {
  if (!password || password.length < 8) return 0;
  let score = 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password) || password.length >= 14) score++;
  return Math.min(score, 4);
};

export const PasswordField = ({ id, label, value, onChange, showStrength = false, hint, ...props }) => {
  const [visible, setVisible] = useState(false);
  const strength = passwordStrength(value);
  const level = STRENGTH_LEVELS[strength];

  return (
    <div>
      <label htmlFor={id} className="block text-sm font-medium mb-2" style={{ color: "var(--text-secondary)" }}>
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={onChange}
          className="w-full pl-3 pr-10 py-2.5 rounded-lg text-sm focus:outline-none transition-colors focus:border-[var(--border-hover)]"
          style={inputStyle}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded"
          style={{ color: "var(--text-tertiary)" }}
        >
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
      {showStrength && value ? (
        <div className="mt-2" aria-live="polite">
          <div className="flex gap-1">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-1 flex-1 rounded-full transition-colors" style={{ background: i <= strength ? level.color : "var(--border-primary)" }} />
            ))}
          </div>
          <p className="mt-1 text-xs" style={{ color: level.color }}>
            {level.label}{strength === 0 ? " — use at least 8 characters" : ""}
          </p>
        </div>
      ) : hint ? (
        <p className="mt-1.5 text-xs" style={{ color: "var(--text-tertiary)" }}>{hint}</p>
      ) : null}
    </div>
  );
};

const ALERT_TONES = {
  error: { icon: AlertCircle, color: "#ef4444", bg: "rgba(239,68,68,0.1)", border: "rgba(239,68,68,0.3)" },
  success: { icon: CheckCircle2, color: "#16a34a", bg: "rgba(34,197,94,0.1)", border: "rgba(34,197,94,0.3)" },
  info: { icon: Info, color: "#3b82f6", bg: "rgba(59,130,246,0.1)", border: "rgba(59,130,246,0.3)" },
};

export const FormAlert = ({ tone = "error", children }) => {
  const t = ALERT_TONES[tone];
  return (
    <div role="alert" className="rounded-lg p-3 mb-6 flex items-start gap-2 text-sm" style={{ background: t.bg, border: `1px solid ${t.border}`, color: t.color }}>
      <t.icon className="w-4 h-4 mt-0.5 shrink-0" />
      <div className="flex-1">{children}</div>
    </div>
  );
};

export const GoogleButton = ({ onClick, label = "Continue with Google" }) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full px-6 py-2.5 rounded-lg font-medium transition-colors text-sm flex items-center justify-center gap-3 hover:bg-[var(--bg-hover)]"
    style={{ background: "var(--card-bg)", border: "1px solid var(--border-primary)", color: "var(--text-primary)" }}
  >
    <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
      <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
      <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
      <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
    </svg>
    {label}
  </button>
);

export const OrDivider = () => (
  <div className="my-6 flex items-center gap-4" aria-hidden="true">
    <div className="flex-1 h-px" style={{ background: "var(--border-primary)" }} />
    <span className="text-xs font-medium" style={{ color: "var(--text-tertiary)" }}>OR</span>
    <div className="flex-1 h-px" style={{ background: "var(--border-primary)" }} />
  </div>
);
