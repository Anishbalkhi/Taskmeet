import { useEffect, useRef } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";

const ProtectedRoute = ({ children }) => {
  const { token, isLoading } = useAuth();
  const location = useLocation();
  const wasSignedIn = useRef(false);
  const page = location.pathname + location.search;

  // Arrived signed out (an emailed link, say): remember the page so signing in leads back to it.
  // Not after signing out here, or the next person to sign in would land on this one's page.
  useEffect(() => {
    if (isLoading) return;
    if (token) { wasSignedIn.current = true; return; }
    if (!wasSignedIn.current) {
      try { sessionStorage.setItem("returnTo", page); } catch { /* storage unavailable */ }
    }
  }, [token, isLoading]); // eslint-disable-line react-hooks/exhaustive-deps

  // Wait for Auth0 to finish its silent session check before deciding
  if (isLoading) return null;

  if (!token) {
    return <Navigate to="/login" replace />;
  }
  return children;
};

export default ProtectedRoute;
