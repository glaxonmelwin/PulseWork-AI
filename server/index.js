import "dotenv/config";
import cors from "cors";
import express from "express";
import fs from "fs";
import path from "path";
import { connectDatabase } from "./config/database.js";
import healthRouter from "./routes/health.js";
import userRoutes from "./routes/userRoutes.js";
import uploadRoutes from "./routes/uploadRoutes.js";

const app = express();
// Automatically create upload folders
// Automatically create uploads folder
const uploadFolder = path.join(process.cwd(), "uploads");

fs.mkdirSync(uploadFolder, { recursive: true });

console.log("Uploads folder created successfully!");

console.log("Upload folders created successfully!");
const port = Number(process.env.PORT) || 5000;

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
