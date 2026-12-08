import { Link, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, FileText, CalendarDays, Sparkles } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import ThemeToggle from "../components/ThemeToggle";

const line = "1px solid var(--border-primary)";
const INK = "#111827"; // text that sits on the lime accent, same in light and dark mode
const lime = { background: "var(--accent-secondary)", color: INK };
const primaryButton = { background: "var(--accent-primary)", color: "var(--text-inverse)" };
const floatCard = { background: "var(--bg-elevated)", border: "1px solid var(--border-secondary)", boxShadow: "var(--shadow-xl)" };
const mono = { fontFamily: "var(--font-mono)" };

const steps = [
  {
    title: "Paste the notes",
    text: "Drop in the notes or transcript from any meeting, exactly as you wrote them. Bullets or plain lines both work.",
    tags: ["Up to 20,000 characters", "Nothing is created yet"],
  },
  {
    title: "Review the tasks",
    text: "MeetTask pulls out the action items with an owner, a due date and a priority. Fix anything, untick what you don't need, then create them in one go.",
    tags: ["Owners", "Due dates", "Priority"],
  },
  {
    title: "See what got done",
    text: "Every meeting gets its own page with a follow-through score. Next time you paste notes, it reminds you what is still open from the last one.",
    tags: ["Follow-through score", "Still-open reminder"],
  },
];

const tiles = [
  { title: "Roles that fit a team", text: "Owner, admin, manager and member, each with the right permissions." },
  { title: "Notifications", text: "Know the moment you are invited to a workspace or given a task." },
  { title: "Overdue is obvious", text: "Late and due-soon tasks are highlighted so nothing slips.", inverse: true },
  { title: "Your view, team view", text: "One page for your own tasks, one for everything the team is doing." },
];

const wideTiles = [
  { title: "Unlimited workspaces and tasks", text: "Give each team its own workspace and invite people by email." },
  { title: "Light and dark mode", text: "Works on phones, tablets and laptops, in whichever theme you prefer." },
];

const plans = [
  {
    name: "Free",
    price: "$0",
    note: "forever",
    text: "For individuals and small teams",
    items: ["Unlimited workspaces and tasks", "Tasks from meeting notes", "Meetings page and follow-through score", "Roles, assignments and notifications"],
  },
  {
    name: "Pro",
    price: "Coming soon",
    text: "For growing teams and businesses",
    items: ["Everything in Free", "Audio upload to transcript", "Morning digest email", "Priority support"],
    disabled: true,
  },
];

const Label = ({ children, center }) => (
  <p className={`text-xs font-medium uppercase mb-4 ${center ? "text-center" : ""}`} style={{ color: "var(--text-tertiary)", letterSpacing: "0.14em" }}>{children}</p>
);

/** Fades a block up as it scrolls into view. Does nothing for people who prefer reduced motion. */
const Reveal = ({ children, delay = 0, className = "", style }) => {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className} style={style}>{children}</div>;
  return (
    <motion.div
      className={className}
      style={style}
      initial={{ opacity: 0, y: 24 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.5, delay, ease: [0.16, 1, 0.3, 1] }}
    >
      {children}
    </motion.div>
  );
};

const Bar = ({ percent, done }) => (
  <div className="h-1 rounded-full overflow-hidden" style={{ background: "var(--border-primary)" }}>
    <div className="h-full rounded-full" style={{ width: `${percent}%`, background: done ? "var(--tone-green)" : "var(--text-primary)" }} />
  </div>
);

const Tick = ({ on = true }) => (
  <span className="w-3.5 h-3.5 rounded-[4px] flex items-center justify-center shrink-0" style={on ? lime : { border: "1px solid var(--border-secondary)" }}>
    {on && <Check className="w-2.5 h-2.5" strokeWidth={3} />}
  </span>
);

const CardHead = ({ icon: Icon, children }) => (
  <p className="flex items-center gap-1.5 text-[10px] uppercase mb-3" style={{ ...mono, color: "var(--text-muted)", letterSpacing: "0.08em" }}>
    <Icon className="w-3 h-3" /> {children}
  </p>
);

