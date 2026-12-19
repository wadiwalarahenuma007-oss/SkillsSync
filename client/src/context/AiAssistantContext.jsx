import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import axios from "axios";
import { useAuth } from "./AuthContext";
import { apiUrl } from "../utils/api";

const AiAssistantContext = createContext(null);

export const ROLE_FALLBACK_CONFIG = {
  student: {
    role: "student",
    assistantLabel: "Career Assistant",
    welcomeMessage:
      "Hi! I'm your SkillSync Career Assistant. How can I help you with your career today?",
    suggestedQuestions: [
      "How can I improve my resume?",
      "Help me prepare for interviews.",
      "What skills should I learn?",
      "Give me a roadmap to become a Full Stack Developer.",
    ],
  },
  mentor: {
    role: "mentor",
    assistantLabel: "Mentor Assistant",
    welcomeMessage:
      "Hi! I'm your SkillSync Mentor Assistant. How can I help you guide your students today?",
    suggestedQuestions: [
      "How can I guide a beginner in web development?",
      "Suggest a project for my students.",
      "How can I improve my mentoring sessions?",
      "Suggest a learning plan for a student.",
    ],
  },
  company: {
    role: "company",
    assistantLabel: "Hiring Assistant",
    welcomeMessage:
      "Hi! I'm your SkillSync Hiring Assistant. How can I help you with recruitment and hiring today?",
    suggestedQuestions: [
      "Help me write a job description.",
      "Suggest interview questions for a React Developer.",
      "What skills should I look for in a candidate?",
      "Help me improve my hiring process.",
    ],
  },
};

function getSessionKey(user, workspace) {
  if (!user?._id) return null;
  const roleKey = workspace || user.role || "student";
  return `${user._id}:${roleKey}`;
}

