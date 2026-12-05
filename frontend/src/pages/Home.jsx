import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { ArrowRight, Check } from "lucide-react";
import ThemeToggle from "../components/ThemeToggle";

const line = "1px solid var(--border-primary)";

const features = [
  { title: "Task tracking", description: "Create tasks with a status, priority and due date. Overdue work is highlighted so nothing slips." },
  { title: "Team workspaces", description: "Give each team its own workspace with owner, admin, manager and member roles." },
  { title: "Assign and follow up", description: "Assign tasks to teammates and see who is working on what from one team view." },
  { title: "Notifications", description: "Get notified in the app when you are invited to a workspace or assigned a task." },
];

const benefits = [
  "Unlimited workspaces and tasks",
  "Role-based permissions",
  "Invite teammates by email",
  "In-app notifications",
  "Due-soon and overdue highlighting",
  "Light and dark mode",
];

const previewRows = [
  { title: "Draft Q1 campaign brief", status: "In progress", due: "Today" },
  { title: "Review landing page copy", status: "To do", due: "Tomorrow" },
  { title: "Collect customer testimonials", status: "To do", due: "Wed" },
  { title: "Publish December blog post", status: "Done", due: "Nov 30", done: true },
];

const plans = [
  {
    name: "Free",
    price: "$0",
    note: "forever",
    text: "For individuals and small teams",
    items: ["Unlimited workspaces and tasks", "Invite your whole team", "Roles, assignments and notifications"],
  },
  {
    name: "Pro",
    price: "Coming soon",
    text: "For growing teams and businesses",
    items: ["Everything in Free", "Unlimited team members", "Meeting notes to tasks", "Priority support"],
    disabled: true,
  },
];

const Label = ({ children }) => (
  <p className="text-xs font-medium uppercase mb-4" style={{ color: "var(--text-tertiary)", letterSpacing: "0.14em" }}>{children}</p>
);

const primaryButton = { background: "var(--accent-primary)", color: "var(--text-inverse)" };

