import axios from "axios";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:8080/api";

const axiosClient = axios.create({
  baseURL: API_URL,
  withCredentials: true,
  timeout: 15000,
});

axiosClient.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem("token");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

axiosClient.interceptors.response.use(
  (response) => response,
  (error) => {
    // Only an authenticated request coming back 401 means the session expired.
    // A 401 from login itself is just "wrong password" and must not log anyone out.
    const sentToken = !!error.config?.headers?.Authorization;
    if (error.response?.status === 401 && sentToken) {
      localStorage.removeItem("token");
      window.dispatchEvent(new CustomEvent("auth:logout"));
      if (window.location.pathname.startsWith("/dashboard")) {
        sessionStorage.setItem("authNotice", "Your session has expired. Please sign in again.");
        window.location.href = "/login";
      }
    }
    return Promise.reject(error);
  }
);

export default axiosClient;
