import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useNavigate } from "react-router-dom";
import { RiBellLine, RiCheckDoubleLine } from "react-icons/ri";
import { getNotificationsRoute, useNotifications } from "../../context/NotificationContext";
import "./NotificationBell.css";

function shortTimeAgo(dateStr) {
  if (!dateStr) return "";
  const mins = Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 60000));
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

const NotificationBell = () => {
  const { notifications, unreadCount, currentRole, markAsRead, markAllRead } = useNotifications();
  const [open, setOpen] = useState(false);
  const [dropStyle, setDropStyle] = useState({});
  const wrapRef = useRef(null);
  const menuRef = useRef(null);
  const navigate = useNavigate();

  const updatePosition = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const isMobile = window.innerWidth <= 640;
    if (isMobile) {
      setDropStyle({
        position: "fixed",
        top: Math.max(8, Math.min(rect.bottom + 8, window.innerHeight - 220)),
        left: 12,
        right: 12,
        width: "auto",
        maxWidth: "none",
      });
    } else {
      const rightOffset = Math.max(12, window.innerWidth - rect.right);
      setDropStyle({
        position: "fixed",
        top: rect.bottom + 8,
        right: rightOffset,
        width: "min(360px, calc(100vw - 24px))",
      });
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const onDocClick = (e) => {
      const inWrap = wrapRef.current && wrapRef.current.contains(e.target);
      const inMenu = menuRef.current && menuRef.current.contains(e.target);
      if (!inWrap && !inMenu) {
        setOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, updatePosition]);

  const allPath = getNotificationsRoute(currentRole);
  const previewItems = notifications.slice(0, 6);

  const handleClickItem = async (item) => {
    setOpen(false);
    if (!item.isRead) {
      await markAsRead(item._id);
    }
    if (item.link) {
      navigate(item.link);
    } else {
      navigate(allPath);
    }
  };

  return (
    <div className="ss-notif-bell-wrap" ref={wrapRef}>
      <button
        type="button"
        className="ss-notif-bell-btn"
        onClick={() => setOpen((o) => !o)}
        aria-label="Open notifications"
        aria-expanded={open}
      >
        <RiBellLine size={18} />
        {unreadCount > 0 && (
          <span className="ss-notif-bell-badge">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open &&
        createPortal(
          <div
            ref={menuRef}
            className="ss-notif-dropdown"
            style={dropStyle}
            role="menu"
            data-testid="notif-dropdown"
          >
            <div className="ss-notif-drop-head">
              <h4 className="ss-notif-drop-title">
                Notifications {unreadCount > 0 ? `(${unreadCount} unread)` : ""}
              </h4>
              {unreadCount > 0 && (
                <button
                  type="button"
                  className="career-btn-sm"
                  onClick={markAllRead}
                  style={{ fontSize: "0.74rem", padding: "0.25rem 0.55rem" }}
                >
                  <RiCheckDoubleLine /> Mark all read
                </button>
              )}
            </div>

            <div className="ss-notif-drop-list">
              {previewItems.length === 0 ? (
                <div style={{ padding: "1.5rem 1rem", textAlign: "center", fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                  You are all caught up.
                </div>
              ) : (
                previewItems.map((n) => (
                  <button
                    key={n._id}
                    type="button"
                    className={`ss-notif-drop-item ${n.isRead ? "" : "unread"}`}
                    onClick={() => handleClickItem(n)}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "0.4rem" }}>
                      <span style={{ fontWeight: n.isRead ? 600 : 700, fontSize: "0.85rem", textAlign: "left" }}>{n.title}</span>
                      {!n.isRead && (
                        <span style={{ width: 8, height: 8, borderRadius: "9999px", background: "#8b5cf6", flexShrink: 0 }} />
                      )}
                    </div>
                    <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)", lineHeight: 1.4, textAlign: "left" }}>
                      {n.message}
                    </div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.7rem", color: "var(--text-muted)", marginTop: "0.2rem" }}>
                      <span>{n.type}</span>
                      <span>{shortTimeAgo(n.createdAt)}</span>
                    </div>
                  </button>
                ))
              )}
            </div>

            <div className="ss-notif-drop-foot">
              <Link
                to={allPath}
                onClick={() => setOpen(false)}
                style={{ color: "#a78bfa", fontSize: "0.82rem", fontWeight: 600, textDecoration: "none" }}
              >
                View all notifications →
              </Link>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default NotificationBell;
