import { Fragment, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  RiCheckLine,
  RiCloseLine,
  RiContractLeftRightLine,
  RiExpandDiagonalLine,
  RiFileCopyLine,
  RiRefreshLine,
  RiSendPlane2Fill,
} from "react-icons/ri";
import { useAiAssistant } from "../../context/AiAssistantContext";
import "./AiAssistantWidget.css";

function SkillSyncAiIcon({ size = 28 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="ss-ai-custom-svg"
    >
      {/* Sleek AI chat bubble silhouette */}
      <path
        d="M16 4C9.373 4 4 8.701 4 14.5c0 2.534 1.032 4.859 2.752 6.678-.195 1.88-.885 3.633-2.01 5.02-.285.351.022.874.462.785 2.416-.488 4.622-1.483 6.453-2.761C13.018 24.724 14.477 25 16 25c6.627 0 12-4.701 12-10.5S22.627 4 16 4Z"
        fill="rgba(255, 255, 255, 0.18)"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {/* Friendly AI visor / expressive dots */}
      <rect
        x="9.5"
        y="11.2"
        width="13"
        height="6.8"
        rx="3.4"
        fill="#FFFFFF"
      />
      <circle cx="13.4" cy="14.6" r="1.35" fill="#6D28D9" />
      <circle cx="18.6" cy="14.6" r="1.35" fill="#0891B2" />
      {/* Signature AI sparkle accent at top-right */}
      <path
        d="M26.5 2.5l.75 2.05L29.3 5.3l-2.05.75L26.5 8.1l-.75-2.05L23.7 5.3l2.05-.75.75-2.05Z"
        fill="#67E8F9"
      />
    </svg>
  );
}

function renderInlineFormatting(text) {
  const tokens = String(text || "").split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`]+`)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={idx}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("*") && part.endsWith("*") && !part.startsWith("**") && part.length > 2) {
      return <em key={idx}>{part.slice(1, -1)}</em>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return <code key={idx}>{part.slice(1, -1)}</code>;
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function parseTableCells(line) {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => c.trim());
}

function isTableSeparatorRow(line) {
  const trimmed = line.trim();
  return /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(trimmed);
}

