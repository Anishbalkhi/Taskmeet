import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { useAuth } from "../context/AuthContext";
import { ArrowRight, Users, Bell, Target, UserCheck, Crown, Check } from "lucide-react";
import ThemeToggle from "../components/ThemeToggle";
import ScribbleBuddy from "../components/common/ScribbleBuddy";

// Small lower-case label that sits above headings and inside coloured panels.
const Pill = ({ children, tone = "auto" }) => {
  const styles = {
    auto: { background: 'var(--accent-primary)', color: 'var(--text-inverse)' },
    light: { background: '#ffffff', color: '#111827' },
    dark: { background: '#111827', color: '#ffffff' },
  };
  return <span className="inline-block text-[11px] font-semibold px-2.5 py-1 rounded-full" style={styles[tone]}>{children}</span>;
};

const SectionHeading = ({ label, title, text }) => (
  <div className="text-center mb-12">
    <Pill>{label}</Pill>
    <h2 className="doodle-text text-4xl sm:text-6xl mt-3" style={{ color: 'var(--text-primary)' }}>{title}</h2>
    {text && <p className="text-lg mt-3 max-w-2xl mx-auto" style={{ color: 'var(--text-tertiary)' }}>{text}</p>}
  </div>
);

const TickList = ({ items, ink }) => (
  <ul className="space-y-3">
    {items.map((item) => (
      <li key={item} className="flex items-center gap-3 font-medium" style={{ color: ink || 'var(--text-secondary)' }}>
        <span className="w-6 h-6 rounded-md flex items-center justify-center shrink-0" style={{ background: '#a3e635', color: '#111827' }}>
          <Check className="w-4 h-4" strokeWidth={3} />
        </span>
        {item}
      </li>
    ))}
  </ul>
);

