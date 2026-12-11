import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";

const sections = [
  {
    title: "What MeetTask saves",
    items: [
      "Your name, email address and a scrambled (hashed) form of your password.",
      "The workspaces, tasks, meeting names, meeting notes, summaries and decisions that you and your team create.",
      "Notifications, and the calendar link if you add one.",
    ],
  },
  {
    title: "Audio from meetings and recordings",
    items: [
      "MeetTask does not save audio. A recording you upload, or the sound of a live meeting, is passed to Google's Gemini service to be turned into text, and MeetTask keeps only that text.",
      "Live meetings are heard from your own browser tab, a minute at a time. No bot joins the call.",
      "How long Google holds what it is sent is decided by Google's own terms for Gemini, not by MeetTask.",
      "Recording people without telling them can be against the law. Tell everyone in the meeting before you start.",
    ],
  },
  {
    title: "Where your text is sent",
    items: [
      "Meeting notes are sent to an AI service (Google's Gemini) to find tasks, write summaries, draft follow-up messages and answer questions about your workspace.",
      "Emails such as invitations and password resets are sent through an email delivery service.",
      "MeetTask does not sell your data and does not show ads.",
    ],
  },
  {
    title: "The MeetTask Live browser extension",
    items: [
      "It keeps your MeetTask sign-in and chosen workspace inside your own browser, so it can send meeting sound to your MeetTask account.",
      "It listens only to the tab you start it on, only after you press Start, and it stops when you end the meeting, close the tab, or the call goes quiet.",
      "On Google Meet it reads the names shown on the call and whose tile shows them speaking, so each person's words and tasks carry their name. Those names go into your meeting notes and nowhere else.",
      "On Google Meet it can show a small reminder when you are in a call and it is not listening. Showing the reminder reads nothing from the call.",
      "It keeps the text of your last five meetings inside your own browser, so a transcript is not lost if a tab is closed. You can remove any of them from the extension's pop-up.",
      "It does not read your other tabs or your browsing history.",
    ],
  },
  {
    title: "Who can see your work",
    items: [
      "Only the people invited to a workspace can see its tasks and meetings.",
    ],
  },
  {
    title: "Deleting things",
    items: [
      "You can delete a meeting's notes from the meeting's page. Its tasks, summary and decisions stay.",
      "You can delete a whole meeting; its tasks stay in the workspace.",
      "Deleting your whole account is not yet something you can do yourself in the app.",
    ],
  },
];

/** Plain statement of what MeetTask keeps and where it sends things. */
const Privacy = () => (
  <div className="min-h-screen" style={{ background: "var(--bg-secondary)", color: "var(--text-primary)" }}>
    <main className="max-w-2xl mx-auto px-5 sm:px-8 py-12">
      <Link to="/" className="inline-flex items-center gap-1.5 text-sm py-2 hover:underline underline-offset-4" style={{ color: "var(--text-tertiary)" }}>
        <ArrowLeft className="w-4 h-4" /> MeetTask
      </Link>
      <h1 className="text-3xl sm:text-4xl font-semibold mt-4" style={{ letterSpacing: "-0.025em" }}>Privacy</h1>
      <p className="text-sm mt-2" style={{ color: "var(--text-tertiary)" }}>Last updated 11 December 2026</p>

      {sections.map((section) => (
        <section key={section.title} className="mt-9">
          <h2 className="text-lg font-semibold mb-3">{section.title}</h2>
          <ul className="space-y-2.5 text-sm leading-relaxed list-disc pl-5" style={{ color: "var(--text-secondary)" }}>
            {section.items.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </section>
      ))}
    </main>
  </div>
);

export default Privacy;
