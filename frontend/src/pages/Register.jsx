import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { ArrowLeft } from "lucide-react";
import { motion } from "framer-motion";
import AnimatedBackground from "../components/common/AnimatedBackground";
import ThemeToggle from "../components/ThemeToggle";
import { TextField, PasswordField, FormAlert, GoogleButton, OrDivider } from "../components/common/AuthFields";

const Register = () => {
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { register, loginWithGoogle } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (form.password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    setLoading(true);

    try {
      const res = await register(form.name, form.email, form.password);
      navigate("/verify-info", { state: { email: form.email, emailSent: res.data?.emailSent !== false } });
    } catch (err) {
      setError(err.response?.data?.message || "Registration failed. Please try again.");
    } finally {
      setLoading(false);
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
          data-tab="Sign up"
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
              Create an account
            </h1>
            <p className="text-reveal-delay-1" style={{ color: 'var(--text-secondary)' }}>
              Start your journey with MeetTask
            </p>
          </div>

          {error && <FormAlert>{error}</FormAlert>}

          <form onSubmit={handleSubmit} className="space-y-5">
            <TextField
              id="register-name"
              label="Full name"
              type="text"
              autoComplete="name"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
              placeholder="Jane Doe"
            />

            <TextField
              id="register-email"
              label="Email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
              placeholder="you@example.com"
            />

            <PasswordField
              id="register-password"
              label="Password"
              autoComplete="new-password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
              minLength={8}
              showStrength
              hint="At least 8 characters"
            />

            <button
              type="submit"
              disabled={loading}
              className="w-full px-6 py-2.5 rounded-lg font-semibold transition-opacity disabled:opacity-50 text-sm hover:opacity-90"
              style={{ background: "var(--accent-primary)", color: "var(--text-inverse)" }}
            >
              {loading ? "Creating account…" : "Create account"}
            </button>
          </form>

          <OrDivider />
          <GoogleButton onClick={loginWithGoogle} label="Sign up with Google" />

          <div className="mt-6 text-center">
            <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
              Already have an account?{" "}
              <Link
                to="/login"
                className="font-semibold hover:underline"
                style={{ color: "var(--text-primary)" }}
              >
                Sign in
              </Link>
            </p>
          </div>
        </motion.div>

      </div>
    </div>
  );
};

export default Register;