const Home = () => {
  const { token, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/", { replace: true });
  };

  const features = [
    {
      icon: Target,
      title: "Task tracking",
      description: "Create tasks with a status, priority and due date. Overdue work is highlighted so nothing slips."
    },
    {
      icon: Users,
      title: "Team workspaces",
      description: "Give each team its own workspace with owner, admin, manager and member roles."
    },
    {
      icon: UserCheck,
      title: "Assign and follow up",
      description: "Assign tasks to teammates and see who is working on what from one team view."
    },
    {
      icon: Bell,
      title: "Notifications",
      description: "Get notified in the app when you are invited to a workspace or assigned a task."
    }
  ];

  // One card per weekday, each with its own colour and mascot mood.
  const week = [
    { day: "Mon", mood: "focused", text: "Plan the week", bg: "#2bb3a3", ink: "#ffffff" },
    { day: "Tue", mood: "happy", text: "Hand out tasks", bg: "#f2622e", ink: "#ffffff" },
    { day: "Wed", mood: "stressed", text: "Midweek wobble", bg: "#f7b32b", ink: "#111827" },
    { day: "Thu", mood: "focused", text: "Catch up", bg: "#e8476f", ink: "#ffffff" },
    { day: "Fri", mood: "proud", text: "Ship it", bg: "#3d8fd1", ink: "#ffffff" },
    { day: "Sat", mood: "sleepy", text: "Switch off", bg: "#e03a3e", ink: "#ffffff" },
    { day: "Sun", mood: "happy", text: "Reset", bg: "#4263eb", ink: "#ffffff" },
  ];

  const footerColumns = [
    { label: "product", items: [{ text: "Features", href: "#features" }, { text: "Pricing", href: "#pricing" }] },
    { label: "account", items: token ? [{ text: "Open dashboard", to: "/dashboard" }] : [{ text: "Sign in", to: "/login" }, { text: "Create account", to: "/register" }] },
    { label: "motto", items: [{ text: "Action cures anxiety." }, { text: "One task at a time." }] },
  ];

  // The hero preview: a tiny board drawn in the doodle style.
  const board = [
    { title: "To do", mood: "focused", bg: "#f7b32b", ink: "#111827", tilt: -2, tasks: ["Review landing page copy", "Collect testimonials"] },
    { title: "In progress", mood: "happy", bg: "#3d8fd1", ink: "#ffffff", tilt: 1.5, tasks: ["Draft campaign brief", "Update the deck"] },
    { title: "Done", mood: "proud", bg: "#0f8f80", ink: "#ffffff", tilt: -1, done: true, tasks: ["Publish blog post", "Send invoices"] },
  ];

  const featureColors = ["#0f8f80", "#d9480f", "#d6336c", "#4263eb"];

  const roles = [
    { label: "owner", mood: "proud", text: "Sees everything", crown: true },
    { label: "manager", mood: "focused", text: "Sees the team" },
    { label: "member", mood: "happy", text: "Sees their tasks" },
  ];

  const benefits = [
    "Unlimited workspaces and tasks",
    "Role-based permissions",
    "Invite teammates by email",
    "In-app notifications",
    "Due-soon and overdue highlighting",
    "Light and dark mode"
  ];

  return (
    <div className="min-h-screen" style={{ background: 'var(--bg-secondary)' }}>

      
      <motion.nav
        className="sticky top-0 z-50 backdrop-blur-md"
        style={{
          background: 'var(--bg-primary)cc',  
          borderBottom: '1px solid var(--border-primary)',
          boxShadow: 'var(--shadow-sm)'
        }}
        initial={{ y: -100 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 py-4">
          <div className="flex justify-between items-center">
            
            <Link to="/" className="flex items-center gap-3 group">
              <motion.div
                className="w-11 h-11 relative"
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                
                <div
                  className="absolute inset-0 rounded-2xl shadow-2xl transition-all duration-500"
                  style={{
                    background: 'linear-gradient(to bottom right, var(--accent-primary), var(--text-primary))'
                  }}
                ></div>

                
                <div
                  className="absolute inset-0 rounded-2xl border-2 transition-all duration-500"
                  style={{ borderColor: 'var(--border-secondary)' }}
                ></div>

                
                <div className="absolute inset-0 flex items-center justify-center">
                  <svg
                    className="w-6 h-6 drop-shadow-lg"
                    style={{ color: 'var(--text-inverse)' }}
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    
                    <circle cx="12" cy="12" r="10" strokeWidth="2" opacity="0.3" />
                    <path d="M9 12l2 2 4-4" />
                    <path d="M12 2v4M12 18v4M2 12h4M18 12h4" opacity="0.5" strokeWidth="1.5" />
                  </svg>
                </div>

                
                <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/20 to-transparent rounded-2xl opacity-0 group-hover:opacity-100 transition-all duration-500 blur-sm"></div>

                
                <div className="absolute -inset-1 bg-gradient-to-br from-gray-700/30 via-gray-600/20 to-gray-500/30 rounded-2xl blur-lg opacity-0 group-hover:opacity-70 transition-all duration-500 -z-10"></div>
              </motion.div>

              <div className="flex flex-col">
                <span className="text-xl font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>
                  MeetTask
                </span>
                <span
                  className="text-[10px] -mt-0.5 hidden sm:block font-medium tracking-wide"
                  style={{ color: 'var(--text-tertiary)' }}
                >
                  Meet. Transcribe. Execute.
                </span>
              </div>
            </Link>

            
            <div className="hidden md:flex items-center gap-8">
              {['Features', 'Benefits', 'Pricing'].map((item, index) => (
                <motion.a
                  key={item}
                  href={`#${item.toLowerCase()}`}
                  className="font-medium transition-colors text-sm relative group"
                  style={{ color: 'var(--text-secondary)' }}
                  onMouseEnter={(e) => e.currentTarget.style.color = 'var(--text-primary)'}
                  onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-secondary)'}
                  initial={{ opacity: 0, y: -20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.03 }}
                >
                  {item}
                  <span className="absolute -bottom-1 left-0 w-0 h-0.5 bg-gradient-to-r from-blue-600 to-purple-600 group-hover:w-full transition-all duration-300"></span>
                </motion.a>
              ))}

              
              <ThemeToggle />
            </div>

            
            <motion.div
              className="flex items-center gap-3"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.05 }}
            >
              {token ? (
                <>
                  <Link
                    to="/dashboard"
                    className="hidden sm:inline-block font-medium transition-colors text-sm px-4 py-2 rounded-lg"
                    style={{ color: 'var(--text-secondary)', background: 'transparent' }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.color = 'var(--text-primary)';
                      e.currentTarget.style.background = 'var(--bg-hover)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.color = 'var(--text-secondary)';
                      e.currentTarget.style.background = 'transparent';
                    }}
                  >
                    Dashboard
                  </Link>
                  <motion.button
                    onClick={handleLogout}
                    className="px-5 py-2.5 rounded-lg font-medium transition-all text-sm shadow-lg hover:shadow-xl"
                    style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
                    onMouseEnter={(e) => e.currentTarget.style.background = 'var(--accent-hover)'}
                    onMouseLeave={(e) => e.currentTarget.style.background = 'var(--accent-primary)'}
                    whileHover={{ scale: 1.05 }}
                    whileTap={{ scale: 0.95 }}
                  >
                    Logout
                  </motion.button>
                </>
              ) : (
                <>
                  <Link
                    to="/login"
                    className="hidden sm:inline-block font-medium transition-colors text-sm px-4 py-2 rounded-lg"
                    style={{ color: 'var(--text-secondary)', background: 'transparent' }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.color = 'var(--text-primary)';
                      e.currentTarget.style.background = 'var(--bg-hover)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.color = 'var(--text-secondary)';
                      e.currentTarget.style.background = 'transparent';
                    }}
                  >
                    Login
                  </Link>
                  <Link
                    to="/register"
                    className="px-5 py-2.5 rounded-lg font-medium transition-opacity text-sm shadow-lg hover:opacity-90 flex items-center gap-2"
                    style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
                  >
                    Get Started
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </>
              )}
            </motion.div>
          </div>
        </div>
      </motion.nav>

      
      <section className="pt-14 pb-20 px-6 overflow-hidden" style={{ background: 'var(--bg-secondary)' }}>
        <div className="max-w-6xl mx-auto text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            <div className="flex items-end justify-center gap-2 sm:gap-4 mb-4" style={{ color: 'var(--text-primary)' }} aria-hidden="true">
              <ScribbleBuddy mood="stressed" size={62} />
              <span className="doodle-text text-3xl pb-5">→</span>
              <ScribbleBuddy mood="focused" size={62} />
              <span className="doodle-text text-3xl pb-5">→</span>
              <ScribbleBuddy mood="proud" size={78} />
            </div>
            <p className="doodle-text text-2xl sm:text-3xl mb-4" style={{ color: 'var(--text-tertiary)' }}>Action cures anxiety.</p>
            <h1 className="text-4xl sm:text-5xl md:text-7xl font-bold mb-6 leading-tight" style={{ color: 'var(--text-primary)' }}>
              <span className="block">Your team's tasks,</span>
              <span className="doodle-text inline-block px-2" style={{ backgroundImage: 'linear-gradient(transparent 62%, #f7b32b 62%, #f7b32b 92%, transparent 92%)' }}>
                finally in one place
              </span>
            </h1>
            <p className="text-xl mb-10 max-w-2xl mx-auto" style={{ color: 'var(--text-secondary)' }}>
              Create a workspace, invite your team, assign tasks and see what is due, overdue or done at a glance.
            </p>
            <div className="flex items-center justify-center gap-4 flex-wrap">
              <Link
                to={token ? "/dashboard" : "/register"}
                className="px-8 py-4 rounded-full font-semibold inline-flex items-center gap-2 text-base transition-transform hover:scale-105"
                style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
              >
                {token ? "Open your dashboard" : "Get Started - It's Free"}
                <ArrowRight className="w-5 h-5" />
              </Link>
              <a
                href="#features"
                className="px-8 py-4 rounded-full font-semibold border-2 text-base transition-transform hover:scale-105"
                style={{ color: 'var(--text-primary)', borderColor: 'var(--text-primary)' }}
              >
                See How It Works
              </a>
            </div>
            <p className="text-sm mt-6" style={{ color: 'var(--text-tertiary)' }}>Free to use. No credit card required.</p>
          </motion.div>

          <div className="mt-14 grid sm:grid-cols-3 gap-4 sm:gap-5 text-left max-w-4xl mx-auto" aria-hidden="true">
            {board.map((col, index) => (
              <motion.div
                key={col.title}
                className="rounded-2xl p-4"
                style={{ background: col.bg, color: col.ink, rotate: col.tilt }}
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                whileHover={{ rotate: 0, y: -4 }}
                transition={{ delay: 0.05 + index * 0.05, duration: 0.25 }}
              >
                <div className="flex items-center justify-between mb-3">
                  <span className="doodle-text text-2xl">{col.title}</span>
                  <span style={{ color: '#111827' }}><ScribbleBuddy mood={col.mood} size={44} color="#ffffff" /></span>
                </div>
                <ul className="space-y-2">
                  {col.tasks.map((task) => (
                    <li key={task} className="rounded-xl px-3 py-2 text-sm font-semibold flex items-center gap-2" style={{ background: 'rgba(255,255,255,0.94)', color: '#111827' }}>
                      <span className="w-4 h-4 rounded flex items-center justify-center shrink-0" style={{ border: '2px solid #111827', background: col.done ? '#111827' : 'transparent' }}>
                        {col.done && <Check className="w-3 h-3" strokeWidth={3} style={{ color: '#ffffff' }} />}
                      </span>
                      <span style={{ textDecoration: col.done ? 'line-through' : 'none' }}>{task}</span>
                    </li>
                  ))}
                </ul>
              </motion.div>
            ))}
          </div>
        </div>
      </section>


      <section id="features" className="py-20 px-6" style={{ background: 'var(--bg-secondary)' }}>
        <div className="max-w-6xl mx-auto">
          <SectionHeading label="features" title="What you can do with MeetTask" text="The essentials for keeping a team's work organised" />

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {features.map((feature, index) => (
              <motion.div
                key={feature.title}
                className="rounded-2xl p-6"
                style={{ background: featureColors[index % featureColors.length], color: '#ffffff' }}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                whileHover={{ y: -6 }}
                transition={{ delay: index * 0.05, duration: 0.2 }}
              >
                <div className="flex items-start justify-between">
                  <div className="w-12 h-12 rounded-xl flex items-center justify-center" style={{ background: '#ffffff', color: '#111827' }}>
                    <feature.icon className="w-6 h-6" />
                  </div>
                  <span className="doodle-text text-4xl leading-none" aria-hidden="true">0{index + 1}</span>
                </div>
                <h3 className="text-xl font-bold mt-6 mb-2" style={{ color: '#ffffff' }}>{feature.title}</h3>
                <p className="text-sm leading-relaxed" style={{ color: '#ffffff' }}>{feature.description}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>


      <section id="benefits" className="py-20 px-6" style={{ background: 'var(--bg-secondary)' }}>
        <div className="max-w-6xl mx-auto">
          <div className="grid md:grid-cols-2 gap-10 md:gap-12 items-center">
            <div>
              <Pill>benefits</Pill>
              <h2 className="doodle-text text-4xl sm:text-6xl mt-3 mb-5" style={{ color: 'var(--text-primary)' }}>
                Built for small teams that need clarity
              </h2>
              <p className="text-xl mb-8" style={{ color: 'var(--text-tertiary)' }}>
                Everyone sees their own tasks, managers see the whole team, and nobody has to ask "who is on this?"
              </p>
              <TickList items={benefits} />
            </div>

            <div className="rounded-3xl p-6 sm:p-10" style={{ background: '#f7b32b', color: '#111827' }}>
              <Pill tone="dark">who sees what</Pill>
              <p className="doodle-text text-3xl sm:text-4xl mt-3">One list. Three points of view.</p>
              <div className="grid grid-cols-3 gap-2 sm:gap-4 mt-8 items-end text-center">
                {roles.map((role) => (
                  <div key={role.label} className="flex flex-col items-center">
                    <span className="h-7 flex items-end">{role.crown && <Crown className="w-6 h-6" aria-hidden="true" />}</span>
                    <ScribbleBuddy mood={role.mood} size={role.crown ? 96 : 80} color="#ffffff" />
                    <span className="mt-2"><Pill tone="light">{role.label}</Pill></span>
                    <span className="text-xs sm:text-sm font-semibold mt-2">{role.text}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>


      <section className="py-20 px-6" style={{ background: 'var(--bg-secondary)' }}>
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-12">
            <h2 className="doodle-text text-5xl sm:text-6xl" style={{ color: 'var(--text-primary)' }}>A week with MeetTask</h2>
            <p className="text-lg mt-3" style={{ color: 'var(--text-tertiary)' }}>
              Every team has these seven days. Your task list keeps up with all of them.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 sm:gap-4">
            {week.map((d, index) => (
              <motion.div
                key={d.day}
                className="rounded-2xl px-3 pt-4 pb-5 text-center"
                style={{ background: d.bg, color: d.ink }}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                whileHover={{ y: -6, rotate: index % 2 ? 2 : -2 }}
                transition={{ delay: index * 0.04, duration: 0.2 }}
              >
                <p className="doodle-text text-2xl uppercase tracking-widest">{d.day}</p>
                <div className="flex justify-center my-2" style={{ color: '#111827' }}>
                  <ScribbleBuddy mood={d.mood} size={84} color="#ffffff" />
                </div>
                <p className="text-sm font-semibold">{d.text}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>


      <section id="pricing" className="py-20 px-6" style={{ background: 'var(--bg-secondary)' }}>
        <div className="max-w-4xl mx-auto">
          <SectionHeading label="pricing" title="Simple, transparent pricing" text="MeetTask is free while we build out paid features." />

          <div className="grid md:grid-cols-2 gap-5">
            <div className="rounded-3xl p-8 text-left" style={{ background: 'var(--card-bg)', border: '2px solid var(--text-primary)' }}>
              <h3 className="doodle-text text-4xl" style={{ color: 'var(--text-primary)' }}>Free</h3>
              <p className="mt-1 mb-6" style={{ color: 'var(--text-tertiary)' }}>Perfect for individuals and small teams</p>
              <div className="mb-6">
                <span className="text-5xl font-bold" style={{ color: 'var(--text-primary)' }}>$0</span>
                <span style={{ color: 'var(--text-tertiary)' }}>/forever</span>
              </div>
              <div className="mb-8">
                <TickList items={["Unlimited workspaces and tasks", "Invite your whole team", "Roles, assignments and notifications"]} />
              </div>
              <Link
                to={token ? "/dashboard" : "/register"}
                className="block w-full px-6 py-3 rounded-full font-semibold text-center transition-transform hover:scale-[1.02]"
                style={{ background: 'var(--accent-primary)', color: 'var(--text-inverse)' }}
              >
                {token ? "Open your dashboard" : "Get Started Free"}
              </Link>
            </div>

            <div className="rounded-3xl p-8 text-left relative overflow-hidden" style={{ background: '#d6336c', color: '#ffffff' }}>
              <div className="absolute top-5 right-5"><Pill tone="light">coming soon</Pill></div>
              <h3 className="doodle-text text-4xl" style={{ color: '#ffffff' }}>Pro</h3>
              <p className="mt-1 mb-6" style={{ color: '#ffffff' }}>For growing teams and businesses</p>
              <div className="mb-6">
                <span className="text-3xl font-bold">Not available yet</span>
              </div>
              <div className="mb-8">
                <TickList ink="#ffffff" items={["Everything in Free", "Unlimited team members", "Meeting notes to tasks", "Priority support"]} />
              </div>
              <span
                className="block w-full px-6 py-3 rounded-full font-semibold text-center cursor-default"
                style={{ background: 'rgba(255,255,255,0.2)', color: '#ffffff' }}
                aria-disabled="true"
              >
                Coming soon
              </span>
              <div className="absolute hidden sm:block" style={{ right: '6%', top: '24%', transform: 'rotate(8deg)', color: '#111827' }} aria-hidden="true">
                <ScribbleBuddy mood="sleepy" size={84} color="#ffffff" />
              </div>
            </div>
          </div>
        </div>
      </section>


      <section className="px-3 sm:px-6 pt-6" style={{ background: 'var(--bg-secondary)' }}>
        <div className="max-w-7xl mx-auto rounded-3xl px-6 py-14 text-center" style={{ background: '#f7b32b', color: '#111827' }}>
          <div className="flex justify-center mb-2" aria-hidden="true"><ScribbleBuddy mood="proud" size={96} color="#ffffff" /></div>
          <h2 className="doodle-text text-4xl sm:text-6xl">Ready to get started?</h2>
          <p className="text-lg sm:text-xl mt-3 mb-8">Set up your first workspace in under a minute.</p>
          <Link
            to={token ? "/dashboard" : "/register"}
            className="inline-flex items-center gap-2 px-8 py-4 rounded-full font-semibold text-lg transition-transform hover:scale-105"
            style={{ background: '#111827', color: '#ffffff' }}
          >
            {token ? "Open your dashboard" : "Get Started Free"}
            <ArrowRight className="w-5 h-5" />
          </Link>
        </div>
      </section>


      <footer className="px-3 sm:px-6 pt-6 pb-3 sm:pb-6" style={{ background: 'var(--bg-secondary)' }}>
        <div className="max-w-7xl mx-auto rounded-3xl overflow-hidden relative" style={{ background: '#4263eb', color: '#ffffff' }}>
          <div className="grid sm:grid-cols-3 gap-8 p-6 sm:p-10">
            {footerColumns.map((col) => (
              <div key={col.label}>
                <span className="inline-block text-[11px] font-semibold px-2.5 py-1 rounded-full" style={{ background: '#ffffff', color: '#111827' }}>{col.label}</span>
                <ul className="mt-3 space-y-1 text-lg sm:text-xl font-bold">
                  {col.items.map((item) => (
                    <li key={item.text}>
                      {item.to ? (
                        <Link to={item.to} className="hover:underline" style={{ color: '#ffffff' }}>{item.text}</Link>
                      ) : item.href ? (
                        <a href={item.href} className="hover:underline" style={{ color: '#ffffff' }}>{item.text}</a>
                      ) : (
                        <span>{item.text}</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="relative px-3 sm:px-8 select-none" aria-hidden="true">
            <p
              className="doodle-text whitespace-nowrap text-center"
              style={{ fontSize: 'clamp(4rem, 19.5vw, 16rem)', lineHeight: 0.8, color: '#f4efe6', marginBottom: '-0.12em', maxWidth: 'none' }}
            >
              meettask
            </p>
            <div className="absolute hidden sm:block" style={{ left: '6%', bottom: '20%', transform: 'rotate(-12deg)', color: '#111827' }}><ScribbleBuddy mood="happy" size={92} /></div>
            <div className="absolute hidden sm:block" style={{ left: '41%', bottom: '44%', transform: 'rotate(8deg)', color: '#111827' }}><ScribbleBuddy mood="proud" size={84} /></div>
            <div className="absolute hidden sm:block" style={{ right: '15%', bottom: '34%', transform: 'rotate(10deg)', color: '#111827' }}><ScribbleBuddy mood="sleepy" size={88} /></div>
          </div>

          <p className="absolute top-4 right-4 sm:top-auto sm:bottom-3 text-[11px] font-semibold px-2.5 py-1 rounded-full" style={{ background: '#111827', color: '#ffffff' }}>
            © 2026 MeetTask
          </p>
        </div>
      </footer>
    </div>
  );
};

export default Home;
