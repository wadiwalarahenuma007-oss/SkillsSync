import { createContext, useContext, useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import { useAuth } from "./AuthContext";
import { API_BASE, PROD_API_URL } from "../utils/api";

const SocketContext = createContext(null);

function resolveSocketUrl() {
  if (API_BASE) return API_BASE;
  if (
    typeof window !== "undefined" &&
    (window.location.hostname === "localhost" ||
      window.location.hostname === "127.0.0.1")
  ) {
    return window.location.origin;
  }
  return PROD_API_URL;
}

export const SocketProvider = ({ children }) => {
  const { user } = useAuth();
  const socketRef = useRef(null);
  const [socket, setSocket] = useState(null);

  useEffect(() => {
    if (!user?._id) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setSocket(null);
      return;
    }

    const socketUrl = resolveSocketUrl();
    const s = io(socketUrl, {
      withCredentials: true,
      transports: ["websocket", "polling"],
    });
    socketRef.current = s;
    setSocket(s);

    const joinRoom = () => s.emit("join", String(user._id));
    if (s.connected) joinRoom();
    s.on("connect", joinRoom);

    return () => {
      s.off("connect", joinRoom);
      s.disconnect();
    };
  }, [user?._id]);

  return <SocketContext.Provider value={socket}>{children}</SocketContext.Provider>;
};

export const useSocket = () => useContext(SocketContext);
