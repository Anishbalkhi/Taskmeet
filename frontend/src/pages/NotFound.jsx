import { Link } from "react-router-dom";
import ScribbleBuddy from "../components/common/ScribbleBuddy";
import { useAuth } from "../context/AuthContext";

const NotFound = () => {
  const { token } = useAuth();

  return (
    <div className="min-h-screen flex items-center justify-center px-4" style={{ background: "var(--bg-secondary)" }}>
      <div className="text-center max-w-md">
        <div className="flex justify-center mb-4" style={{ color: "var(--text-primary)" }}>
          <ScribbleBuddy mood="lost" size={110} />
        </div>
        <p className="text-sm font-semibold mb-2" style={{ color: "var(--text-tertiary)" }}>404</p>
        <h1 className="doodle-text text-3xl sm:text-4xl mb-3" style={{ color: "var(--text-primary)" }}>This is not the page you are looking for.</h1>
        <p className="text-sm mb-8" style={{ color: "var(--text-tertiary)" }}>
          The page you're looking for doesn't exist or has moved.
        </p>
        <Link
          to={token ? "/dashboard" : "/"}
          className="inline-flex px-5 py-2.5 rounded-lg text-sm font-semibold"
          style={{ background: "var(--accent-primary)", color: "var(--text-inverse)" }}
        >
          {token ? "Back to your tasks" : "Back to home"}
        </Link>
      </div>
    </div>
  );
};

export default NotFound;
