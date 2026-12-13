import { createContext, useContext, useState, useEffect, useCallback } from "react";
import { getNotifications, markAllAsRead as apiMarkAllRead } from "../api/notificationApi";
import { useAuth } from "./AuthContext";

const NotificationContext = createContext();
export const useNotifications = () => useContext(NotificationContext);

export const NotificationProvider = ({ children }) => {
  const { token } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  // Pass { silent: true } for background refreshes so the list isn't replaced by a spinner
  const fetchNotifications = useCallback(async (options) => {
    const silent = options?.silent === true;
    if (!token) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    try {
      if (!silent) setLoading(true);
      const res = await getNotifications();
      setNotifications(res.data.data || []);
      setUnreadCount(res.data.unreadCount || 0);
      setFailed(false);
    } catch {
      // don't crash the app if notifications fail, but let the page say the list may be out of date
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(() => fetchNotifications({ silent: true }), 30000);
    return () => clearInterval(interval);
  }, [fetchNotifications]);

  // Returns false when the server could not be reached, so the page can say so
  const markAllRead = async () => {
    try {
      await apiMarkAllRead();
    } catch {
      return false;
    }
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    setUnreadCount(0);
    return true;
  };

  return (
    <NotificationContext.Provider
      value={{ notifications, unreadCount, loading, failed, fetchNotifications, markAllRead, setNotifications, setUnreadCount }}
    >
      {children}
    </NotificationContext.Provider>
  );
};
