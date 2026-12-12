import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth, takeReturnTo } from "../context/AuthContext";
import { ArrowLeft } from "lucide-react";
import { motion } from "framer-motion";
import AnimatedBackground from "../components/common/AnimatedBackground";
import ThemeToggle from "../components/ThemeToggle";
import { resendVerificationApi } from "../api/authApi";
import { TextField, PasswordField, FormAlert, GoogleButton, OrDivider } from "../components/common/AuthFields";

const Login = () => {
  const [form, setForm] = useState({ email: "", password: "" });
  const [error, setError] = useState("");
  const [needsVerification, setNeedsVerification] = useState(false);
  const [resendState, setResendState] = useState("idle"); // idle | sending | sent
  const [notice] = useState(() => {
    const message = sessionStorage.getItem("authNotice");
    sessionStorage.removeItem("authNotice");
    return message || "";
  });
  const [loading, setLoading] = useState(false);
  const { login, loginWithGoogle } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    setNeedsVerification(false);
    setResendState("idle");

    try {
      await login(form.email, form.password);
      navigate(takeReturnTo());
    } catch (err) {
      setNeedsVerification(err.response?.data?.code === "EMAIL_NOT_VERIFIED");
      setError(err.response?.data?.message || "Could not sign in. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setResendState("sending");
    try {
      await resendVerificationApi(form.email);
      setResendState("sent");
    } catch {
      setResendState("idle");
      setError("Could not resend the verification email. Please try again.");
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-12 relative overflow-hidden" style={{ background: 'var(--bg-secondary)' }}>

      <AnimatedBackground />


      <div className="fixed top-6 right-6 z-50">
        <ThemeToggle />
      </div>

      <div className="w-full max-w-md relative z-10">


        <motion.div
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.2 }}
        >
          <Link
            to="/"
            className="inline-flex items-center gap-2 mb-8 font-medium transition-colors text-sm"
            style={{ color: 'var(--text-tertiary)' }}
            onMouseEnter={(e) => e.currentTarget.style.color = 'var(--text-primary)'}
            onMouseLeave={(e) => e.currentTarget.style.color = 'var(--text-tertiary)'}
          >
            <ArrowLeft className="w-4 h-4" />
            Back to home
          </Link>
        </motion.div>

        <motion.div
          className="rounded-lg p-8"
          data-tab="Log in"
          style={{
            background: 'var(--card-bg)',
            border: '1px solid var(--card-border)',
            boxShadow: 'var(--shadow-lg)'
          }}
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.05 }}
        >
          <div className="mb-8">
            <h1 className="text-3xl font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
              Welcome back
            </h1>
            <p className="text-reveal-delay-1" style={{ color: 'var(--text-secondary)' }}>
              Sign in to continue to your workspace
            </p>
          </div>

          {notice && !error && <FormAlert tone="info">{notice}</FormAlert>}

          {error && (
            <FormAlert tone={resendState === "sent" ? "success" : "error"}>
              {resendState === "sent" ? (
                <p>A new verification link is on its way to {form.email}. Check your inbox.</p>
              ) : (
                <>
                  <p>{error}</p>
                  {needsVerification && (
                    <button
                      type="button"
                      onClick={handleResend}
                      disabled={resendState === "sending"}
                      className="mt-2 font-semibold underline disabled:opacity-60"
                    >
                      {resendState === "sending" ? "Sending…" : "Resend verification email"}
                    </button>
                  )}
                </>
              )}
            </FormAlert>
          )}

          <form onSubmit={handleSubmit} className="space-y-5">
            <TextField
              id="login-email"
              label="Email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
              placeholder="you@example.com"
            />

            <div>
              <PasswordField
                id="login-password"
                label="Password"
                autoComplete="current-password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
              />
              <div className="mt-2 text-right text-sm">
                <Link to="/forgot-password" className="font-medium hover:underline" style={{ color: "var(--text-primary)" }}>
                  Forgot password?
                </Link>
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full px-6 py-2.5 rounded-lg font-semibold transition-opacity disabled:opacity-50 text-sm hover:opacity-90"
              style={{ background: "var(--accent-primary)", color: "var(--text-inverse)" }}
            >
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <OrDivider />
          <GoogleButton onClick={loginWithGoogle} />

          <div className="mt-6 text-center">
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Don't have an account?{" "}
              <Link
                to="/register"
                className="font-semibold transition-colors"
                style={{ color: 'var(--text-primary)' }}
              >
                Sign up
              </Link>
            </p>
          </div>
        </motion.div>

      </div>
    </div>
  );
};

export default Login;