function FormattedAiMessage({ text }) {
  const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
  const blocks = [];
  let listType = null;
  let listItems = [];
  let inCode = false;
  let codeLines = [];

  const flushList = () => {
    if (listItems.length > 0) {
      blocks.push({ type: listType, items: listItems });
      listItems = [];
      listType = null;
    }
  };

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    if (rawLine.trim().startsWith("```")) {
      flushList();
      if (inCode) {
        blocks.push({ type: "code", content: codeLines.join("\n") });
        codeLines = [];
        inCode = false;
      } else {
        inCode = true;
      }
      continue;
    }

    if (inCode) {
      codeLines.push(rawLine);
      continue;
    }

    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    if (line.includes("|") && i + 1 < lines.length && isTableSeparatorRow(lines[i + 1])) {
      flushList();
      const headers = parseTableCells(line);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].trim().includes("|") && !isTableSeparatorRow(lines[i])) {
        rows.push(parseTableCells(lines[i]));
        i += 1;
      }
      i -= 1;
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushList();
      blocks.push({ type: "heading", content: headingMatch[1] });
      continue;
    }

    const ulMatch = line.match(/^[-*•]\s+(.+)$/);
    if (ulMatch) {
      if (listType !== "ul") {
        flushList();
        listType = "ul";
      }
      listItems.push(ulMatch[1]);
      continue;
    }

    const olMatch = line.match(/^\d+[.)]\s+(.+)$/);
    if (olMatch) {
      if (listType !== "ol") {
        flushList();
        listType = "ol";
      }
      listItems.push(olMatch[1]);
      continue;
    }

    flushList();
    blocks.push({ type: "paragraph", content: line });
  }

  flushList();
  if (inCode && codeLines.length > 0) {
    blocks.push({ type: "code", content: codeLines.join("\n") });
  }

  return (
    <div className="ss-ai-rich">
      {blocks.map((block, index) => {
        if (block.type === "heading") {
          return <h4 key={index}>{renderInlineFormatting(block.content)}</h4>;
        }
        if (block.type === "table") {
          return (
            <div key={index} className="ss-ai-table-wrap">
              <table className="ss-ai-table">
                <thead>
                  <tr>
                    {block.headers.map((h, hi) => (
                      <th key={hi}>{renderInlineFormatting(h)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, ri) => (
                    <tr key={ri}>
                      {block.headers.map((_, ci) => (
                        <td key={ci}>{renderInlineFormatting(row[ci] || "")}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (block.type === "ul") {
          return (
            <ul key={index}>
              {block.items.map((item, idx) => (
                <li key={idx}>{renderInlineFormatting(item)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === "ol") {
          return (
            <ol key={index}>
              {block.items.map((item, idx) => (
                <li key={idx}>{renderInlineFormatting(item)}</li>
              ))}
            </ol>
          );
        }
        if (block.type === "code") {
          return (
            <pre key={index}>
              <code>{block.content}</code>
            </pre>
          );
        }
        return <p key={index}>{renderInlineFormatting(block.content)}</p>;
      })}
    </div>
  );
}

const AiAssistantWidget = ({ workspace }) => {
  const {
    mode,
    openAssistant,
    expandAssistant,
    minimizeAssistant,
    closeAssistant,
    sendMessage,
    startNewConversation,
    clearError,
    getSessionState,
  } = useAiAssistant();

  const [draft, setDraft] = useState("");
  const [copiedId, setCopiedId] = useState(null);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  const session = getSessionState(workspace);
  const isOpen = mode === "compact" || mode === "expanded";
  const isExpanded = mode === "expanded";

  useEffect(() => {
    if (!isOpen) return;
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [isOpen, mode, session.messages.length, session.sending]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        if (isExpanded) {
          minimizeAssistant();
        } else {
          closeAssistant();
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, isExpanded, minimizeAssistant, closeAssistant]);

  const handleSubmit = async (e) => {
    if (e) e.preventDefault();
    const clean = draft.trim();
    if (!clean || session.sending) return;
    setDraft("");
    const ok = await sendMessage(workspace, clean);
    if (!ok) {
      setDraft(clean);
    }
    textareaRef.current?.focus();
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleCopy = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((curr) => (curr === id ? null : curr)), 1600);
    } catch {
      // Ignore clipboard failures in restricted contexts
    }
  };

  const handleSuggestedClick = async (question) => {
    if (session.sending) return;
    await sendMessage(workspace, question);
  };

  if (mode === "closed") {
    return createPortal(
      <div className="ss-ai-launcher-wrap">
        <button
          type="button"
          className="ss-ai-launcher-btn"
          onClick={() => openAssistant(workspace)}
          aria-label="Ask SkillSync AI"
          title="Ask SkillSync AI"
          data-testid="ai-assistant-launcher"
        >
          <SkillSyncAiIcon size={30} />
        </button>
        <span className="ss-ai-tooltip" role="tooltip">
          Ask SkillSync AI
        </span>
      </div>,
      document.body
    );
  }

  return createPortal(
    <>
      {isExpanded && (
        <div
          className="ss-ai-mobile-backdrop"
          onClick={minimizeAssistant}
          aria-hidden="true"
        />
      )}

      <aside
        className={`ss-ai-panel ${isExpanded ? "expanded" : "compact"}`}
        role="dialog"
        aria-label="SkillSync AI Assistant"
        data-testid="ai-assistant-panel"
        data-mode={mode}
      >
        <header className="ss-ai-header">
          <div className="ss-ai-brand">
            <div className="ss-ai-brand-icon" aria-hidden="true">
              <SkillSyncAiIcon size={22} />
            </div>
            <div className="ss-ai-brand-meta">
              <h3 className="ss-ai-title">SkillSync AI Assistant</h3>
              <div className="ss-ai-status-row">
                <span className={`ss-ai-status-dot ${session.configured ? "" : "offline"}`} />
                <span>{session.configured ? "Online" : "Setup needed"}</span>
                <span className="ss-ai-role-pill">{session.assistantLabel}</span>
              </div>
            </div>
          </div>

          <div className="ss-ai-header-actions">
            <button
              type="button"
              className="ss-ai-icon-btn"
              onClick={() => startNewConversation(workspace)}
              disabled={session.sending || session.loading}
              title="Start new conversation"
              aria-label="Start new conversation"
              data-testid="ai-assistant-new-chat"
            >
              <RiRefreshLine size={16} />
            </button>

            {isExpanded ? (
              <button
                type="button"
                className="ss-ai-icon-btn"
                onClick={minimizeAssistant}
                title="Minimize to compact chat"
                aria-label="Minimize to compact chat"
                data-testid="ai-assistant-minimize"
              >
                <RiContractLeftRightLine size={16} />
              </button>
            ) : (
              <button
                type="button"
                className="ss-ai-icon-btn"
                onClick={expandAssistant}
                title="Expand to sidebar"
                aria-label="Expand to sidebar"
                data-testid="ai-assistant-expand"
              >
                <RiExpandDiagonalLine size={16} />
              </button>
            )}

            <button
              type="button"
              className="ss-ai-icon-btn"
              onClick={closeAssistant}
              title="Close assistant"
              aria-label="Close assistant"
              data-testid="ai-assistant-close"
            >
              <RiCloseLine size={18} />
            </button>
          </div>
        </header>

        <div className="ss-ai-body" data-testid="ai-assistant-messages">
          {/* Role-specific Welcome Message */}
          <div className="ss-ai-msg-row assistant">
            <div className="ss-ai-bubble" data-testid="ai-assistant-welcome">
              {session.welcomeMessage}
            </div>
          </div>

          {/* Suggested questions when starting a conversation */}
          {session.messages.length === 0 && (
            <div className="ss-ai-suggestions" data-testid="ai-assistant-suggestions">
              <span className="ss-ai-suggestions-label">Suggested questions</span>
              <div className="ss-ai-suggestions-grid">
                {(session.suggestedQuestions || []).map((q) => (
                  <button
                    key={q}
                    type="button"
                    className="ss-ai-suggestion-chip"
                    onClick={() => handleSuggestedClick(q)}
                    disabled={session.sending}
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Conversation History */}
          {session.messages.map((msg) => (
            <div key={msg.id} className={`ss-ai-msg-row ${msg.sender}`}>
              <div className="ss-ai-bubble">
                {msg.sender === "assistant" ? (
                  <FormattedAiMessage text={msg.text} />
                ) : (
                  <span style={{ whiteSpace: "pre-wrap" }}>{msg.text}</span>
                )}
              </div>
              {msg.sender === "assistant" && (
                <div className="ss-ai-bubble-actions">
                  <button
                    type="button"
                    className="ss-ai-copy-btn"
                    onClick={() => handleCopy(msg.id, msg.text)}
                  >
                    {copiedId === msg.id ? (
                      <>
                        <RiCheckLine size={13} /> Copied
                      </>
                    ) : (
                      <>
                        <RiFileCopyLine size={13} /> Copy
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          ))}

          {/* Loading Indicator */}
          {session.sending && (
            <div className="ss-ai-msg-row assistant" data-testid="ai-assistant-loading">
              <div className="ss-ai-typing-bubble">
                <span className="ss-ai-dot" />
                <span className="ss-ai-dot" />
                <span className="ss-ai-dot" />
                <span style={{ marginLeft: "0.2rem" }}>SkillSync AI is thinking...</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {session.error && (
          <div className="ss-ai-error-banner" role="alert" data-testid="ai-assistant-error">
            <span>{session.error}</span>
            <button
              type="button"
              className="ss-ai-error-dismiss"
              onClick={() => clearError(workspace)}
              aria-label="Dismiss error"
            >
              <RiCloseLine size={15} />
            </button>
          </div>
        )}

        <form className="ss-ai-footer" onSubmit={handleSubmit}>
          <div className="ss-ai-input-box">
            <textarea
              ref={textareaRef}
              className="ss-ai-textarea"
              rows={1}
              maxLength={2000}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                session.configured
                  ? `Ask your ${session.assistantLabel}...`
                  : "AI service requires server configuration..."
              }
              disabled={session.sending}
              aria-label="Ask SkillSync AI a question"
              data-testid="ai-assistant-input"
            />
            <button
              type="submit"
              className="ss-ai-send-btn"
              disabled={!draft.trim() || session.sending}
              title="Send message"
              aria-label="Send message"
              data-testid="ai-assistant-send"
            >
              <RiSendPlane2Fill size={17} />
            </button>
          </div>
          <div className="ss-ai-footer-meta">
            <span>Enter to send · Shift+Enter for new line</span>
            {session.usage && typeof session.usage.remaining === "number" && (
              <span>
                {session.usage.remaining}/{session.usage.limit} left
              </span>
            )}
          </div>
        </form>
      </aside>
    </>,
    document.body
  );
};

export default AiAssistantWidget;
