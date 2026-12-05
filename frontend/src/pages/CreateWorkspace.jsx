import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { createWorkspace, inviteMember } from "../api/workspaceApi";
import { useFeedback } from "../components/common/Feedback";
import { useWorkspace } from "../context/WorkspaceContext";
import { motion } from "framer-motion";
import { ArrowRight, Copy, Check, Link as LinkIcon, ArrowLeft } from "lucide-react";
import AnimatedBackground from "../components/common/AnimatedBackground";

const CreateWorkspace = () => {
    const [step, setStep] = useState(1);
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [emails, setEmails] = useState("");
    const [loading, setLoading] = useState(false);
    const [copied, setCopied] = useState(false);
    const [emailError, setEmailError] = useState("");
    const navigate = useNavigate();
    const { addWorkspaceObj } = useWorkspace();
    const { toast } = useFeedback();
    const signupLink = `${window.location.origin}/register`;

    const parseEmails = () => [...new Set(emails.split(/[\s,;]+/).map((e) => e.trim().toLowerCase()).filter(Boolean))];

    const handleNext = () => {
        if (step === 1 && name.trim()) {
            setStep(2);
        }
    };

    const handleSubmit = async (sendInvites = true) => {
        const inviteList = sendInvites ? parseEmails() : [];
        const invalid = inviteList.filter((e) => !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e));
        if (invalid.length) {
            setEmailError(`Check these addresses: ${invalid.join(", ")}`);
            return;
        }
        setEmailError("");
        setLoading(true);
        try {
            const res = await createWorkspace({ name: name.trim(), description });
            const workspace = res.data;
            addWorkspaceObj(workspace);

            const failed = [];
            for (const email of inviteList) {
                try {
                    await inviteMember(workspace.id, email, "member");
                } catch (err) {
                    failed.push(`${email} (${err.response?.data?.message || "could not invite"})`);
                }
            }

            const sent = inviteList.length - failed.length;
            toast(sent > 0
                ? `Workspace created. ${sent} invitation${sent === 1 ? "" : "s"} sent.`
                : "Workspace created.");
            if (failed.length) {
                toast(`Not invited: ${failed.join("; ")}`, "error");
            }
            navigate("/dashboard/team");
        } catch (error) {
            toast(error.response?.data?.message || "Failed to create workspace", "error");
        } finally {
            setLoading(false);
        }
    };

    const handleCopyLink = async () => {
        try {
            await navigator.clipboard.writeText(signupLink);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch {
            toast("Couldn't copy automatically. Select the link and copy it manually.", "error");
        }
    };

    return (
        <div className="min-h-screen bg-gray-50 flex items-center justify-center px-6 py-12 relative overflow-hidden">
            
            <AnimatedBackground />

            <motion.div
                className="w-full max-w-2xl relative z-10"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
            >
                
                <p className="text-gray-500 text-sm mb-6">Step {step} of 2</p>

                {step === 1 ? (
                    
                    <>
                        <motion.h1
                            className="text-3xl sm:text-5xl font-bold text-gray-900 mb-8 leading-tight"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ delay: 0.05 }}
                        >
                            What's the name of your<br />company or team?
                        </motion.h1>

                        <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.05 }}
                        >
                            <label className="block text-gray-900 font-medium mb-3">
                                Workspace Name
                            </label>
                            <input
                                type="text"
                                required
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                className="w-full px-4 py-4 bg-white border-2 border-gray-300 rounded-lg text-gray-900 text-lg focus:outline-none focus:border-gray-900 transition-colors placeholder-gray-400"
                                placeholder="e.g. Acme Marketing"
                                autoFocus
                                onKeyPress={(e) => e.key === 'Enter' && handleNext()}
                            />

                            <p className="text-gray-600 text-sm mt-4">
                                This will be the name of your Workspace in MeetTask
                            </p>
                        </motion.div>

                        <motion.div
                            className="flex items-center gap-4 mt-12"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ delay: 0.05 }}
                        >
                            <button
                                onClick={handleNext}
                                disabled={!name.trim()}
                                className="px-8 py-3 bg-gray-900 text-white rounded-lg font-semibold hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                            >
                                Next
                                <ArrowRight className="w-5 h-5" />
                            </button>
                            <button
                                onClick={() => navigate("/dashboard")}
                                className="px-6 py-3 text-gray-600 hover:text-gray-900 transition-colors"
                            >
                                Skip for now
                            </button>
                        </motion.div>
                    </>
                ) : (
                    
                    <>
                        <motion.h1
                            className="text-3xl sm:text-5xl font-bold text-gray-900 mb-8 leading-tight"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                        >
                            Who else is on the<br />{name} team?
                        </motion.h1>

                        <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.05 }}
                            className="mb-6"
                        >
                            <label htmlFor="invite-emails" className="block text-gray-900 font-medium mb-3">
                                Add colleagues by email
                            </label>
                            <textarea
                                id="invite-emails"
                                value={emails}
                                onChange={(e) => { setEmails(e.target.value); setEmailError(""); }}
                                aria-invalid={!!emailError}
                                aria-describedby="invite-emails-help"
                                className="w-full px-4 py-4 bg-white border-2 border-gray-300 rounded-lg text-gray-900 resize-none focus:outline-none focus:border-gray-900 transition-colors placeholder-gray-400"
                                rows="5"
                                placeholder="Example: ellis@gmail.com, maria@gmail.com"
                            ></textarea>
                            {emailError && (
                                <p role="alert" className="text-sm mt-2" style={{ color: "#ef4444" }}>{emailError}</p>
                            )}
                            <p id="invite-emails-help" className="text-gray-600 text-sm mt-3">
                                Separate addresses with commas or new lines. Each person needs a MeetTask account
                                and will find the invitation in their notifications.
                            </p>
                        </motion.div>

                        
                        <motion.div
                            className="bg-gray-100 border border-gray-300 rounded-lg p-4 mb-8"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ delay: 0.05 }}
                        >
                            <div className="flex items-center justify-between gap-4">
                                <div className="flex items-center gap-3 flex-1 min-w-0">
                                    <LinkIcon className="w-5 h-5 text-gray-500 flex-shrink-0" />
                                    <div className="min-w-0">
                                        <p className="text-gray-900 text-sm font-medium">Teammates without an account?</p>
                                        <span className="text-gray-700 text-xs font-mono truncate block">{signupLink}</span>
                                    </div>
                                </div>
                                <button
                                    onClick={handleCopyLink}
                                    className="px-4 py-2 bg-white border border-gray-300 text-gray-900 rounded-lg font-medium hover:bg-gray-50 transition-colors text-sm flex items-center gap-2 whitespace-nowrap flex-shrink-0"
                                >
                                    {copied ? (
                                        <>
                                            <Check className="w-4 h-4" />
                                            Copied
                                        </>
                                    ) : (
                                        <>
                                            <Copy className="w-4 h-4" />
                                            Copy sign-up link
                                        </>
                                    )}
                                </button>
                            </div>
                        </motion.div>

                        <motion.div
                            className="flex items-center gap-4"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ delay: 0.05 }}
                        >
                            <button
                                onClick={() => handleSubmit(true)}
                                disabled={loading}
                                className="px-8 py-3 bg-gray-900 text-white rounded-lg font-semibold hover:bg-gray-800 transition-colors disabled:opacity-50 flex items-center gap-2"
                            >
                                {loading ? (
                                    <>
                                        <div className="w-5 h-5 border-2 rounded-full animate-spin" style={{ borderColor: "currentColor", borderTopColor: "transparent" }}></div>
                                        Creating...
                                    </>
                                ) : (
                                    parseEmails().length ? "Create & send invites" : "Create workspace"
                                )}
                            </button>
                            <button
                                onClick={() => handleSubmit(false)}
                                disabled={loading}
                                className="px-6 py-3 text-gray-600 hover:text-gray-900 transition-colors"
                            >
                                Skip this step
                            </button>
                            <button
                                onClick={() => setStep(1)}
                                disabled={loading}
                                className="ml-auto px-6 py-3 text-gray-600 hover:text-gray-900 transition-colors flex items-center gap-2"
                            >
                                <ArrowLeft className="w-4 h-4" />
                                Back
                            </button>
                        </motion.div>
                    </>
                )}
            </motion.div>
        </div>
    );
};

export default CreateWorkspace;
