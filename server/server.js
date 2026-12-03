import "dotenv/config";
import cors from "cors";
import express from "express";
import fs from "fs";
import path from "path";
import process from "node:process";

import { connectDatabase } from "./config/database.js";
import healthRouter from "./routes/health.js";
import userRoutes from "./routes/userRoutes.js";
import uploadRoutes from "./routes/uploadRoutes.js";
import taskRoutes from "./routes/taskRoutes.js";
import employeeRoutes from "./routes/employeeRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";

const app = express();

// Create uploads folder automatically
const uploadFolder = path.join(process.cwd(), "uploads");
fs.mkdirSync(uploadFolder, { recursive: true });

console.log("Uploads folder created successfully!");

const port = Number(process.env.PORT) || 5000;

// Middleware
app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:5173",
  }),
);

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// API routes
app.use("/api/health", healthRouter);
app.use("/api/users", userRoutes);
app.use("/api/uploads", uploadRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/employees", employeeRoutes);
app.use("/api/ai", aiRoutes);

// Start server
async function startServer() {
  await connectDatabase();

  app.listen(port, () => {
    console.log(`API server listening on port ${port}`);
  });
}

startServer().catch((error) => {
  console.error("Failed to start API server:", error.message);
  process.exit(1);
});