const Home = () => {
  const { token, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/", { replace: true });
  };

  const startPath = token ? "/dashboard" : "/register";
  const startText = token ? "Open dashboard" : "Get started";

  return (
    <div className="min-h-screen" style={{ background: "var(--bg-primary)", color: "var(--text-primary)" }}>
      <nav className="sticky top-0 z-50" style={{ background: "var(--bg-primary)", borderBottom: line }}>
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2 font-semibold text-lg" style={{ color: "var(--text-primary)" }}>
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: "var(--accent-secondary)" }} aria-hidden="true" />
            MeetTask
          </Link>

          <div className="hidden md:flex items-center gap-8 text-sm" style={{ color: "var(--text-tertiary)" }}>
            <a href="#features" className="hover:underline underline-offset-4">Features</a>
            <a href="#benefits" className="hover:underline underline-offset-4">Benefits</a>
            <a href="#pricing" className="hover:underline underline-offset-4">Pricing</a>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
            {token ? (
              <>
                <Link to="/dashboard" className="hidden sm:inline-block text-sm px-3 py-2" style={{ color: "var(--text-secondary)" }}>Dashboard</Link>
                <button onClick={handleLogout} className="text-sm font-medium px-4 py-2 rounded-md" style={primaryButton}>Log out</button>
              </>
            ) : (
              <>
                <Link to="/login" className="hidden sm:inline-block text-sm px-3 py-2" style={{ color: "var(--text-secondary)" }}>Log in</Link>
                <Link to="/register" className="text-sm font-medium px-4 py-2 rounded-md" style={primaryButton}>Get started</Link>
              </>
            )}
          </div>
        </div>
      </nav>

      <header className="max-w-6xl mx-auto px-5 sm:px-8 pt-20 sm:pt-28 pb-16">
        <Label>Task management for small teams</Label>
        <h1 className="font-semibold max-w-3xl" style={{ fontSize: "clamp(2.5rem, 6.5vw, 4.75rem)", lineHeight: 1.04, letterSpacing: "-0.035em" }}>
          Your team's tasks, finally in one place.
        </h1>
        <p className="text-lg sm:text-xl mt-6 max-w-xl" style={{ color: "var(--text-tertiary)" }}>
          Create a workspace, invite your team, assign tasks and see what is due, overdue or done at a glance.
        </p>
        <div className="flex items-center gap-6 flex-wrap mt-9">
          <Link to={startPath} className="inline-flex items-center gap-2 px-5 py-3 rounded-md text-sm font-medium" style={primaryButton}>
            {startText} <ArrowRight className="w-4 h-4" />
          </Link>
          <a href="#features" className="text-sm font-medium hover:underline underline-offset-4" style={{ color: "var(--text-secondary)" }}>
            See how it works
          </a>
        </div>
        <p className="text-sm mt-5" style={{ color: "var(--text-muted)" }}>Free to use. No credit card required.</p>

        <div className="mt-16 rounded-lg overflow-hidden" style={{ border: line }} aria-hidden="true">
          <div className="flex items-center justify-between px-5 py-3 text-xs" style={{ borderBottom: line, color: "var(--text-tertiary)" }}>
            <span className="font-medium" style={{ color: "var(--text-primary)" }}>My Tasks</span>
            <span>4 tasks</span>
          </div>
          {previewRows.map((row, index) => (
            <div key={row.title} className="grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1fr)_120px_90px] gap-4 items-center px-5 py-3.5 text-sm" style={{ borderTop: index ? line : "none" }}>
              <span className="truncate" style={{ color: row.done ? "var(--text-muted)" : "var(--text-primary)", textDecoration: row.done ? "line-through" : "none" }}>{row.title}</span>
              <span className="flex items-center gap-2" style={{ color: "var(--text-tertiary)" }}>
                <span className="w-1.5 h-1.5 rounded-full" style={{ background: row.status === "In progress" ? "var(--accent-secondary)" : row.done ? "var(--text-muted)" : "var(--text-tertiary)" }} />
                {row.status}
              </span>
              <span className="hidden sm:block text-right" style={{ color: "var(--text-tertiary)" }}>{row.due}</span>
            </div>
          ))}
        </div>
      </header>

      <section id="features" className="max-w-6xl mx-auto px-5 sm:px-8 py-20" style={{ borderTop: line }}>
        <Label>Features</Label>
        <h2 className="text-3xl sm:text-4xl font-semibold max-w-xl" style={{ letterSpacing: "-0.025em" }}>The essentials for keeping a team's work organised.</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-x-8 gap-y-10 mt-14">
          {features.map((feature, index) => (
            <div key={feature.title} className="pt-5" style={{ borderTop: "1px solid var(--text-primary)" }}>
              <p className="text-xs mb-6" style={{ color: "var(--text-muted)", fontFamily: "var(--font-mono)" }}>0{index + 1}</p>
              <h3 className="text-base font-semibold mb-2">{feature.title}</h3>
              <p className="text-sm leading-relaxed" style={{ color: "var(--text-tertiary)" }}>{feature.description}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="benefits" className="max-w-6xl mx-auto px-5 sm:px-8 py-20" style={{ borderTop: line }}>
        <div className="grid md:grid-cols-2 gap-12 md:gap-20">
          <div>
            <Label>Benefits</Label>
            <h2 className="text-3xl sm:text-4xl font-semibold" style={{ letterSpacing: "-0.025em" }}>Built for small teams that need clarity.</h2>
            <p className="text-lg mt-5" style={{ color: "var(--text-tertiary)" }}>
              Everyone sees their own tasks, managers see the whole team, and nobody has to ask "who is on this?"
            </p>
          </div>
          <ul>
            {benefits.map((benefit, index) => (
              <li key={benefit} className="flex items-center justify-between gap-4 py-4 text-sm sm:text-base" style={{ borderTop: index ? line : "none", borderBottom: index === benefits.length - 1 ? line : "none" }}>
                {benefit}
                <Check className="w-4 h-4 shrink-0" style={{ color: "var(--text-tertiary)" }} />
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="pricing" className="max-w-6xl mx-auto px-5 sm:px-8 py-20" style={{ borderTop: line }}>
        <Label>Pricing</Label>
        <h2 className="text-3xl sm:text-4xl font-semibold max-w-xl" style={{ letterSpacing: "-0.025em" }}>Free while we build out paid features.</h2>
        <div className="grid md:grid-cols-2 gap-6 mt-14">
          {plans.map((plan) => (
            <div key={plan.name} className="rounded-lg p-7 sm:p-8 flex flex-col" style={{ border: line, opacity: plan.disabled ? 0.7 : 1 }}>
              <h3 className="text-base font-semibold">{plan.name}</h3>
              <p className="text-sm mt-1" style={{ color: "var(--text-tertiary)" }}>{plan.text}</p>
              <p className="mt-7 mb-7">
                <span className="text-4xl font-semibold" style={{ letterSpacing: "-0.03em" }}>{plan.price}</span>
                {plan.note && <span className="text-sm ml-2" style={{ color: "var(--text-tertiary)" }}>{plan.note}</span>}
              </p>
              <ul className="space-y-3 mb-9 text-sm">
                {plan.items.map((item) => (
                  <li key={item} className="flex items-center gap-3" style={{ color: "var(--text-secondary)" }}>
                    <Check className="w-4 h-4 shrink-0" style={{ color: "var(--text-tertiary)" }} /> {item}
                  </li>
                ))}
              </ul>
              {plan.disabled ? (
                <span className="mt-auto block text-center text-sm font-medium px-5 py-3 rounded-md cursor-default" style={{ border: line, color: "var(--text-tertiary)" }} aria-disabled="true">
                  Not available yet
                </span>
              ) : (
                <Link to={startPath} className="mt-auto block text-center text-sm font-medium px-5 py-3 rounded-md" style={primaryButton}>{startText}</Link>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="max-w-6xl mx-auto px-5 sm:px-8 py-24 text-center" style={{ borderTop: line }}>
        <h2 className="text-3xl sm:text-5xl font-semibold" style={{ letterSpacing: "-0.03em" }}>Ready to get started?</h2>
        <p className="text-lg mt-4 mb-9" style={{ color: "var(--text-tertiary)" }}>Set up your first workspace in under a minute.</p>
        <Link to={startPath} className="inline-flex items-center gap-2 px-5 py-3 rounded-md text-sm font-medium" style={primaryButton}>
          {startText} <ArrowRight className="w-4 h-4" />
        </Link>
      </section>

      <footer style={{ borderTop: line }}>
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-sm" style={{ color: "var(--text-tertiary)" }}>
          <p>© 2026 MeetTask</p>
          <div className="flex items-center gap-6">
            <a href="#features" className="hover:underline underline-offset-4">Features</a>
            <a href="#pricing" className="hover:underline underline-offset-4">Pricing</a>
            {token
              ? <Link to="/dashboard" className="hover:underline underline-offset-4">Dashboard</Link>
              : <Link to="/login" className="hover:underline underline-offset-4">Log in</Link>}
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Home;
