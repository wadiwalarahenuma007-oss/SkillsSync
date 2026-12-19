import { createContext, useContext, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { apiUrl } from "../utils/api";

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
    const navigate = useNavigate();
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [networkIssue, setNetworkIssue] = useState(false);
    const userRef = useRef(null);

    useEffect(() => {
        userRef.current = user;
    }, [user]);

    /* ── Fetch the logged-in user from the server (cookie-based) ── */
    const fetchUser = async () => {
        try {
            const res = await axios.get(
                apiUrl("/api/auth/profile"),
                { withCredentials: true }
            );
            setUser(res.data.user);
            setNetworkIssue(false);
            return res.data.user;
        } catch (err) {
            if (!err.response && err.code !== "ERR_CANCELED") {
                setNetworkIssue(true);
            }
            setUser(null);
            return null;
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchUser();
    }, []);

    useEffect(() => {
        const handleOnline = () => setNetworkIssue(false);
        const handleOffline = () => setNetworkIssue(true);
        window.addEventListener("online", handleOnline);
        window.addEventListener("offline", handleOffline);

        const interceptorId = axios.interceptors.response.use(
            (res) => {
                setNetworkIssue(false);
                return res;
            },
            (error) => {
                const status = error?.response?.status;
                const reqUrl = String(error?.config?.url || "");

                if (status === 503) {
                    navigate("/maintenance");
                } else if (
                    status === 401 &&
                    userRef.current &&
                    !reqUrl.includes("/api/auth/login") &&
                    !reqUrl.includes("/api/auth/register") &&
                    !reqUrl.includes("/api/auth/profile") &&
                    !reqUrl.includes("/api/auth/google") &&
                    !reqUrl.includes("/api/auth/github")
                ) {
                    setUser(null);
                    localStorage.removeItem("activeRole");
                    navigate("/login?session=expired", { replace: true });
                } else if (!error?.response && error?.code !== "ERR_CANCELED" && !reqUrl.includes("/api/notifications")) {
                    setNetworkIssue(true);
                }
                return Promise.reject(error);
            }
        );

        return () => {
            window.removeEventListener("online", handleOnline);
            window.removeEventListener("offline", handleOffline);
            axios.interceptors.response.eject(interceptorId);
        };
    }, [navigate]);

    /* ── Convenience helper: call after a successful login API response ── */
    const login = (userData) => {
        setUser(userData);
    };

    /* ── Convenience helper: call on logout ── */
    const logout = () => {
        setUser(null);
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                setUser,
                login,
                logout,
                loading,
                networkIssue,
                dismissNetworkIssue: () => setNetworkIssue(false),
                refreshUser: fetchUser,
            }}
        >
            {children}
        </AuthContext.Provider>
    );

};

export const useAuth = () => useContext(AuthContext);
