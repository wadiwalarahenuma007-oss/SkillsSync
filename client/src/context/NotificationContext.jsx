import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import axios from "axios";
import { useAuth } from "./AuthContext";
import { useSocket } from "./SocketContext";
import { apiUrl } from "../utils/api";

const NotificationContext = createContext({
  notifications: [],
  unreadCount: 0,
  loading: false,
  currentRole: "student",
  refreshNotifications: async () => {},
  markAsRead: async () => {},
  markAllRead: async () => {},
  deleteNotification: async () => {},
});

export function resolveActiveNotificationRole(user, pathname) {
  if (!user) return "student";
  if (pathname?.startsWith("/company")) return "company";
  if (pathname?.startsWith("/admin")) return "admin";
  if (pathname?.startsWith("/mentor")) return "mentor";

  if (user.role === "admin") return "admin";
  const stored = typeof window !== "undefined" ? localStorage.getItem("activeRole") : null;
  if (stored === "company" && (user.role === "company" || user.isCompany)) return "company";
  if (stored === "mentor" && (user.role === "mentor" || user.isMentor)) return "mentor";
  if (!stored && user.role === "company") return "company";
  if (!stored && user.role === "mentor") return "mentor";
  return "student";
}

export function getNotificationsRoute(role) {
  if (role === "company") return "/company/notifications";
  if (role === "mentor") return "/mentor/notifications";
  if (role === "admin") return "/admin/notifications";
  return "/notifications";
}

export const NotificationProvider = ({ children }) => {
  const { user } = useAuth();
  const socket = useSocket();
  const location = useLocation();

  const currentRole = useMemo(
    () => resolveActiveNotificationRole(user, location.pathname),
    [user, location.pathname]
  );

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);

  const refreshNotifications = useCallback(async () => {
    if (!user?._id) {
      setNotifications([]);
      return;
    }
    setLoading(true);
    try {
      const res = await axios.get(apiUrl(`/api/notifications?role=${currentRole}`), {
        withCredentials: true,
      });
      setNotifications(res.data?.notifications || []);
    } catch {
      // Keep existing state silently on transient network failures
    } finally {
      setLoading(false);
    }
  }, [user?._id, currentRole]);

  useEffect(() => {
    refreshNotifications();
  }, [refreshNotifications]);

  useEffect(() => {
    if (!socket || !user?._id) return;

    const handleNewNotification = (payload) => {
      const incoming = payload?.notification;
      if (!incoming || !incoming._id) return;
      if (incoming.targetRole && incoming.targetRole !== currentRole) return;

      setNotifications((prev) => {
        if (prev.some((n) => String(n._id) === String(incoming._id))) return prev;
        return [incoming, ...prev];
      });
    };

    socket.on("newNotification", handleNewNotification);
    return () => {
      socket.off("newNotification", handleNewNotification);
    };
  }, [socket, user?._id, currentRole]);

  const roleFiltered = useMemo(
    () => notifications.filter((n) => !n.targetRole || n.targetRole === currentRole),
    [notifications, currentRole]
  );

  const unreadCount = useMemo(
    () => roleFiltered.filter((n) => !n.isRead).length,
    [roleFiltered]
  );

  const markAsRead = useCallback(async (id) => {
    try {
      await axios.put(apiUrl(`/api/notifications/${id}/read`), {}, { withCredentials: true });
      setNotifications((prev) =>
        prev.map((n) => (String(n._id) === String(id) ? { ...n, isRead: true } : n))
      );
    } catch {
      // ignore error
    }
  }, []);

  const markAllRead = useCallback(async () => {
    try {
      await axios.put(apiUrl(`/api/notifications/read-all?role=${currentRole}`), {}, { withCredentials: true });
      setNotifications((prev) =>
        prev.map((n) =>
          !n.targetRole || n.targetRole === currentRole ? { ...n, isRead: true } : n
        )
      );
    } catch {
      // ignore error
    }
  }, [currentRole]);

  const deleteNotification = useCallback(async (id) => {
    try {
      await axios.delete(apiUrl(`/api/notifications/${id}`), { withCredentials: true });
      setNotifications((prev) => prev.filter((n) => String(n._id) !== String(id)));
    } catch {
      // ignore error
    }
  }, []);

  return (
    <NotificationContext.Provider
      value={{
        notifications: roleFiltered,
        unreadCount,
        loading,
        currentRole,
        refreshNotifications,
        markAsRead,
        markAllRead,
        deleteNotification,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
};

export const useNotifications = () => useContext(NotificationContext);
