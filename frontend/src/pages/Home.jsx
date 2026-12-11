import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, useInView, useReducedMotion } from "framer-motion";
import { ArrowRight, Check, FileText, CalendarDays, Sparkles, Plus } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import ThemeToggle from "../components/ThemeToggle";

const line = "2px solid var(--border-primary)";
const INK = "#14141f"; // text that sits on the tomato and pink surfaces, same in light and dark mode
const ON = "var(--accent-on)"; // text that sits on the cobalt accent
const lime = { background: "var(--accent-secondary)", color: ON };
const primaryButton = { background: "var(--accent-secondary)", color: ON };
const floatCard = { background: "var(--bg-elevated)" };
const track = "color-mix(in srgb, var(--text-primary) 16%, transparent)";
const mono = { fontFamily: "var(--font-mono)" };

const steps = [
  {
    title: "Paste the notes",
    text: "Drop in the notes or transcript from any meeting, exactly as you wrote them. Bullets or plain lines both work.",
    tags: ["Up to 60,000 characters", "Nothing is created yet"],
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
  { title: "Overdue is obvious", text: "Late and due-soon tasks are highlighted so nothing slips.", tone: "var(--retro-red)" },
  { title: "Your view, team view", text: "One page for your own tasks, one for everything the team is doing.", tone: "var(--retro-pink)" },
];

const wideTiles = [
  { title: "Unlimited workspaces and tasks", text: "Give each team its own workspace and invite people by email." },
  { title: "Light and dark mode", text: "Works on phones, tablets and laptops, in whichever theme you prefer." },
  { title: "No bot joins your call", text: "Live meetings are heard from your own browser tab. Nobody extra appears in the meeting." },
  { title: "MeetTask keeps no audio", text: "Sound is turned into text a minute at a time and only the text is saved. Delete a meeting's notes whenever you like." },
];

const plans = [
  {
    name: "Free",
    price: "$0",
    note: "forever",
    text: "For individuals and small teams",
    items: ["Unlimited workspaces and tasks", "Tasks from meeting notes or a recording", "Meetings page and follow-through score", "Calendar link and reminders for stale tasks", "Roles, assignments and notifications"],
  },
  {
    name: "Pro",
    price: "Coming soon",
    text: "For growing teams and businesses",
    items: ["Everything in Free", "Morning digest email", "Priority support"],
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
  <div className="h-1.5 rounded-full overflow-hidden" style={{ background: track }}>
    <div className="h-full rounded-full" style={{ width: `${percent}%`, background: done ? "var(--tone-green)" : "var(--text-primary)" }} />
  </div>
);

const Tick = ({ on = true }) => (
  <span className="w-3.5 h-3.5 rounded-[4px] flex items-center justify-center shrink-0" style={on ? { ...lime, border: "1.5px solid var(--text-primary)" } : { border: "1.5px solid var(--text-primary)" }}>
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
        <p className="mt-3 text-[11px] font-semibold text-center py-1.5 rounded-md" style={{ ...primaryButton, border: "1.5px solid var(--text-primary)" }}>Create 3 tasks</p>
      </>
    ),
  },
  {
    key: "score",
    accent: true,
    body: (
      <>
        <p className="text-[10px] uppercase mb-2" style={{ ...mono, letterSpacing: "0.08em", opacity: 0.7 }}>Follow-through</p>
        <p className="font-display text-5xl leading-none" style={{ letterSpacing: "-0.03em" }}>67%</p>
        <div className="h-1.5 rounded-full overflow-hidden mt-4" style={{ background: "rgba(255,253,247,0.28)" }}>
          <div className="h-full rounded-full" style={{ width: "67%", background: ON }} />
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

const demoNotes = ["- Send the client proposal by Friday", "- Book the venue for the offsite", "- Review the pricing page tomorrow"];
const demoTasks = [
  { title: "Send the client proposal", due: "Fri" },
  { title: "Book the venue", due: "No date" },
  { title: "Review the pricing page", due: "Tomorrow" },
];
const DEMO_STEPS = 12;

/** Looping walkthrough: notes appear, tasks are found, then get ticked off while the score fills. */
const NotesDemo = () => {
  const reduce = useReducedMotion();
  const ref = useRef(null);
  const inView = useInView(ref, { margin: "-80px" });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (reduce || !inView) return undefined;
    const timer = setInterval(() => setTick((t) => (t + 1) % DEMO_STEPS), 850);
    return () => clearInterval(timer);
  }, [reduce, inView]);

  // People who prefer reduced motion see the finished state instead of the loop
  const step = reduce ? 9 : tick;
  const notesShown = Math.min(step + 1, 3);
  const tasksShown = Math.max(0, Math.min(step - 3, 3));
  const doneCount = Math.max(0, Math.min(step - 7, 2));
  const percent = Math.round((doneCount / 3) * 100);
  const fade = (visible) => ({ opacity: visible ? 1 : 0, transform: visible ? "none" : "translateY(6px)", transition: "opacity 0.35s ease, transform 0.35s ease" });

  return (
    <div ref={ref} className="retro-card mt-14 rounded-xl overflow-hidden" style={{ background: "var(--bg-elevated)" }} aria-hidden="true">
      <div className="flex items-center gap-2 px-4 py-2.5 text-[11px] font-semibold uppercase" style={{ ...mono, ...lime, borderBottom: line, letterSpacing: "0.08em" }}>
        <span className="w-2 h-2 rounded-full" style={{ background: ON }} /> Watch it work
      </div>
      <div className="grid md:grid-cols-2">
        <div className="p-5 sm:p-6 min-h-[190px]" style={{ borderBottom: line }}>
          <p className="text-[11px] uppercase mb-3" style={{ ...mono, color: "var(--text-muted)", letterSpacing: "0.08em" }}>1 · Your notes</p>
          <p className="text-sm font-semibold mb-2">Weekly sync</p>
          <div className="space-y-1.5 text-sm" style={{ ...mono, color: "var(--text-tertiary)" }}>
            {demoNotes.map((note, index) => <p key={note} style={fade(index < notesShown)}>{note}</p>)}
          </div>
        </div>
        <div className="p-5 sm:p-6 min-h-[190px] md:border-l" style={{ borderColor: "var(--border-primary)", borderBottom: line }}>
          <p className="text-[11px] uppercase mb-3" style={{ ...mono, color: "var(--text-muted)", letterSpacing: "0.08em" }}>
            2 · {step === 3 ? "Finding tasks…" : tasksShown ? `Found ${tasksShown} task${tasksShown === 1 ? "" : "s"}` : "Tasks"}
          </p>
          <div className="space-y-2">
            {demoTasks.map((task, index) => (
              <div key={task.title} className="flex items-center gap-3 px-3 py-2 rounded-lg text-sm" style={{ border: line, ...fade(index < tasksShown) }}>
                <Tick on={index < doneCount} />
                <span className="flex-1 truncate" style={{ textDecoration: index < doneCount ? "line-through" : "none", color: index < doneCount ? "var(--text-muted)" : "var(--text-primary)" }}>{task.title}</span>
                <span className="text-xs shrink-0" style={{ color: "var(--text-tertiary)" }}>{task.due}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="flex items-center gap-4 px-5 sm:px-6 py-4">
        <p className="text-[11px] uppercase shrink-0" style={{ ...mono, color: "var(--text-muted)", letterSpacing: "0.08em" }}>3 · Follow-through</p>
        <div className="flex-1 h-2.5 rounded-full overflow-hidden" style={{ background: track, border: "1.5px solid var(--text-primary)" }}>
          <div className="h-full rounded-full" style={{ width: `${percent}%`, background: "var(--accent-secondary)", transition: "width 0.5s ease" }} />
        </div>
        <p className="text-sm font-semibold w-10 text-right">{percent}%</p>
      </div>
    </div>
  );
};

const faqs = [
  { q: "Do I need to record the meeting?", a: "No. Paste the notes you already typed, or a transcript from whatever tool you use. If you only have audio, upload a short recording, or let MeetTask listen to a live call from your own browser tab. No bot joins the call." },
  { q: "What happens to the audio?", a: "MeetTask does not save it. The sound is passed to Google's Gemini to be turned into text, and only the text is kept. You can delete a meeting's notes from its page at any time. Tell everyone in the meeting before you start listening." },
  { q: "What kind of notes work?", a: "Bullets or plain lines, up to 60,000 characters. A line like \"Send the proposal by Friday\" becomes a task with a due date, and if a line names someone in your workspace the task is given to them." },
  { q: "Are tasks created without asking me?", a: "No. You always see the list first. Rename a task, change its owner, date or priority, untick what you don't need, and only then create them." },
  { q: "What is the follow-through score?", a: "The share of a meeting's action items that are finished. Each meeting has its own page showing the score, the open items and who they are with." },
  { q: "How does it decide a meeting should be cancelled?", a: "Give repeating meetings the same name and MeetTask scores them together. Once there are three, it looks at how many action items got finished: most of them means keep, under a third or no action items at all means cancel, and anything in between means fix. Only owners, admins and managers see the verdict." },
  { q: "Who can see my team's tasks?", a: "Only the people you invite to the workspace. Each workspace is separate, with owner, admin, manager and member roles." },
  { q: "Is it free?", a: "Yes. Everything available today is free. A paid plan with extra features is planned for later." },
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
    <div className="retro min-h-screen overflow-x-clip" style={{ background: "var(--bg-primary)", color: "var(--text-primary)" }}>
      <nav className="sticky top-0 z-50" style={{ background: "var(--bg-primary)", borderBottom: line }}>
        <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
          <Link to="/" className="flex items-center gap-2 font-semibold text-lg" style={{ color: "var(--text-primary)" }}>
            <span className="w-2.5 h-2.5 rounded-full" style={{ background: "var(--accent-secondary)" }} aria-hidden="true" />
            MeetTask
          </Link>

          <div className="max-lg:hidden flex items-center gap-8 text-sm whitespace-nowrap" style={{ color: "var(--text-tertiary)" }}>
            <a href="#how" className="py-2 hover:underline underline-offset-4">How it works</a>
            <a href="#features" className="py-2 hover:underline underline-offset-4">What you get</a>
            <a href="#faq" className="py-2 hover:underline underline-offset-4">Questions</a>
            <a href="#pricing" className="py-2 hover:underline underline-offset-4">Pricing</a>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
            {token ? (
              <>
                <Link to="/dashboard" className="max-sm:hidden inline-block text-sm px-3 py-2" style={{ color: "var(--text-secondary)" }}>Dashboard</Link>
                <button onClick={handleLogout} className="retro-btn retro-btn-sm text-sm font-semibold px-4 py-2 rounded-md whitespace-nowrap" style={primaryButton}>Log out</button>
              </>
            ) : (
              <>
                <Link to="/login" className="max-sm:hidden inline-block text-sm px-3 py-2" style={{ color: "var(--text-secondary)" }}>Log in</Link>
                <Link to="/register" className="retro-btn retro-btn-sm text-sm font-semibold px-4 py-2 rounded-md whitespace-nowrap" style={primaryButton}>Get started</Link>
              </>
            )}
          </div>
        </div>
      </nav>

      {/* Hero: headline, then a fan of small product cards */}
      <header className="retro-dots relative pt-16 sm:pt-24 pb-10 sm:pb-16">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 text-center">
          <Label center>Meeting notes in · tracked tasks out</Label>
          <h1 className="max-w-4xl mx-auto" style={{ fontSize: "clamp(2.25rem, 6.2vw, 4.5rem)", lineHeight: 1.05, letterSpacing: "-0.035em" }}>
            Your meeting notes, turned into tasks that <span className="retro-mark px-2 rounded-md whitespace-nowrap" style={lime}>get done.</span>
          </h1>
          <p className="text-base sm:text-xl mt-6 max-w-2xl mx-auto" style={{ color: "var(--text-tertiary)" }}>
            Paste the notes from any meeting. MeetTask pulls out the action items, gives each one an owner and a due date, and shows how much of it actually got done.
          </p>
          <div className="flex items-center justify-center gap-x-6 gap-y-3 flex-wrap mt-9">
            <Link to={startPath} className="retro-btn inline-flex items-center gap-2 px-5 py-3 rounded-md text-sm font-semibold" style={primaryButton}>
              {startText} <ArrowRight className="w-4 h-4" />
            </Link>
            <a href="#how" className="py-2 text-sm font-medium hover:underline underline-offset-4" style={{ color: "var(--text-secondary)" }}>
              See how it works
            </a>
          </div>
          <p className="mt-6"><span className="retro-sticker">Free to use · No credit card</span></p>
        </div>

        <div className="relative mt-12 sm:mt-16" aria-hidden="true">
          <div className="hero-fan relative flex items-start gap-4 lg:gap-0 lg:justify-center overflow-x-auto lg:overflow-visible px-5 sm:px-8 pt-4 pb-10 snap-x snap-mandatory">
            {fanCards.map((card, index) => (
              <div key={card.key} className={`fan-card fan-card-${index + 1} shrink-0 snap-center w-60 lg:w-48 xl:w-60 lg:-mx-1`}>
                <motion.div
                  className="retro-card rounded-xl p-4 text-left h-full"
                  style={card.accent ? lime : floatCard}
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
                className="retro-tab self-start px-3 py-1.5 text-[11px] font-semibold uppercase rounded-t-lg"
                style={{ ...mono, letterSpacing: "0.1em", ...(index === 2 ? { background: "var(--retro-pink)", color: INK } : index === 1 ? { background: "var(--retro-red)", color: INK } : lime) }}
              >
                Step 0{index + 1}
              </span>
              <div className="retro-card flex-1 flex flex-col rounded-lg rounded-tl-none p-6" style={{ background: "var(--bg-elevated)" }}>
                <h3 className="text-xl font-semibold mb-3" style={{ letterSpacing: "-0.02em" }}>{step.title}</h3>
                <p className="text-sm leading-relaxed mb-6" style={{ color: "var(--text-tertiary)" }}>{step.text}</p>
                <div className="mt-auto flex flex-wrap gap-2">
                  {step.tags.map((tag) => (
                    <span key={tag} className="px-2.5 py-1 rounded-full text-xs font-medium" style={{ border: "1.5px solid var(--text-primary)", color: "var(--text-secondary)" }}>{tag}</span>
                  ))}
                </div>
              </div>
            </Reveal>
          ))}
        </div>
        <NotesDemo />
      </section>

      {/* What you get: mixed-size tiles */}
      <section id="features" className="scroll-mt-20 max-w-6xl mx-auto px-5 sm:px-8 py-20" style={{ borderTop: line }}>
        <Label>What you get</Label>
        <h2 className="text-3xl sm:text-4xl font-semibold max-w-xl" style={{ letterSpacing: "-0.025em" }}>Everything a small team needs to finish what it agreed.</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-14">
          <Reveal className="retro-card sm:col-span-2 lg:row-span-2 rounded-xl p-7 sm:p-8 flex flex-col min-h-[320px]" style={lime}>
            <p className="text-xs uppercase mb-3" style={{ ...mono, letterSpacing: "0.1em", opacity: 0.7 }}>The part other tools skip</p>
            <h3 className="text-2xl sm:text-3xl font-semibold max-w-sm" style={{ letterSpacing: "-0.025em" }}>A follow-through score for every meeting.</h3>
            <p className="text-sm mt-3 max-w-sm" style={{ opacity: 0.8 }}>See how many of the action items from each meeting are actually finished, and which ones are still open.</p>
            <div className="mt-auto pt-8 space-y-3" aria-hidden="true">
              {[["Weekly sync", 67, "2 of 3"], ["Client kickoff", 100, "5 of 5"], ["Sprint planning", 40, "2 of 5"]].map(([name, percent, count]) => (
                <div key={name} className="flex items-center gap-3 text-xs font-medium">
                  <span className="w-28 truncate">{name}</span>
                  <span className="flex-1 h-2.5 rounded-full overflow-hidden" style={{ background: "rgba(255,253,247,0.2)", border: `1.5px solid ${ON}` }}>
                    <span className="block h-full rounded-full" style={{ width: `${percent}%`, background: ON }} />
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
              className="retro-card rounded-xl p-6 flex flex-col justify-end min-h-[152px]"
              style={tile.tone ? { background: tile.tone, color: INK } : { background: "var(--bg-elevated)" }}
            >
              <h3 className="text-base font-semibold mb-1.5">{tile.title}</h3>
              <p className="text-sm leading-relaxed" style={{ color: tile.tone ? "inherit" : "var(--text-tertiary)", opacity: tile.tone ? 0.85 : 1 }}>{tile.text}</p>
            </Reveal>
          ))}
          {wideTiles.map((tile, index) => (
            <Reveal key={tile.title} delay={index * 0.05} className="retro-card sm:col-span-2 rounded-xl p-6" style={{ background: "var(--bg-elevated)" }}>
              <h3 className="text-base font-semibold mb-1.5">{tile.title}</h3>
              <p className="text-sm leading-relaxed" style={{ color: "var(--text-tertiary)" }}>{tile.text}</p>
            </Reveal>
          ))}
          <Reveal className="retro-card sm:col-span-2 lg:col-span-4 rounded-xl p-6 sm:p-7 flex flex-col md:flex-row md:items-center gap-5 md:gap-8" style={{ background: "var(--retro-pink)", color: INK }}>
            <div className="flex-1 min-w-0">
              <p className="text-xs uppercase mb-2" style={{ ...mono, letterSpacing: "0.1em", opacity: 0.7 }}>For repeating meetings</p>
              <h3 className="text-xl sm:text-2xl font-semibold" style={{ letterSpacing: "-0.02em" }}>A verdict on every repeating meeting.</h3>
              <p className="text-sm mt-2 max-w-xl" style={{ opacity: 0.8 }}>After a few rounds, MeetTask labels each repeating meeting keep, fix or cancel, based on how much of its work actually gets finished.</p>
            </div>
            <div className="flex items-center gap-3 shrink-0" aria-hidden="true">
              {["Keep", "Fix", "Cancel"].map((word) => <span key={word} className="retro-stamp" style={{ color: INK }}>{word}</span>)}
            </div>
          </Reveal>
        </div>
      </section>

      {/* Statement band: one line in very large type */}
      <section style={{ borderTop: line }}>
        <Reveal className="max-w-6xl mx-auto px-5 sm:px-8 py-20 sm:py-28">
          <p className="text-xs uppercase mb-6" style={{ ...mono, color: "var(--text-tertiary)", letterSpacing: "0.14em" }}>After the meeting</p>
          <p className="font-display" style={{ fontSize: "clamp(2.25rem, 9vw, 7.25rem)", lineHeight: 1.02, letterSpacing: "-0.03em" }}>
            Meetings end.<br />
            The work <span className="retro-mark inline-block px-[0.12em] rounded-[0.08em]" style={{ background: "var(--retro-red)", color: INK }}>shouldn't.</span>
          </p>
        </Reveal>
      </section>

      {/* Questions people ask before signing up */}
      <section id="faq" className="scroll-mt-20 max-w-6xl mx-auto px-5 sm:px-8 py-20" style={{ borderTop: line }}>
        <div className="grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] gap-10 md:gap-16">
          <div>
            <Label>Questions</Label>
            <h2 className="text-3xl sm:text-4xl font-semibold" style={{ letterSpacing: "-0.025em" }}>Good to know before you start.</h2>
          </div>
          <div>
            {faqs.map((faq, index) => (
              <details key={faq.q} className="group" style={{ borderTop: line, borderBottom: index === faqs.length - 1 ? line : "none" }}>
                <summary className="flex items-center justify-between gap-4 py-5 cursor-pointer list-none text-base font-semibold [&::-webkit-details-marker]:hidden">
                  {faq.q}
                  <span className="retro-plus shrink-0" style={lime}><Plus className="w-3.5 h-3.5 transition-transform group-open:rotate-45" strokeWidth={3} /></span>
                </summary>
                <p className="pb-5 pr-8 text-sm leading-relaxed" style={{ color: "var(--text-tertiary)" }}>{faq.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section id="pricing" className="scroll-mt-20 max-w-6xl mx-auto px-5 sm:px-8 py-20" style={{ borderTop: line }}>
        <Label>Pricing</Label>
        <h2 className="text-3xl sm:text-4xl font-semibold max-w-xl" style={{ letterSpacing: "-0.025em" }}>Free while we build out paid features.</h2>
        <div className="grid md:grid-cols-2 gap-6 mt-14">
          {plans.map((plan) => (
            <div key={plan.name} className={`rounded-lg p-7 sm:p-8 flex flex-col ${plan.disabled ? "retro-card-off" : "retro-card"}`} style={{ background: "var(--bg-elevated)" }}>
              <h3 className="flex items-center justify-between gap-3 text-base font-semibold">
                {plan.name}
                <span className="retro-sticker" style={plan.disabled ? { background: "transparent" } : undefined}>{plan.disabled ? "Later" : "Available now"}</span>
              </h3>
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
                <span className="mt-auto block text-center text-sm font-medium px-5 py-3 rounded-md cursor-default" style={{ border: "2px dashed var(--text-muted)", color: "var(--text-tertiary)" }} aria-disabled="true">
                  Not available yet
                </span>
              ) : (
                <Link to={startPath} className="retro-btn mt-auto block text-center text-sm font-semibold px-5 py-3 rounded-md" style={primaryButton}>{startText}</Link>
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
            <Link to={startPath} className="retro-btn inline-flex items-center gap-2 px-6 py-3.5 rounded-md text-sm font-semibold" style={lime}>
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
            <Link to="/privacy" className="py-2 hover:underline underline-offset-4">Privacy</Link>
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
