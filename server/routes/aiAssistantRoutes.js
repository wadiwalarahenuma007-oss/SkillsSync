const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/authMiddleware");
const {
  getAssistantSession,
  startNewConversation,
  getConversationById,
  sendChatMessage,
} = require("../controllers/aiAssistantController");

const MAX_REQUEST_BYTES = 32 * 1024;

function enforceAiRequestSize(req, res, next) {
  const headerLen = Number(req.headers["content-length"] || 0);
  if (headerLen > MAX_REQUEST_BYTES) {
    return res.status(413).json({
      success: false,
      code: "PAYLOAD_TOO_LARGE",
      message: "Request payload exceeds the maximum allowed size (32 KB).",
    });
  }
  if (req.body && Buffer.byteLength(JSON.stringify(req.body), "utf8") > MAX_REQUEST_BYTES) {
    return res.status(413).json({
      success: false,
      code: "PAYLOAD_TOO_LARGE",
      message: "Request payload exceeds the maximum allowed size (32 KB).",
    });
  }
  next();
}

router.get("/session", protect, getAssistantSession);
router.post("/new", protect, enforceAiRequestSize, startNewConversation);
router.get("/conversations/:id", protect, getConversationById);
router.post("/chat", protect, enforceAiRequestSize, sendChatMessage);

module.exports = router;
