// ── MUST be first — loads .env before any other require reads process.env ──
require("dotenv").config();

const dns = require("dns");
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const express = require("express");
const cookieParser = require("cookie-parser");
const mongoose = require("mongoose");
const app = express();
app.set("trust proxy", 1);
const cors = require("cors");
const path = require("path");
const authRoutes = require("./routes/authRoutes");
const skillRoutes = require("./routes/skillRoutes");
const adminRoutes = require("./routes/adminRoutes");
const mentorRoutes = require("./routes/mentorRoutes");
const requestRoutes = require("./routes/requestRoutes");
const notificationRoutes = require("./routes/notificationRoutes");

// db + startup checks
const connectDB = require("./config/db");
const { verifyMailTransporter } = require("./controllers/contactController");

connectDB().then(() => {
  // Run startup migrations after DB is ready
  require("./utils/migrateSkills")().catch(console.error);
  require("./utils/seedTests")().catch(console.error);

  // Verify Gmail SMTP credentials at startup — result logged, no crash on failure
  verifyMailTransporter();
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Protect private mentor verification and student resume uploads from public static access
app.use(
  ["/uploads/mentor-certificates", "/uploads/mentor-samples", "/uploads/resumes", "/uploads/analyzer-temp"],
  (req, res) => {
    return res.status(403).json({ success: false, message: "Access denied" });
  }
);
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use(cookieParser());

const extraOrigins = String(process.env.FRONTEND_URL || "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

const allowedOrigins = Array.from(
  new Set([
    "https://skills-sync-psi.vercel.app",
    "http://localhost:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5173",
    "http://127.0.0.1:5174",
    ...extraOrigins,
  ]),
);

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS"));
    },
    credentials: true,
  }),
);

app.use("/api/auth", authRoutes);
app.use("/api/skills", skillRoutes);
app.use("/api/admin", adminRoutes);

// Mentor discovery + mentor request management
app.use("/api/mentors", mentorRoutes);
// same router also handles /api/mentor/apply, /api/mentor/requests/*
app.use("/api/mentor", mentorRoutes);

// Student request routes
app.use("/api/requests", requestRoutes);

// Notification routes
app.use("/api/notifications", notificationRoutes);

const chatRoutes = require("./routes/chatRoutes");
const sessionRoutes = require("./routes/sessionRoutes");
const walletRoutes = require("./routes/walletRoutes");
const testRoutes = require("./routes/testRoutes");
const reviewRoutes = require("./routes/reviewRoutes");
const certificateRoutes = require("./routes/certificateRoutes");

app.use("/api/chat", chatRoutes);
app.use("/api/sessions", sessionRoutes);
app.use("/api/wallet", walletRoutes);
app.use("/api/tests", testRoutes);
app.use("/api/reviews", reviewRoutes);
app.use("/api/certificates", certificateRoutes);

// Public routes — no auth required
const publicRoutes = require("./routes/publicRoutes");
const contactRoutes = require("./routes/contactRoutes");
const jobRoutes = require("./routes/jobRoutes");
const placementRoutes = require("./routes/placementRoutes");
const companyRoutes = require("./routes/companyRoutes");
const aiAssistantRoutes = require("./routes/aiAssistantRoutes");

app.use("/api/public", publicRoutes);
app.use("/api/contact", contactRoutes);
app.use("/api/jobs", jobRoutes);
app.use("/api/placement", placementRoutes);
app.use("/api/company", companyRoutes);
app.use("/api/ai-assistant", aiAssistantRoutes);

// Express/Multer JSON error handler
app.use((err, req, res, next) => {
  if (!err) return next();
  const isSizeErr = err.code === "LIMIT_FILE_SIZE";
  const status = isSizeErr || err.name === "MulterError" || /must be|allowed/i.test(err.message) ? 400 : 500;
  res.status(status).json({
    success: false,
    message: isSizeErr ? "File size must be 5 MB or less." : err.message || "Internal server error",
  });
});

app.get("/", (req, res) => {
  res.send("hello");
});

app.get("/api/health", (req, res) => {
  const dbConnected = mongoose.connection.readyState === 1;
  res.status(dbConnected ? 200 : 503).json({
    ok: dbConnected,
    status: dbConnected ? "healthy" : "degraded",
    dbConnected,
    uptimeSeconds: Math.round(process.uptime()),
  });
});



const http = require("http");
const { Server } = require("socket.io");
const { setNotificationSocket } = require("./controllers/notificationController");
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    credentials: true,
  },
});

setNotificationSocket(io);

io.on("connection", (socket) => {
  socket.on("join", (userId) => {
    if (userId) socket.join(String(userId));
  });
  socket.on("sendMessage", ({ conversationId, message, recipientId }) => {
    // Emit to recipient's room
    io.to(String(recipientId)).emit("newMessage", { conversationId, message });
  });
  socket.on("disconnect", () => {});
});

app.set("io", io);

// Change app.listen to server.listen
// server.listen(3000, () => console.log('Server running on port 3000'));

const PORT = process.env.PORT || 3000;

server.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});
