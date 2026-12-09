import logger from "../config/logger.js";
import crypto from "node:crypto";

export default function activityLogger(req, res, next) {
  const requestId = crypto.randomUUID();
  const start = Date.now();

  const endpoint = req.originalUrl.split("?")[0];

  res.setHeader("X-Request-ID", requestId);

  res.on("finish", () => {
    if (endpoint === "/api/health") return;

    let category = "server";

    if (endpoint.startsWith("/api/users")) {
      category = "authentication";
    }

    if (endpoint.startsWith("/api/projects")) {
      category = "projects";
    }

    if (endpoint.startsWith("/api/tasks")) {
      category = "tasks";
    }

    if (endpoint.startsWith("/api/ai")) {
      category = "ai";
    }

    const status = res.statusCode;

    const level = status >= 500 ? "error" : status >= 400 ? "warn" : "info";

    logger.log(level, "API request completed", {
      category,
      requestId,
      method: req.method,
      endpoint,
      statusCode: status,
      durationMs: Date.now() - start,
      userId: req.user?.id || null,
      userName: req.user?.user?.name || null,
      role: req.user?.role || "guest",
      workspace: req.user?.workspace || null,
    });
  });

  next();
}