// The five small product cards under the headline, left to right
const fanCards = [
  {
    key: "notes",
    body: (
      <>
        <CardHead icon={FileText}>Meeting notes</CardHead>
        <p className="text-xs font-semibold mb-2">Weekly sync</p>
        <div className="space-y-1.5 text-[11px] leading-snug" style={{ color: "var(--text-tertiary)" }}>
          <p>- Send the client proposal by Friday</p>
          <p>- Book the venue for the offsite</p>
          <p>- Review the pricing page tomorrow</p>
        </div>
      </>
    ),
  },
  {
    key: "review",
    body: (
      <>
        <CardHead icon={Sparkles}>Found 3 tasks</CardHead>
        <div className="space-y-2 text-[11px]">
          {["Send the client proposal", "Book the venue", "Review the pricing page"].map((task) => (
            <p key={task} className="flex items-center gap-2"><Tick /> <span className="truncate">{task}</span></p>
          ))}
        </div>
        <p className="mt-3 text-[11px] font-semibold text-center py-1.5 rounded-md" style={primaryButton}>Create 3 tasks</p>
      </>
    ),
  },
  {
    key: "score",
    accent: true,
    body: (
      <>
        <p className="text-[10px] uppercase mb-2" style={{ ...mono, letterSpacing: "0.08em", opacity: 0.7 }}>Follow-through</p>
        <p className="text-5xl font-semibold leading-none" style={{ letterSpacing: "-0.04em", fontFamily: "var(--font-heading)" }}>67%</p>
        <div className="h-1.5 rounded-full overflow-hidden mt-4" style={{ background: "rgba(17,24,39,0.18)" }}>
          <div className="h-full rounded-full" style={{ width: "67%", background: INK }} />
        </div>
        <p className="text-[11px] font-medium mt-2">2 of 3 done · 1 still open</p>
      </>
    ),
  },
  {
    key: "task",
    body: (
      <>
        <CardHead icon={Check}>Task</CardHead>
        <p className="text-xs font-semibold">Send the client proposal</p>
        <p className="flex items-center gap-1 text-[10px] mt-1" style={{ color: "var(--text-muted)" }}><FileText className="w-3 h-3" /> Weekly sync</p>
        <div className="flex items-center gap-2 mt-3 text-[10px]">
          <span className="px-1.5 py-0.5 rounded font-semibold" style={{ color: "var(--tone-blue)", border: "1px solid var(--tone-blue)" }}>In Progress</span>
          <span className="flex items-center gap-1" style={{ color: "var(--text-tertiary)" }}><CalendarDays className="w-3 h-3" /> Fri</span>
        </div>
      </>
    ),
  },
  {
    key: "meetings",
    body: (
      <>
        <CardHead icon={FileText}>Meetings</CardHead>
        <div className="space-y-3 text-[11px]">
          <div>
            <p className="flex justify-between gap-2 mb-1.5"><span className="font-semibold truncate">Weekly sync</span><span style={{ color: "var(--text-tertiary)" }}>2 of 3</span></p>
            <Bar percent={67} />
          </div>
          <div>
            <p className="flex justify-between gap-2 mb-1.5"><span className="font-semibold truncate">Client kickoff</span><span style={{ color: "var(--tone-green)" }}>5 of 5</span></p>
            <Bar percent={100} done />
          </div>
        </div>
      </>
    ),
  },
];