export const AiAssistantProvider = ({ children }) => {
  const { user } = useAuth();
  const [mode, setMode] = useState("closed"); // "closed" | "compact" | "expanded"
  const [sessions, setSessions] = useState({});
  const [loadingSessionKey, setLoadingSessionKey] = useState(null);
  const [sendingKey, setSendingKey] = useState(null);
  const [errorsByKey, setErrorsByKey] = useState({});
  const lastUserIdRef = useRef(null);

  // Reset UI & in-memory conversation state whenever user logs out or switches accounts
  useEffect(() => {
    const currentId = user?._id || null;
    if (lastUserIdRef.current && lastUserIdRef.current !== currentId) {
      setSessions({});
      setErrorsByKey({});
      setMode("closed");
    } else if (!currentId) {
      setSessions({});
      setErrorsByKey({});
      setMode("closed");
    }
    lastUserIdRef.current = currentId;
  }, [user?._id]);

  const loadSession = useCallback(
    async (workspace) => {
      const key = getSessionKey(user, workspace);
      if (!key) return null;

      setLoadingSessionKey(key);
      setErrorsByKey((prev) => ({ ...prev, [key]: "" }));

      try {
        const res = await axios.get(apiUrl(`/api/ai-assistant/session?workspace=${encodeURIComponent(workspace)}`), {
          withCredentials: true,
        });
        const data = res.data || {};
        const fallback = ROLE_FALLBACK_CONFIG[data.role || workspace] || ROLE_FALLBACK_CONFIG.student;
        const sessionObj = {
          loaded: true,
          configured: data.configured !== false,
          provider: data.provider || null,
          role: data.role || fallback.role,
          assistantLabel: data.assistantLabel || fallback.assistantLabel,
          welcomeMessage: data.welcomeMessage || fallback.welcomeMessage,
          suggestedQuestions: Array.isArray(data.suggestedQuestions)
            ? data.suggestedQuestions
            : fallback.suggestedQuestions,
          conversationId: data.conversationId || null,
          messages: Array.isArray(data.messages) ? data.messages : [],
          usage: data.usage || null,
        };
        setSessions((prev) => ({ ...prev, [key]: sessionObj }));
        return sessionObj;
      } catch (err) {
        const msg =
          err?.response?.data?.message ||
          "Could not connect to SkillSync AI Assistant. Please try again.";
        setErrorsByKey((prev) => ({ ...prev, [key]: msg }));
        return null;
      } finally {
        setLoadingSessionKey((curr) => (curr === key ? null : curr));
      }
    },
    [user]
  );

  const openAssistant = useCallback(
    (workspace) => {
      setMode((curr) => (curr === "expanded" ? "expanded" : "compact"));
      const key = getSessionKey(user, workspace);
      if (key && !sessions[key]?.loaded && loadingSessionKey !== key) {
        loadSession(workspace);
      }
    },
    [user, sessions, loadingSessionKey, loadSession]
  );

  const expandAssistant = useCallback(() => setMode("expanded"), []);
  const minimizeAssistant = useCallback(() => setMode("compact"), []);
  const closeAssistant = useCallback(() => setMode("closed"), []);

  const clearError = useCallback(
    (workspace) => {
      const key = getSessionKey(user, workspace);
      if (!key) return;
      setErrorsByKey((prev) => ({ ...prev, [key]: "" }));
    },
    [user]
  );

  const sendMessage = useCallback(
    async (workspace, rawText) => {
      const key = getSessionKey(user, workspace);
      const text = String(rawText || "").trim();
      if (!key || !text || sendingKey === key) return false;

      const existing = sessions[key];
      const tempId = `pending-${Date.now()}`;
      const pendingUserMsg = {
        id: tempId,
        sender: "user",
        text,
        createdAt: new Date().toISOString(),
        pending: true,
      };

      setErrorsByKey((prev) => ({ ...prev, [key]: "" }));
      setSendingKey(key);
      setSessions((prev) => {
        const curr = prev[key] || {
          ...(ROLE_FALLBACK_CONFIG[workspace] || ROLE_FALLBACK_CONFIG.student),
          loaded: false,
          configured: true,
          conversationId: null,
          messages: [],
        };
        return {
          ...prev,
          [key]: {
            ...curr,
            messages: [...curr.messages, pendingUserMsg],
          },
        };
      });

      try {
        const res = await axios.post(
          apiUrl("/api/ai-assistant/chat"),
          {
            message: text,
            conversationId: existing?.conversationId || null,
            workspace,
          },
          { withCredentials: true }
        );

        const data = res.data || {};
        setSessions((prev) => {
          const curr = prev[key] || {
            ...(ROLE_FALLBACK_CONFIG[data.role || workspace] || ROLE_FALLBACK_CONFIG.student),
            messages: [],
          };
          const withoutPending = curr.messages.filter((m) => m.id !== tempId);
          return {
            ...prev,
            [key]: {
              ...curr,
              loaded: true,
              configured: true,
              role: data.role || curr.role,
              assistantLabel: data.assistantLabel || curr.assistantLabel,
              conversationId: data.conversationId || curr.conversationId,
              messages: [...withoutPending, data.userMessage, data.assistantMessage],
              usage: data.usage || curr.usage,
            },
          };
        });
        return true;
      } catch (err) {
        const msg =
          err?.response?.data?.message ||
          "SkillSync AI could not process your request right now. Please try again.";
        const notConfigured = err?.response?.data?.code === "AI_NOT_CONFIGURED";
        setSessions((prev) => {
          const curr = prev[key];
          if (!curr) return prev;
          return {
            ...prev,
            [key]: {
              ...curr,
              configured: notConfigured ? false : curr.configured,
              messages: curr.messages.filter((m) => m.id !== tempId),
              usage: err?.response?.data?.usage || curr.usage,
            },
          };
        });
        setErrorsByKey((prev) => ({ ...prev, [key]: msg }));
        return false;
      } finally {
        setSendingKey((curr) => (curr === key ? null : curr));
      }
    },
    [user, sessions, sendingKey]
  );

  const startNewConversation = useCallback(
    async (workspace) => {
      const key = getSessionKey(user, workspace);
      if (!key) return;
      setErrorsByKey((prev) => ({ ...prev, [key]: "" }));

      try {
        const res = await axios.post(
          apiUrl("/api/ai-assistant/new"),
          { workspace },
          { withCredentials: true }
        );
        const data = res.data || {};
        const fallback = ROLE_FALLBACK_CONFIG[data.role || workspace] || ROLE_FALLBACK_CONFIG.student;
        setSessions((prev) => ({
          ...prev,
          [key]: {
            ...(prev[key] || {}),
            loaded: true,
            configured: prev[key]?.configured ?? true,
            role: data.role || fallback.role,
            assistantLabel: data.assistantLabel || fallback.assistantLabel,
            welcomeMessage: data.welcomeMessage || fallback.welcomeMessage,
            suggestedQuestions: Array.isArray(data.suggestedQuestions)
              ? data.suggestedQuestions
              : fallback.suggestedQuestions,
            conversationId: null,
            messages: [],
            usage: data.usage || prev[key]?.usage || null,
          },
        }));
      } catch (err) {
        const msg = err?.response?.data?.message || "Could not start a new conversation.";
        setErrorsByKey((prev) => ({ ...prev, [key]: msg }));
      }
    },
    [user]
  );

  const getSessionState = useCallback(
    (workspace) => {
      const key = getSessionKey(user, workspace);
      const fallback = ROLE_FALLBACK_CONFIG[workspace] || ROLE_FALLBACK_CONFIG.student;
      if (!key) {
        return {
          ...fallback,
          loaded: false,
          configured: true,
          conversationId: null,
          messages: [],
          usage: null,
          loading: false,
          sending: false,
          error: "",
        };
      }
      const stored = sessions[key];
      return {
        ...(stored || {
          ...fallback,
          loaded: false,
          configured: true,
          conversationId: null,
          messages: [],
          usage: null,
        }),
        loading: loadingSessionKey === key,
        sending: sendingKey === key,
        error: errorsByKey[key] || "",
      };
    },
    [user, sessions, loadingSessionKey, sendingKey, errorsByKey]
  );

  return (
    <AiAssistantContext.Provider
      value={{
        mode,
        openAssistant,
        expandAssistant,
        minimizeAssistant,
        closeAssistant,
        sendMessage,
        startNewConversation,
        clearError,
        getSessionState,
      }}
    >
      {children}
    </AiAssistantContext.Provider>
  );
};

export const useAiAssistant = () => {
  const ctx = useContext(AiAssistantContext);
  if (!ctx) {
    throw new Error("useAiAssistant must be used within AiAssistantProvider");
  }
  return ctx;
};
