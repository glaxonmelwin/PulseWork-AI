import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { createServer } from "node:http";
import { Server } from "socket.io";

import { connectDatabase } from "./config/database.js";

import users from "./routes/userRoutes.js";
import tasks from "./routes/taskRoutes.js";
import projects from "./routes/projects.js";
import uploads from "./routes/uploadRoutes.js";
import ai from "./routes/aiRoutes.js";

import { authenticate, resolve } from "./middleware/auth.js";

const app = express();
const server = createServer(app);

const PORT = process.env.PORT || 5000;
const origin = process.env.CLIENT_URL || "http://localhost:5173";

// Socket.IO configuration
const io = new Server(server, {
  cors: {
    origin,
    credentials: true,
  },
  allowRequest: (req, callback) => {
    callback(null, req.headers.origin === origin);
  },
});

app.set("io", io);

// Security middleware
app.use(helmet());

app.use(
  cors({
    origin,
    credentials: true,
  }),
);

app.use(express.json({ limit: "128kb" }));
app.use(cookieParser());

// Origin validation
app.use((req, res, next) => {
  if (
    !["GET", "HEAD", "OPTIONS"].includes(req.method) &&
    req.headers.origin !== origin
  ) {
    return res.status(403).json({
      message: "Invalid origin",
    });
  }

  next();
});

// Health check
app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
  });
});

// API routes
app.use("/api/users", users);
app.use("/api/tasks", authenticate, tasks);
app.use("/api/projects", authenticate, projects);
app.use("/api/uploads", authenticate, uploads);
app.use("/api/ai", authenticate, ai);

// Route not found
app.use((req, res) => {
  res.status(404).json({
    message: "Not found",
  });
});

// Centralized error handler
app.use((error, req, res, next) => {
  const status =
    error.name === "ZodError" ||
    error.name === "CastError" ||
    error.name === "ValidationError"
      ? 400
      : error.code === 11000
        ? 409
        : error.status || 500;

  res.status(status).json({
    message:
      status === 400
        ? "Invalid input. Check required fields."
        : status === 409
          ? "Already exists."
          : status >= 500
            ? "Server error."
            : error.message,
  });
});

// Socket.IO authentication
io.use(async (socket, next) => {
  const token = socket.handshake.headers.cookie
    ?.split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith("pulsework_token="))
    ?.split("=")[1];

  const user = await resolve(token);

  if (!user) {
    return next(new Error("Unauthorized"));
  }

  socket.data.user = user;
  next();
});

// Real-time connections
io.on("connection", (socket) => {
  socket.join(socket.data.user.workspace);

  socket.join("session:" + socket.data.user.sid);

  const timer = setInterval(async () => {
    const token = socket.handshake.headers.cookie
      ?.split(";")
      .map((item) => item.trim())
      .find((item) => item.startsWith("pulsework_token="))
      ?.split("=")[1];

    if (!(await resolve(token))) {
      socket.disconnect(true);
    }
  }, 30000);

  socket.on("disconnect", () => {
    clearInterval(timer);
  });
});

// Validate environment configuration
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error("Set JWT_SECRET (32+ characters)");
}

// Connect MongoDB
await connectDatabase();

// Update existing workspace records
for (const name of ["User", "Task"]) {
  const Model = (await import("mongoose")).default.model(name);

  await Model.updateMany(
    { workspace: { $exists: false } },
    { $set: { workspace: "default" } },
  );
}

// Start backend
server.listen(PORT, () => {
  console.log("--------------------------------");
  console.log("PulseWork AI Backend Started");
  console.log(`Server: http://localhost:${PORT}`);
  console.log("Socket.IO: Enabled");
  console.log("Security Middleware: Enabled");
  console.log("--------------------------------");
});