const Home = () => {
  const { token, logout } = useAuth();
  const navigate = useNavigate();
  const reduce = useReducedMotion();

  const handleLogout = () => {
    logout();
    navigate("/", { replace: true });
  };

  const startPath = token ? "/dashboard" : "/register";
  const startText = token ? "Open dashboard" : "Get started";

  return (
    <div className="min-h-screen overflow-x-clip" style={{ background: "var(--bg-primary)", color: "var(--text-primary)" }}>
      <nav className="sticky top-0 z-50" style={{ background: "var(--bg-primary)", borderBottom: line }}>
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2 font-semibold text-lg" style={{ color: "var(--text-primary)" }}>
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: "var(--accent-secondary)" }} aria-hidden="true" />
            MeetTask
          </Link>

          <div className="hidden md:flex items-center gap-8 text-sm" style={{ color: "var(--text-tertiary)" }}>
            <a href="#how" className="py-2 hover:underline underline-offset-4">How it works</a>
            <a href="#features" className="py-2 hover:underline underline-offset-4">What you get</a>
            <a href="#pricing" className="py-2 hover:underline underline-offset-4">Pricing</a>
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

      {/* Hero: headline, then a fan of small product cards */}
      <header className="relative pt-16 sm:pt-24 pb-10 sm:pb-16">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 text-center">
          <Label center>Meeting notes in · tracked tasks out</Label>
          <h1 className="font-semibold max-w-4xl mx-auto" style={{ fontSize: "clamp(2.25rem, 6.2vw, 4.5rem)", lineHeight: 1.05, letterSpacing: "-0.035em" }}>
            Your meeting notes, turned into tasks that <span className="px-2 rounded-md whitespace-nowrap" style={lime}>get done.</span>
          </h1>
          <p className="text-base sm:text-xl mt-6 max-w-2xl mx-auto" style={{ color: "var(--text-tertiary)" }}>
            Paste the notes from any meeting. MeetTask pulls out the action items, gives each one an owner and a due date, and shows how much of it actually got done.
          </p>
          <div className="flex items-center justify-center gap-x-6 gap-y-3 flex-wrap mt-9">
            <Link to={startPath} className="inline-flex items-center gap-2 px-5 py-3 rounded-md text-sm font-medium" style={primaryButton}>
              {startText} <ArrowRight className="w-4 h-4" />
            </Link>
            <a href="#how" className="py-2 text-sm font-medium hover:underline underline-offset-4" style={{ color: "var(--text-secondary)" }}>
              See how it works
            </a>
          </div>
          <p className="text-sm mt-5" style={{ color: "var(--text-muted)" }}>Free to use. No credit card required.</p>
        </div>

        <div className="relative mt-12 sm:mt-16" aria-hidden="true">
          <div className="absolute inset-x-0 top-0 h-full pointer-events-none" style={{ background: "radial-gradient(ellipse 50% 60% at 50% 45%, rgba(204,255,0,0.13), transparent 70%)" }} />
          <div className="hero-fan relative flex items-start gap-4 lg:gap-0 lg:justify-center overflow-x-auto lg:overflow-visible px-5 sm:px-8 pt-4 pb-10 snap-x snap-mandatory">
            {fanCards.map((card, index) => (
              <div key={card.key} className={`fan-card fan-card-${index + 1} shrink-0 snap-center w-60 lg:w-48 xl:w-60 lg:-mx-1`}>
                <motion.div
                  className="rounded-xl p-4 text-left h-full"
                  style={card.accent ? { ...lime, boxShadow: "var(--shadow-xl)" } : floatCard}
                  initial={reduce ? false : { opacity: 0, y: 30 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.6, delay: 0.15 + index * 0.08, ease: [0.16, 1, 0.3, 1] }}
                  whileHover={reduce ? undefined : { y: -6 }}
                >
                  {card.body}
                </motion.div>
              </div>
            ))}
          </div>
        </div>
      </header>

      {/* How it works: three tabbed cards */}
      <section id="how" className="scroll-mt-20 max-w-6xl mx-auto px-5 sm:px-8 py-20" style={{ borderTop: line }}>
        <Label>How it works</Label>
        <h2 className="text-3xl sm:text-4xl font-semibold max-w-xl" style={{ letterSpacing: "-0.025em" }}>From meeting to done in three steps.</h2>
        <div className="grid md:grid-cols-3 gap-x-5 gap-y-10 mt-14">
          {steps.map((step, index) => (
            <Reveal key={step.title} delay={index * 0.08} className="flex flex-col">
              <span
                className="self-start px-3 py-1.5 text-[11px] font-semibold uppercase rounded-t-lg"
                style={{ ...mono, letterSpacing: "0.1em", ...(index === 2 ? lime : { background: "var(--text-primary)", color: "var(--bg-primary)" }) }}
              >
                Step 0{index + 1}
              </span>
              <div className="flex-1 flex flex-col rounded-lg rounded-tl-none p-6" style={{ border: "1px solid var(--text-primary)" }}>
                <h3 className="text-xl font-semibold mb-3" style={{ letterSpacing: "-0.02em" }}>{step.title}</h3>
                <p className="text-sm leading-relaxed mb-6" style={{ color: "var(--text-tertiary)" }}>{step.text}</p>
                <div className="mt-auto flex flex-wrap gap-2">
                  {step.tags.map((tag) => (
                    <span key={tag} className="px-2.5 py-1 rounded-full text-xs" style={{ border: line, color: "var(--text-secondary)" }}>{tag}</span>
                  ))}
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      {/* What you get: mixed-size tiles */}
      <section id="features" className="scroll-mt-20 max-w-6xl mx-auto px-5 sm:px-8 py-20" style={{ borderTop: line }}>
        <Label>What you get</Label>
        <h2 className="text-3xl sm:text-4xl font-semibold max-w-xl" style={{ letterSpacing: "-0.025em" }}>Everything a small team needs to finish what it agreed.</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-14">
          <Reveal className="sm:col-span-2 lg:row-span-2 rounded-xl p-7 sm:p-8 flex flex-col min-h-[320px]" style={lime}>
            <p className="text-xs uppercase mb-3" style={{ ...mono, letterSpacing: "0.1em", opacity: 0.7 }}>The part other tools skip</p>
            <h3 className="text-2xl sm:text-3xl font-semibold max-w-sm" style={{ letterSpacing: "-0.025em" }}>A follow-through score for every meeting.</h3>
            <p className="text-sm mt-3 max-w-sm" style={{ opacity: 0.8 }}>See how many of the action items from each meeting are actually finished, and which ones are still open.</p>
            <div className="mt-auto pt-8 space-y-3" aria-hidden="true">
              {[["Weekly sync", 67, "2 of 3"], ["Client kickoff", 100, "5 of 5"], ["Sprint planning", 40, "2 of 5"]].map(([name, percent, count]) => (
                <div key={name} className="flex items-center gap-3 text-xs font-medium">
                  <span className="w-28 truncate">{name}</span>
                  <span className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ background: "rgba(17,24,39,0.18)" }}>
                    <span className="block h-full rounded-full" style={{ width: `${percent}%`, background: INK }} />
                  </span>
                  <span className="w-10 text-right">{count}</span>
                </div>
              ))}
            </div>
          </Reveal>
          {tiles.map((tile, index) => (
            <Reveal
              key={tile.title}
              delay={0.05 + index * 0.05}
              className="rounded-xl p-6 flex flex-col justify-end min-h-[152px]"
              style={tile.inverse ? { background: "var(--text-primary)", color: "var(--bg-primary)" } : { border: line }}
            >
              <h3 className="text-base font-semibold mb-1.5">{tile.title}</h3>
              <p className="text-sm leading-relaxed" style={{ color: tile.inverse ? "inherit" : "var(--text-tertiary)", opacity: tile.inverse ? 0.75 : 1 }}>{tile.text}</p>
            </Reveal>
          ))}
          {wideTiles.map((tile, index) => (
            <Reveal key={tile.title} delay={index * 0.05} className="sm:col-span-2 rounded-xl p-6" style={{ border: line }}>
              <h3 className="text-base font-semibold mb-1.5">{tile.title}</h3>
              <p className="text-sm leading-relaxed" style={{ color: "var(--text-tertiary)" }}>{tile.text}</p>
            </Reveal>
          ))}
        </div>
      </section>

      {/* Statement band: one line in very large type */}
      <section style={{ borderTop: line }}>
        <Reveal className="max-w-6xl mx-auto px-5 sm:px-8 py-20 sm:py-28">
          <p className="text-xs uppercase mb-6" style={{ ...mono, color: "var(--text-tertiary)", letterSpacing: "0.14em" }}>After the meeting</p>
          <p className="font-semibold" style={{ fontFamily: "var(--font-heading)", fontSize: "clamp(2.5rem, 10vw, 8rem)", lineHeight: 0.98, letterSpacing: "-0.045em" }}>
            Meetings end.<br />
            The work <span className="inline-block px-[0.12em] rounded-[0.08em]" style={lime}>shouldn't.</span>
          </p>
        </Reveal>
      </section>

      <section id="pricing" className="scroll-mt-20 max-w-6xl mx-auto px-5 sm:px-8 py-20" style={{ borderTop: line }}>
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

      {/* Closing call to action */}
      <section style={{ borderTop: line }}>
        <Reveal className="max-w-6xl mx-auto px-5 sm:px-8 py-20 sm:py-28 flex flex-col md:flex-row md:items-end md:justify-between gap-10">
          <h2 className="font-semibold max-w-3xl" style={{ fontSize: "clamp(2.25rem, 7vw, 5.5rem)", lineHeight: 1, letterSpacing: "-0.04em" }}>
            Bring the notes from your next meeting.
          </h2>
          <div className="shrink-0">
            <p className="text-base mb-5 max-w-xs" style={{ color: "var(--text-tertiary)" }}>Set up your first workspace in under a minute.</p>
            <Link to={startPath} className="inline-flex items-center gap-2 px-6 py-3.5 rounded-md text-sm font-semibold" style={lime}>
              {startText} <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </Reveal>
      </section>

      <footer style={{ borderTop: line }}>
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-sm" style={{ color: "var(--text-tertiary)" }}>
          <p>© 2026 MeetTask</p>
          <div className="flex items-center gap-6">
            <a href="#how" className="py-2 hover:underline underline-offset-4">How it works</a>
            <a href="#pricing" className="py-2 hover:underline underline-offset-4">Pricing</a>
            {token
              ? <Link to="/dashboard" className="py-2 hover:underline underline-offset-4">Dashboard</Link>
              : <Link to="/login" className="py-2 hover:underline underline-offset-4">Log in</Link>}
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Home;
