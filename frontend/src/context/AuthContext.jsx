import { createContext, useContext, useEffect, useRef, useState, useCallback } from "react";
import { useAuth0 } from "@auth0/auth0-react";
import { useLocation, useNavigate } from "react-router-dom";
import { loginApi, registerApi, auth0LoginApi } from "../api/authApi";
import axiosClient from "../api/axiosClient";

const AuthContext = createContext();

// The page someone was sent to before they had signed in (see ProtectedRoute). Used once.
export const takeReturnTo = () => {
  try {
    const page = sessionStorage.getItem("returnTo") || "";
    sessionStorage.removeItem("returnTo");
    return page.startsWith("/dashboard") ? page : "/dashboard";
  } catch {
    return "/dashboard";
  }
};

const saveProfile = (profile) => localStorage.setItem("user_profile", JSON.stringify(profile));

export const AuthProvider = ({ children }) => {
  const {
    isAuthenticated: auth0IsAuthenticated,
    isLoading: auth0IsLoading,
    loginWithRedirect,
    logout: auth0Logout,
    getIdTokenClaims,
  } = useAuth0();
  const navigate = useNavigate();
  const location = useLocation();

  const [token, setToken] = useState(localStorage.getItem("token"));
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem("user_profile");
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });
  const [exchanging, setExchanging] = useState(false);
  const loggingOut = useRef(false);

  const startSession = useCallback((jwtToken, userData) => {
    localStorage.setItem("token", jwtToken);
    setToken(jwtToken);
    if (userData) {
      const profile = { loggedIn: true, ...userData };
      setUser(profile);
      saveProfile(profile);
    }
  }, []);

  const fetchCurrentUser = useCallback(async () => {
    try {
      const res = await axiosClient.get("/auth/me");
      const profile = { loggedIn: true, ...(res.data?.user ?? res.data) };
      setUser(profile);
      saveProfile(profile);
      return profile;
    } catch (err) {
      console.warn("Could not fetch user profile:", err.message);
      return null;
    }
  }, []);

  // Refresh the profile from the server on load so fields saved elsewhere (bio, phone…) show up.
  useEffect(() => {
    if (token) {
      fetchCurrentUser();
    } else {
      setUser(null);
      localStorage.removeItem("user_profile");
    }
  }, [token]); // eslint-disable-line react-hooks/exhaustive-deps

  // After an Auth0/Google redirect, trade the Auth0 ID token for a MeetTask session.
  useEffect(() => {
    if (!auth0IsAuthenticated || token || exchanging || loggingOut.current) return;

    const exchange = async () => {
      setExchanging(true);
      try {
        const claims = await getIdTokenClaims();
        const res = await auth0LoginApi(claims.__raw);
        startSession(res.data.token, res.data.user);
        if (["/", "/login", "/register"].includes(location.pathname)) {
          navigate(takeReturnTo(), { replace: true });
        }
      } catch (err) {
        sessionStorage.setItem("authNotice", err.response?.data?.message || "Sign-in with Auth0 failed. Please try again.");
        // Clear the Auth0 session locally so we don't retry in a loop.
        await auth0Logout({ openUrl: false });
        navigate("/login", { replace: true });
      } finally {
        setExchanging(false);
      }
    };
    exchange();
  }, [auth0IsAuthenticated, token]); // eslint-disable-line react-hooks/exhaustive-deps

  const login = useCallback(async (email, password) => {
    const response = await loginApi({ email, password });
    startSession(response.data.token, response.data.user);
    return response;
  }, [startSession]);

  const register = useCallback(async (name, email, password) => {
    return registerApi({ name, email, password });
  }, []);

  const loginWithGoogle = useCallback(() => {
    loginWithRedirect({ authorizationParams: { connection: "google-oauth2" } });
  }, [loginWithRedirect]);

  const logout = useCallback(() => {
    loggingOut.current = true;
    localStorage.removeItem("token");
    localStorage.removeItem("user_profile");
    setToken(null);
    setUser(null);
    if (auth0IsAuthenticated) {
      auth0Logout({ logoutParams: { returnTo: window.location.origin } });
    } else {
      loggingOut.current = false;
    }
  }, [auth0IsAuthenticated, auth0Logout]);

  // Used by the Profile page after saving
  const updateUser = useCallback((updatedFields) => {
    setUser((prev) => {
      const next = { ...prev, ...updatedFields };
      saveProfile(next);
      return next;
    });
  }, []);

  // axiosClient fires this when an authenticated request returns 401
  useEffect(() => {
    const handleLogout = () => logout();
    window.addEventListener("auth:logout", handleLogout);
    return () => window.removeEventListener("auth:logout", handleLogout);
  }, [logout]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading: auth0IsLoading || exchanging,
        login,
        register,
        logout,
        updateUser,
        startSession,
        fetchCurrentUser,
        loginWithGoogle,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
